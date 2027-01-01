<?php

namespace App\Services;

use App\Models\InventoryBatchItem;
use App\Models\Product;
use App\Models\StockMovement;
use App\Support\Exact;
use App\Support\TenantContext;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class InventoryQuery
{
    public function __construct(private TenantContext $context, private DeliveryLots $lots) {}

    public function posted(int $productId): Builder
    {
        return InventoryBatchItem::query()->where('product_id', $productId)
            ->whereHas('batch', fn (Builder $query) => $query->where('posting_status', 'posted')->whereNotNull('available_at'));
    }

    public function eligible(int $productId, bool $lock = false): Builder
    {
        return $this->inSellingOrder($this->posted($productId), $lock);
    }

    /**
     * The sellable lots of several products in one question, oldest first within each product.
     *
     * @param  list<int>  $productIds
     * @return Collection<int, Collection<int, InventoryBatchItem>> keyed by product, then by lot
     */
    public function eligibleFor(array $productIds, bool $lock = false): Collection
    {
        $query = InventoryBatchItem::query()->whereIn('product_id', $productIds)
            ->whereHas('batch', fn (Builder $query) => $query->where('posting_status', 'posted')->whereNotNull('available_at'))
            ->orderBy('product_id');

        return $this->inSellingOrder($query, $lock)->get()->groupBy('product_id')->map(fn (Collection $lots): Collection => $lots->keyBy('id'));
    }

    /**
     * @param  list<int>  $productIds
     * @return list<int> the products whose old stock is still waiting to be converted
     */
    public function legacyPending(array $productIds): array
    {
        return InventoryBatchItem::query()->whereIn('product_id', $productIds)->where('stock_status', 'legacy')->where('qty_remaining', '>', 0)
            ->distinct()->pluck('product_id')->map(fn (mixed $id): int => (int) $id)->all();
    }

    private function inSellingOrder(Builder $query, bool $lock): Builder
    {
        return $query->where('stock_status', 'saleable')->where('qty_remaining_milli', '>', 0)
            ->orderBy(DB::table('inventory_batches')->select('available_at')->whereColumn('inventory_batches.id', 'inventory_batch_items.batch_id')->where('tenant_id', $this->context->requireId()))
            ->orderBy('batch_id')->orderBy('id')->when($lock, fn (Builder $query) => $query->lockForUpdate());
    }

    public function lowStockIds(): \Illuminate\Database\Query\Builder
    {
        $products = Product::query()->select('id', 'low_stock_threshold_milli')->whereNull('archived_at')
            ->whereNotNull('low_stock_threshold_milli')
            ->whereDoesntHave('batchItems', fn ($q) => $q->where('stock_status', 'legacy')->where('qty_remaining', '>', 0))
            ->withSum(['batchItems as available' => fn ($q) => $q->where('stock_status', 'saleable')
                ->whereHas('batch', fn ($b) => $b->where('posting_status', 'posted')->whereNotNull('available_at'))], 'qty_remaining_milli');

        return DB::query()->fromSub($products, 'balances')->whereRaw('COALESCE(available,0) <= low_stock_threshold_milli')->select('id');
    }

    /** What the shop last paid for one unit, in cost units (four decimals), or null when nothing was ever received. */
    public function latestUnitCost4(int $productId): ?int
    {
        $item = $this->posted($productId)->where('qty_received_milli', '>', 0)->whereNotIn('id', $this->lots->withdrawn())
            ->orderByDesc(DB::table('inventory_batches')->select('available_at')->whereColumn('inventory_batches.id', 'inventory_batch_items.batch_id')->where('tenant_id', $this->context->requireId()))
            ->orderByDesc('batch_id')->orderByDesc('id')->first();
        if (! $item) {
            return null;
        }
        // A corrected price counts even when none of that delivery is left.
        $root = $this->lots->root($item->id);
        $corrected = $root === null ? null : $this->lots->unitCost4($root);
        if ($corrected !== null) {
            $first = InventoryBatchItem::query()->findOrFail($root);

            return Exact::add($corrected, Exact::rounded((int) $first->transport_original_cost4 + (int) $first->labor_original_cost4, 1000, (int) $first->qty_received_milli, Exact::COST_MAX), Exact::COST_MAX);
        }
        $cost = 0;
        foreach (['purchase', 'transport', 'labor'] as $component) {
            $cost = Exact::add($cost, (int) $item->{$component.'_original_cost4'}, Exact::COST_MAX);
        }

        return Exact::rounded($cost, 1000, (int) $item->qty_received_milli, Exact::COST_MAX);
    }

    /**
     * What was paid for one, newest delivery first: the price, the day and who it came from. Deliveries taken out
     * are left out, and a corrected price is shown as corrected. Only for people who may see costs.
     *
     * @param  list<int>  $productIds
     * @return array<int, list<array{price: string, date: string, supplier: ?string}>>
     */
    public function lastPurchases(array $productIds, int $each = 1): array
    {
        $tenant = $this->context->requireId();
        $rows = DB::table('inventory_batch_items as item')
            ->join('inventory_batches as batch', fn ($join) => $join->on('batch.id', '=', 'item.batch_id')->where('batch.tenant_id', $tenant))
            ->leftJoin('suppliers', fn ($join) => $join->on('suppliers.id', '=', 'batch.supplier_id')->where('suppliers.tenant_id', $tenant))
            ->where('item.tenant_id', $tenant)->whereIn('item.product_id', $productIds)->where('batch.posting_status', 'posted')
            ->whereIn('batch.source_kind', [StockMovement::SUPPLIER_RECEIPT, StockMovement::OPENING_STOCK])
            ->whereNotNull('item.unit_purchase_cost4')->whereNotIn('item.id', $this->lots->withdrawn())
            ->orderByDesc('batch.available_at')->orderByDesc('batch.id')->orderByDesc('item.id')
            ->get(['item.id', 'item.product_id', 'item.unit_purchase_cost4', 'batch.received_date', 'suppliers.name as supplier']);

        return $rows->groupBy('product_id')->map(fn (Collection $bought): array => $bought->take($each)->map(fn (object $row): array => [
            'price' => (string) preg_replace('/(\.\d\d)00$/', '$1', Exact::format($this->lots->unitCost4((int) $row->id) ?? (int) $row->unit_purchase_cost4, 4)),
            'date' => substr((string) $row->received_date, 0, 10), 'supplier' => $row->supplier,
        ])->values()->all())->all();
    }

    /** @return array<string,int|string|bool> */
    public function balance(Product $product, bool $costs = false): array
    {
        $query = $this->posted($product->id);
        $total = (int) (clone $query)->sum('qty_remaining_milli');
        $saleable = (int) (clone $query)->where('stock_status', 'saleable')->sum('qty_remaining_milli');
        $legacy = InventoryBatchItem::query()->where('product_id', $product->id)->where('stock_status', 'legacy')->where('qty_remaining', '>', 0)->exists();
        $result = ['quantity_milli' => $total, 'saleable_milli' => $saleable, 'quarantined_milli' => $total - $saleable, 'legacy_pending' => $legacy];
        if ($costs) {
            $value = 0;
            foreach (['purchase', 'transport', 'labor'] as $component) {
                $result[$component.'_cost4'] = (int) (clone $query)->sum($component.'_remaining_cost4');
                $value = Exact::add($value, $result[$component.'_cost4'], Exact::COST_MAX);
            }
            $result['value_cost4'] = $value;
        }
        Exact::add(0, $total, Exact::QUANTITY_MAX);

        return $result;
    }

    /** @return array{expected_milli:int,fingerprint:string} */
    public function snapshot(Product $product): array
    {
        $balance = $this->balance($product, true);
        abort_if($balance['legacy_pending'], 409, 'inventory.legacy_pending');
        $last = DB::table('stock_movements')->where('tenant_id', $this->context->requireId())->where('product_id', $product->id)->max('id');

        return ['expected_milli' => $balance['quantity_milli'], 'fingerprint' => hash('sha256', json_encode([$product->unit, $balance, $last], JSON_THROW_ON_ERROR))];
    }

    /** Throws on a broken quantity/component invariant. */
    public function reconcile(InventoryBatchItem $item): void
    {
        $this->reconcileAll([$item]);
    }

    /**
     * Checks every lot against the sum of its movements with one question.
     *
     * @param  iterable<InventoryBatchItem>  $items
     */
    public function reconcileAll(iterable $items): void
    {
        $items = collect($items);
        if ($items->isEmpty()) {
            return;
        }
        $sums = DB::table('stock_movements')->where('tenant_id', $this->context->requireId())->whereIn('batch_item_id', $items->pluck('id')->all())->groupBy('batch_item_id')
            ->selectRaw('batch_item_id, SUM(quantity_delta_milli) AS quantity, SUM(purchase_delta_cost4) AS purchase, SUM(transport_delta_cost4) AS transport, SUM(labor_delta_cost4) AS labor')
            ->get()->keyBy('batch_item_id');
        foreach ($items as $item) {
            $sum = $sums->get($item->id);
            abort_unless((int) ($sum->quantity ?? 0) === (int) $item->qty_remaining_milli
                && $item->qty_remaining_milli >= 0 && $item->qty_remaining_milli <= $item->qty_received_milli, 409, 'inventory.reconciliation_failed');
            foreach (['purchase', 'transport', 'labor'] as $component) {
                $remaining = (int) $item->{$component.'_remaining_cost4'};
                abort_unless($remaining >= 0 && $remaining <= $item->{$component.'_original_cost4'}
                    && (int) ($sum->$component ?? 0) === $remaining
                    && ($item->qty_remaining_milli > 0 || $remaining === 0), 409, 'inventory.reconciliation_failed');
            }
        }
    }
}
