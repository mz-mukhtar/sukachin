<?php

namespace App\Services;

use App\Models\InventoryBatchItem;
use App\Models\InventoryReceipt;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\Tenant;
use App\Models\User;
use App\Support\Exact;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use InvalidArgumentException;
use OverflowException;

/**
 * The owner puts a posted delivery right. While nothing of it has gone, the wrong delivery is taken out and
 * the right one entered (or it is only taken out). Once some has gone, only the price can be right: what is
 * left takes the new price, and the difference for what has gone counts on the day it is found.
 * Nothing posted is edited; stock moves by new movements.
 */
class DeliveryFix
{
    public const POLICY = 'p05-2027-01-01-delivery-fixes';

    public function __construct(private RetailLedger $ledger, private InventoryQuery $stock, private InventoryService $inventory, private DeliveryLots $lots, private ActivityLog $activity) {}

    /** What was done to this delivery last: replaced, removed, price, or nothing. */
    public function last(InventoryReceipt $receipt): ?object
    {
        return $this->ledger->table('delivery_fixes')->where('receipt_id', $receipt->id)->orderByDesc('id')->first(['kind', 'replacement_receipt_id']);
    }

    public function fixable(InventoryReceipt $receipt): bool
    {
        return $receipt->status === 'posted' && ! in_array($this->last($receipt)?->kind, ['replaced', 'removed'], true);
    }

    /**
     * What the screen shows.
     *
     * @return array{untouched: bool, transport: string, lines: list<array<string, mixed>>}
     */
    public function state(InventoryReceipt $receipt): array
    {
        abort_unless($this->fixable($receipt), 409, 'inventory.conflict');
        $items = $receipt->batch->items()->orderBy('id')->get();
        $names = Product::query()->whereIn('id', $items->pluck('product_id'))->pluck('name', 'id');
        $untouched = $this->untouched($receipt, $items);

        return ['untouched' => $untouched, 'transport' => Exact::format((int) $items->sum('transport_original_cost4') / 100, 2),
            'lines' => $items->map(function (InventoryBatchItem $item) use ($names): array {
                $family = $this->family($item);

                return ['item' => $item->id, 'product' => (string) $names[$item->product_id], 'product_id' => $item->product_id, 'unit' => $item->unit_snapshot,
                    'quantity' => Exact::quantityText((int) $item->qty_received_milli, $item->unit_snapshot),
                    'unit_cost' => $this->plain($this->price($item)),
                    'left' => Exact::quantityText((int) $family->sum('qty_remaining_milli'), $item->unit_snapshot),
                    'gone' => Exact::quantityText((int) $item->qty_received_milli - (int) $family->sum('qty_remaining_milli'), $item->unit_snapshot)];
            })->values()->all()];
    }

    /**
     * @param  array<string, mixed>  $input
     * @return array{id: int, replay: bool}
     */
    public function fix(User $actor, InventoryReceipt $receipt, array $input): array
    {
        $data = Validator::make($input, [
            'tenant_id' => ['prohibited'], 'operation_key' => ['required', 'uuid'], 'mode' => ['required', 'in:replace,remove,price'],
            'transport' => ['nullable', 'string', 'max:20'], 'lines' => ['required_unless:mode,remove', 'array', 'list', 'max:100'],
            'lines.*.item' => ['required', 'integer', 'min:1', 'distinct'], 'lines.*.quantity' => ['nullable', 'string', 'max:20'], 'lines.*.unit_cost' => ['required', 'string', 'max:22'],
        ])->validate();
        $given = [];
        foreach ($data['mode'] === 'remove' ? [] : $data['lines'] as $index => $line) {
            try {
                $cost = Exact::parse($line['unit_cost'], 4, Exact::COST_MAX);
            } catch (InvalidArgumentException|OverflowException $exception) {
                throw ValidationException::withMessages(["lines.$index.unit_cost" => $exception->getMessage()]);
            }
            if ($cost === 0) {
                throw ValidationException::withMessages(["lines.$index.unit_cost" => 'inventory.price_needed']);
            }
            $given[(int) $line['item']] = ['cost' => $cost, 'quantity' => (string) ($line['quantity'] ?? '')];
        }
        $transport = (string) ($data['transport'] ?? '') ?: '0';
        $meaning = [$receipt->id, $data['mode'], $given, $transport];

        return $this->ledger->run($actor, 'receipt.fix', $data['operation_key'], $meaning, function (User $user): void {
            abort_unless($this->ledger->access->allows($user, 'costs.correct'), 403);
        }, function (User $user, Tenant $tenant, int $operation) use ($receipt, $data, $given, $transport): int {
            $current = InventoryReceipt::query()->lockForUpdate()->findOrFail($receipt->id);
            abort_unless($this->fixable($current), 409, 'inventory.conflict');
            $items = $current->batch->items()->orderBy('id')->lockForUpdate()->get();
            // A sale made since the screen was opened changes what can be done.
            abort_unless($this->untouched($current, $items) === ($data['mode'] !== 'price'), 409, 'inventory.fix_changed');
            abort_unless($data['mode'] === 'remove' || $items->pluck('id')->diff(array_keys($given))->isEmpty() && count($given) === $items->count(), 409, 'inventory.fix_changed');

            return $data['mode'] === 'price'
                ? $this->correctPrice($user, $tenant, $current, $items, $given, $operation)
                : $this->replace($user, $tenant, $current, $items, $data['mode'] === 'remove' ? null : $given, $transport, $operation);
        });
    }

    /** Nothing of the delivery has moved since it arrived. */
    private function untouched(InventoryReceipt $receipt, Collection $items): bool
    {
        return $this->ledger->table('stock_movements')->whereIn('batch_item_id', $items->pluck('id'))->count() === $items->count()
            && ! $this->ledger->table('delivery_fixes')->where('receipt_id', $receipt->id)->exists();
    }

    /** @return \Illuminate\Database\Eloquent\Collection<int, InventoryBatchItem> every lot that holds or held some of this one */
    private function family(InventoryBatchItem $item, bool $lock = false): \Illuminate\Database\Eloquent\Collection
    {
        return InventoryBatchItem::query()->whereIn('id', $this->lots->family($item->id))->orderBy('id')->when($lock, fn ($query) => $query->lockForUpdate())->get();
    }

    private function price(InventoryBatchItem $item): int
    {
        return $this->lots->unitCost4($item->id) ?? (int) $item->unit_purchase_cost4;
    }

    private function plain(int $cost4): string
    {
        return (string) preg_replace('/(\.\d\d)00$/', '$1', Exact::format($cost4, 4));
    }

    /** @param ?array<int, array{cost: int, quantity: string}> $given null to take the delivery out and enter nothing */
    private function replace(User $actor, Tenant $tenant, InventoryReceipt $receipt, Collection $items, ?array $given, string $transport, int $operation): int
    {
        foreach ($items as $item) {
            $this->takeOut($actor, $item, $operation);
        }
        $payload = null;
        if ($given !== null) {
            $payload = $receipt->payload_json;
            $payload['transport_total'] = $transport;
            $byProduct = $items->keyBy('product_id');
            foreach ($payload['lines'] as $index => $line) {
                $item = $byProduct[$line['product_id']];
                $payload['lines'][$index]['quantity'] = $given[$item->id]['quantity'];
                $payload['lines'][$index]['unit_purchase_cost'] = Exact::format($given[$item->id]['cost'], 4);
            }
        }
        $replacement = $payload === null ? null : $this->inventory->replacement($actor, $receipt, $payload, $operation);
        $id = $this->record($actor, $tenant, $operation, $given === null ? 'removed' : 'replaced', $receipt->id, 0, $replacement?->id);
        foreach ($items as $item) {
            $this->link($id, $item->id, null, (int) $item->unit_purchase_cost4);
        }
        $this->note($actor, $tenant, $given === null ? 'delivery.removed' : 'delivery.fixed', $items, $receipt);

        return $id;
    }

    /** @param array<int, array{cost: int, quantity: string}> $given */
    private function correctPrice(User $actor, Tenant $tenant, InventoryReceipt $receipt, Collection $items, array $given, int $operation): int
    {
        $changes = [];
        $difference = 0;
        foreach ($items as $item) {
            $old = $this->price($item);
            $new = $given[$item->id]['cost'];
            if ($new === $old) {
                continue;
            }
            $family = $this->family($item, true);
            $left = (int) $family->sum('qty_remaining_milli');
            $gone = (int) $item->qty_received_milli - $left;
            // Signed: a lower price gives money back to the profit.
            $difference += ($new > $old ? 1 : -1) * DeliveryLots::cost(abs($new - $old), $gone);
            $changes[] = [$item, $family, $left, $new];
        }
        if (! $changes) {
            throw ValidationException::withMessages(['lines' => 'inventory.fix_same']);
        }
        $id = $this->record($actor, $tenant, $operation, 'price', $receipt->id, $difference);
        foreach ($changes as [$item, $family, $left, $new]) {
            if ($left === 0) {
                $this->link($id, $item->id, null, $new);

                continue;
            }
            $transport = (int) $family->sum('transport_remaining_cost4');
            $labor = (int) $family->sum('labor_remaining_cost4');
            foreach ($family->where('qty_remaining_milli', '>', 0) as $lot) {
                $this->takeOut($actor, $lot, $operation);
            }
            $this->link($id, $item->id, $this->newLot($actor, $item, $left, $new, DeliveryLots::cost($new, $left), $transport, $labor, $operation, StockMovement::DELIVERY_FIX), $new);
        }
        $this->note($actor, $tenant, 'delivery.fixed', collect(array_column($changes, 0)), $receipt);

        return $id;
    }

    /** All that is left in a lot leaves it, by a movement of its own. */
    private function takeOut(User $actor, InventoryBatchItem $item, int $operation): void
    {
        $this->stock->reconcile($item);
        $movement = ['quantity_delta_milli' => -(int) $item->qty_remaining_milli];
        $values = ['qty_remaining_milli' => 0];
        foreach (['purchase', 'transport', 'labor'] as $component) {
            $movement[$component.'_delta_cost4'] = -(int) $item->{$component.'_remaining_cost4'};
            $values[$component.'_remaining_cost4'] = 0;
        }
        $this->ledger->table('inventory_batch_items')->where('id', $item->id)->update($values);
        $this->move($actor, $item->product_id, $item->id, $operation, StockMovement::DELIVERY_FIX, $movement);
    }

    /**
     * A lot that takes the place of another in the selling order: same arrival time, so the oldest still sells first.
     */
    public function newLot(User $actor, InventoryBatchItem $like, int $milli, int $unitCost4, int $purchase, int $transport, int $labor, int $operation, string $reason): int
    {
        $tenant = $this->ledger->context->requireId();
        $batch = $like->batch;
        $batchId = DB::table('inventory_batches')->insertGetId(['tenant_id' => $tenant, 'batch_code' => 'FIX-'.Str::ulid(), 'received_date' => $batch->received_date->toDateString(),
            'posting_status' => 'posted', 'source_kind' => StockMovement::DELIVERY_FIX, 'currency' => 'ETB', 'policy_version' => self::POLICY, 'available_at' => $batch->getRawOriginal('available_at'), 'actor_id' => $actor->id]);
        $costs = ['purchase' => $purchase, 'transport' => $transport, 'labor' => $labor];
        $values = ['tenant_id' => $tenant, 'batch_id' => $batchId, 'product_id' => $like->product_id, 'stock_status' => $like->stock_status, 'unit_snapshot' => $like->unit_snapshot,
            'qty_received_milli' => $milli, 'qty_remaining_milli' => $milli, 'unit_purchase_cost4' => $unitCost4,
            'landed_unit_cost4' => Exact::rounded(array_sum($costs), 1000, $milli, Exact::COST_MAX)];
        foreach ($costs as $component => $value) {
            $values[$component.'_original_cost4'] = $values[$component.'_remaining_cost4'] = $value;
        }
        $item = DB::table('inventory_batch_items')->insertGetId($values);
        $this->move($actor, $like->product_id, $item, $operation, $reason, ['quantity_delta_milli' => $milli, 'purchase_delta_cost4' => $purchase, 'transport_delta_cost4' => $transport, 'labor_delta_cost4' => $labor]);

        return $item;
    }

    public function record(User $actor, Tenant $tenant, int $operation, string $kind, ?int $receipt, int $difference, ?int $replacement = null, ?int $return = null): int
    {
        return DB::table('delivery_fixes')->insertGetId(['tenant_id' => $tenant->id, 'receipt_id' => $receipt, 'replacement_receipt_id' => $replacement, 'return_id' => $return,
            'operation_id' => $operation, 'actor_id' => $actor->id, 'kind' => $kind, 'difference_cost4' => $difference, 'created_at' => now('UTC')]);
    }

    public function link(int $fix, int $root, ?int $new, int $unitCost4): void
    {
        DB::table('delivery_fix_lots')->insert(['tenant_id' => $this->ledger->context->requireId(), 'fix_id' => $fix, 'root_item_id' => $root, 'new_item_id' => $new, 'unit_cost4' => $unitCost4]);
    }

    private function note(User $actor, Tenant $tenant, string $event, Collection $items, InventoryReceipt $receipt): void
    {
        $names = Product::query()->whereIn('id', $items->pluck('product_id'))->orderBy('name')->pluck('name')->implode(', ');
        $this->activity->record($actor, (int) $tenant->id, $event, ['name' => Str::limit($names, 80)], 'receipt', $receipt->id);
    }

    /** @param array<string, int> $deltas */
    private function move(User $actor, int $product, int $item, int $operation, string $reason, array $deltas): void
    {
        DB::table('stock_movements')->insert($deltas + ['tenant_id' => $this->ledger->context->requireId(), 'product_id' => $product, 'batch_item_id' => $item,
            'operation_id' => $operation, 'actor_id' => $actor->id, 'reason' => $reason, 'policy_version' => self::POLICY, 'posted_at' => now('UTC')]);
        $this->stock->reconcile(InventoryBatchItem::query()->findOrFail($item));
    }
}
