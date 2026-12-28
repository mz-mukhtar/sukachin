<?php

namespace App\Services;

use App\Models\InventoryBatchItem;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\Tenant;
use App\Models\User;
use App\Support\Exact;
use App\Support\FifoAllocation;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use InvalidArgumentException;
use OverflowException;

/**
 * Sets the saleable stock of one product to the number the owner counted.
 * Less stock leaves oldest first and is a loss of what the shop paid; more stock is added at what the shop paid.
 */
class StockCorrectionService
{
    public const REASONS = ['broken', 'lost', 'used', 'miscounted'];

    public const POLICY = 'p05-2026-12-27-corrections';

    public function __construct(private RetailLedger $ledger, private InventoryQuery $stock, private FifoAllocation $fifo, private ActivityLog $activity, private StockShortages $shortages) {}

    /** The owner always; a person the owner named only for a product with stock missing. */
    public function mayCorrect(User $actor, Product $product): bool
    {
        return $this->ledger->access->allows($actor, 'inventory.correct', $product)
            || ($this->shortages->canFix($actor) && $this->shortages->open($product->id) && (int) $product->tenant_id === (int) $actor->tenant_id);
    }

    /** @return array{current: string, seen: string, first: bool, unit_cost: ?string, askCost: bool} */
    public function state(Product $product, ?User $actor = null): array
    {
        $balance = $this->stock->balance($product);
        abort_if($balance['legacy_pending'], 409, 'inventory.legacy_pending');
        // A named person never sees what the shop paid; added stock takes the last price by itself.
        $owner = ($actor ?? request()->user())?->role === 'owner';
        $cost = $owner ? $this->stock->latestUnitCost4($product->id) : null;

        return ['current' => Exact::quantityText($balance['saleable_milli'], $product->unit), 'seen' => $this->stock->snapshot($product)['fingerprint'],
            'first' => ! StockMovement::query()->where('product_id', $product->id)->exists(), 'unit_cost' => $cost === null ? null : Exact::format($cost, 4), 'askCost' => $owner, 'missing' => $this->shortages->open($product->id)];
    }

    /**
     * @param  array<string, mixed>  $input
     * @return array{id: int, replay: bool}
     */
    public function correct(User $actor, Product $product, array $input): array
    {
        $data = Validator::make($input, ['operation_key' => 'required|uuid', 'count' => 'required|string|max:24', 'seen' => 'required|string|size:64',
            'reason' => 'nullable|string|in:'.implode(',', self::REASONS), 'unit_cost' => 'nullable|string|max:22'])->validate();
        try {
            $count = Exact::quantity($data['count'], $product->unit, true);
        } catch (InvalidArgumentException|OverflowException $exception) {
            throw ValidationException::withMessages(['count' => $exception->getMessage()]);
        }
        try {
            $unitCost = isset($data['unit_cost']) ? Exact::parse($data['unit_cost'], 4, Exact::COST_MAX) : null;
        } catch (InvalidArgumentException|OverflowException $exception) {
            throw ValidationException::withMessages(['unit_cost' => $exception->getMessage()]);
        }
        $reason = $data['reason'] ?? null;

        return $this->ledger->run($actor, 'stock.correct', $data['operation_key'], [$product->id, $count, $reason, $data['seen'], $unitCost], function (User $user) use ($product): void {
            abort_unless($this->mayCorrect($user, $product), 403);
        }, function (User $user, Tenant $tenant, int $operation) use ($product, $count, $reason, $unitCost, $data): int {
            $current = Product::query()->lockForUpdate()->findOrFail($product->id);
            abort_unless(! $current->archived_at && in_array($current->unit, ['pcs', 'kg'], true), 422, 'inventory.invalid_product');
            $lots = $this->stock->eligible($current->id, true)->get()->keyBy('id');
            $balance = $this->stock->balance($current);
            abort_if($balance['legacy_pending'], 409, 'inventory.legacy_pending');
            $before = $balance['saleable_milli'];
            if (! hash_equals($this->stock->snapshot($current)['fingerprint'], $data['seen'])) {
                throw new HttpResponseException(response()->json(['message' => 'retail.stock_changed'] + $this->state($current), 409));
            }
            // Counting the number already on record still settles stock sold without being there.
            $missing = $this->shortages->open($current->id);
            abort_if($count === $before && ! $missing, 422, 'retail.same_count');
            $first = ! StockMovement::query()->where('product_id', $current->id)->exists();
            abort_if(! $first && $reason === null, 422, 'retail.reason');
            $reason = $first ? 'first_stock' : $reason;
            $loss = $added = 0;
            if ($count < $before) {
                $loss = $this->remove($user, $current, $lots->all(), $before - $count, $operation);
            } elseif ($count > $before) {
                if ($user->role !== 'owner') {
                    $unitCost = $this->stock->latestUnitCost4($current->id);
                }
                abort_if($unitCost === null || $unitCost === 0, 422, 'retail.cost_needed');
                $added = $this->add($user, $current, $count - $before, $unitCost, $operation, $first ? StockMovement::OPENING_STOCK : StockMovement::STOCK_CORRECTION);
            }
            $lossMinor = Exact::postedCost($loss)['cogs_minor'];
            $id = DB::table('stock_corrections')->insertGetId(['tenant_id' => $tenant->id, 'product_id' => $current->id, 'actor_id' => $user->id, 'operation_id' => $operation, 'reason' => $reason,
                'before_milli' => $before, 'after_milli' => $count, 'loss_minor' => $lossMinor, 'loss_cost4' => $loss, 'added_cost4' => $added, 'created_at' => now('UTC')]);
            $this->shortages->closeByCount($user, $current->id);
            $this->activity->record($user, (int) $tenant->id, 'stock.corrected', ['name' => $current->name, 'reason' => $reason, 'before_milli' => $before, 'after_milli' => $count, 'loss_minor' => $lossMinor], 'product', $current->id);

            return $id;
        });
    }

    /**
     * @param  array<int, InventoryBatchItem>  $lots
     * @return int what the shop paid for the removed stock
     */
    private function remove(User $actor, Product $product, array $lots, int $quantity, int $operation): int
    {
        $loss = 0;
        foreach ($this->fifo->plan(array_map(fn (InventoryBatchItem $lot): array => $lot->toArray(), array_values($lots)), $quantity) as $allocation) {
            $item = $lots[$allocation['batch_item_id']];
            $this->stock->reconcile($item);
            $values = ['qty_remaining_milli' => $item->qty_remaining_milli - $allocation['quantity_milli']];
            $movement = ['quantity_delta_milli' => -$allocation['quantity_milli']];
            foreach (['purchase', 'transport', 'labor'] as $component) {
                $values[$component.'_remaining_cost4'] = $item->{$component.'_remaining_cost4'} - $allocation[$component.'_cost4'];
                $movement[$component.'_delta_cost4'] = -$allocation[$component.'_cost4'];
                $loss = Exact::add($loss, $allocation[$component.'_cost4'], Exact::COST_MAX);
            }
            $this->ledger->table('inventory_batch_items')->where('id', $item->id)->update($values);
            $this->move($actor, $product, $item->id, $operation, StockMovement::STOCK_CORRECTION, $movement);
        }

        return $loss;
    }

    /** @return int what the shop paid for the added stock */
    private function add(User $actor, Product $product, int $quantity, int $unitCost, int $operation, string $kind): int
    {
        $cost = Exact::rounded($unitCost, $quantity, 1000, Exact::COST_MAX);
        $balance = $this->stock->balance($product, true);
        Exact::add($balance['quantity_milli'], $quantity, Exact::QUANTITY_MAX);
        Exact::add($balance['value_cost4'], $cost, Exact::COST_MAX);
        $tenant = $this->ledger->context->requireId();
        $now = now('UTC');
        $batch = DB::table('inventory_batches')->insertGetId(['tenant_id' => $tenant, 'batch_code' => 'SC-'.Str::ulid(), 'received_date' => $now->copy()->timezone(OwnerReports::ZONE)->toDateString(),
            'posting_status' => 'posted', 'source_kind' => $kind, 'currency' => 'ETB', 'policy_version' => self::POLICY, 'available_at' => $now, 'actor_id' => $actor->id]);
        $values = ['tenant_id' => $tenant, 'batch_id' => $batch, 'product_id' => $product->id, 'stock_status' => 'saleable', 'unit_snapshot' => $product->unit,
            'qty_received_milli' => $quantity, 'qty_remaining_milli' => $quantity, 'unit_purchase_cost4' => $unitCost, 'landed_unit_cost4' => $unitCost];
        foreach (['purchase' => $cost, 'transport' => 0, 'labor' => 0] as $component => $value) {
            $values[$component.'_original_cost4'] = $values[$component.'_remaining_cost4'] = $value;
        }
        $item = DB::table('inventory_batch_items')->insertGetId($values);
        $this->move($actor, $product, $item, $operation, $kind, ['quantity_delta_milli' => $quantity, 'purchase_delta_cost4' => $cost, 'transport_delta_cost4' => 0, 'labor_delta_cost4' => 0]);

        return $cost;
    }

    /** @param array<string, int> $deltas */
    private function move(User $actor, Product $product, int $item, int $operation, string $reason, array $deltas): void
    {
        DB::table('stock_movements')->insert($deltas + ['tenant_id' => $this->ledger->context->requireId(), 'product_id' => $product->id, 'batch_item_id' => $item,
            'operation_id' => $operation, 'actor_id' => $actor->id, 'reason' => $reason, 'policy_version' => self::POLICY, 'posted_at' => now('UTC')]);
        $this->stock->reconcile(InventoryBatchItem::query()->findOrFail($item));
    }
}
