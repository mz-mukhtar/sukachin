<?php

namespace App\Services;

use App\Models\InventoryBatchItem;
use App\Models\StockMovement;
use App\Models\User;
use App\Support\Exact;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

/** Takes the allocated lots of one sale line out of stock. Call inside the posting, with the lots locked. */
class SaleStock
{
    public function __construct(private RetailLedger $ledger, private InventoryQuery $stock) {}

    /** @param list<array<string, int>> $allocations each with batch_item_id, quantity, component costs and posted_cogs_minor */
    public function take(User $actor, int $operation, int $lineId, int $productId, string $unit, array $allocations, int $sequence = 0): void
    {
        $common = ['tenant_id' => $this->ledger->context->requireId(), 'policy_version' => Exact::POLICY];
        foreach ($allocations as $index => $allocation) {
            $item = InventoryBatchItem::query()->where('product_id', $productId)->findOrFail($allocation['batch_item_id']);
            DB::table('sale_batch_allocations')->insert($common + ['sale_line_id' => $lineId, 'inventory_batch_item_id' => $item->id, 'unit_snapshot' => $unit,
                'qty_allocated_milli' => $allocation['quantity_milli'], 'sequence' => $sequence + $index + 1, ...Arr::only($allocation, ['posted_cogs_minor', 'purchase_cost4', 'labor_cost4', 'transport_cost4'])]);
            $balances = ['qty_remaining_milli' => $item->qty_remaining_milli - $allocation['quantity_milli']];
            $movement = ['quantity_delta_milli' => -$allocation['quantity_milli']];
            foreach (['purchase', 'transport', 'labor'] as $component) {
                $balances[$component.'_remaining_cost4'] = $item->{$component.'_remaining_cost4'} - $allocation[$component.'_cost4'];
                $movement[$component.'_delta_cost4'] = -$allocation[$component.'_cost4'];
            }
            $this->ledger->table('inventory_batch_items')->where('id', $item->id)->update($balances);
            DB::table('stock_movements')->insert($common + $movement + ['product_id' => $productId, 'batch_item_id' => $item->id, 'operation_id' => $operation, 'actor_id' => $actor->id, 'reason' => StockMovement::CASH_SALE, 'posted_at' => now('UTC')]);
            $this->stock->reconcile($item->refresh());
        }
    }
}
