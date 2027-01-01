<?php

namespace App\Services;

use App\Models\InventoryBatchItem;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\Tenant;
use App\Models\User;
use App\Support\Exact;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class ReturnValuation
{
    public const POLICY = 'p05-2026-11-29-returns';

    public function __construct(private RetailLedger $ledger, private InventoryQuery $inventory, private DeliveryLots $lots, private DeliveryFix $fixes) {}

    /** How much of a sale line has already come back. */
    public function returnedMilli(int $lineId): int
    {
        return (int) $this->ledger->table('return_allocations')->where('sale_line_id', $lineId)->sum('quantity_milli')
            + (int) $this->ledger->table('return_unrecorded')->where('sale_line_id', $lineId)->sum('quantity_milli');
    }

    /**
     * Units of a line sold without stock on record, not yet returned. They are valued at what that sale recorded:
     * the estimated cost and its share of the cost of goods. Units later taken from stock have lots like any other.
     *
     * @return array{id: int, quantity: int, returned: int, cost4: int, cogs: int}|null
     */
    private function unrecorded(object $line): ?array
    {
        $shortage = $this->ledger->table('stock_shortages')->where('sale_line_id', $line->id)->where('status', '!=', 'taken')->first();
        if (! $shortage) {
            return null;
        }

        return ['id' => (int) $shortage->id, 'quantity' => (int) $shortage->quantity_milli, 'cost4' => (int) $shortage->estimated_cost4,
            'returned' => (int) $this->ledger->table('return_unrecorded')->where('shortage_id', $shortage->id)->sum('quantity_milli'),
            'cogs' => (int) $line->line_cogs_minor - (int) $this->ledger->table('sale_batch_allocations')->where('sale_line_id', $line->id)->sum('posted_cogs_minor')];
    }

    public function quote(int $saleId, array $data): array
    {
        $sale = $this->ledger->table('sales')->where('policy_version', Exact::POLICY)->where('currency', 'ETB')->find($saleId) ?? abort(404);
        $lines = $this->ledger->table('sale_lines')->where('sale_id', $saleId)->get()->keyBy('id');
        $allocated = $used = $slices = $missing = [];
        $refund = $tax = $cogs = $restored = 0;
        $rows = $data['items'];
        // Without a named lot, units come back newest lot first, and within a line the damaged before the good.
        usort($rows, fn ($a, $b) => [$a['line'], empty($a['allocation']), $a['allocation'] ?? 0, $a['disposition']] <=> [$b['line'], empty($b['allocation']), $b['allocation'] ?? 0, $b['disposition']]);
        foreach ($rows as $row) {
            $line = $lines->get($row['line']) ?? abort(422, 'retail.return_limit');
            abort_unless($line->policy_version === Exact::POLICY && $line->qty_milli > 0 && $line->net_minor + $line->line_tax_minor === $line->line_total_minor, 409, 'retail.return_limit');
            $remaining = Exact::quantity($row['quantity'], $line->unit_snapshot);
            abort_unless($remaining > 0, 422, 'retail.return_limit');
            $prior = $this->ledger->table('return_allocations');
            $used[$line->id] ??= $this->returnedMilli((int) $line->id);
            abort_if($line->qty_milli < $used[$line->id] + $remaining, 409, 'retail.return_limit');
            $lineTax = fn (int $gross): int => $line->line_total_minor ? Exact::rounded($line->line_tax_minor, $gross, $line->line_total_minor) : 0;
            $resell = $row['disposition'] === 'resellable';
            // What was sold last, the units with no stock on record, comes back first unless a lot is named.
            $short = empty($row['allocation']) ? ($missing[$line->id] ?? $this->unrecorded($line)) : null;
            $take = $short ? min($remaining, $short['quantity'] - $short['returned']) : 0;
            if ($take > 0) {
                if ($resell) {
                    $product = Product::findOrFail($line->product_id);
                    abort_unless($product->unit === $line->unit_snapshot && ! $this->inventory->balance($product)['legacy_pending'], 409, 'retail.inspection_required');
                }
                $share = fn (int $total): int => Exact::rounded($total, $short['returned'] + $take, $short['quantity']) - Exact::rounded($total, $short['returned'], $short['quantity']);
                $start = $used[$line->id];
                $gross0 = Exact::rounded($line->line_total_minor, $start, $line->qty_milli);
                $gross1 = Exact::rounded($line->line_total_minor, $start + $take, $line->qty_milli);
                $slice = ['unrecorded' => $short['id'], 'sale_line_id' => (int) $line->id, 'product' => (int) $line->product_id, 'unit' => $line->unit_snapshot, 'destination' => $resell ? 'linked' : null,
                    'quantity_milli' => $take, 'disposition' => $row['disposition'], 'gross_minor' => $gross1 - $gross0, 'tax_minor' => $lineTax($gross1) - $lineTax($gross0),
                    'purchase_cost4' => $share($short['cost4']), 'transport_cost4' => 0, 'labor_cost4' => 0, 'posted_cogs_minor' => $share($short['cogs'])];
                $refund += $slice['gross_minor'];
                $tax += $slice['tax_minor'];
                if ($resell) {
                    $cogs += $slice['posted_cogs_minor'];
                    $restored += $slice['purchase_cost4'];
                }
                $slices[] = $slice;
                $used[$line->id] += $take;
                $remaining -= $take;
                $missing[$line->id] = ['returned' => $short['returned'] + $take] + $short;
            }
            $candidates = $this->ledger->table('sale_batch_allocations')->where('sale_line_id', $line->id)->where('policy_version', Exact::POLICY)
                ->when(! empty($row['allocation']), fn ($q) => $q->where('id', $row['allocation']))->orderByDesc('sequence')->orderByDesc('id')->get();
            foreach ($candidates as $a) {
                if ($remaining === 0) {
                    break;
                }
                $allocated[$a->id] ??= (int) (clone $prior)->where('allocation_id', $a->id)->sum('quantity_milli');
                $before = $allocated[$a->id];
                $take = min($remaining, $a->qty_allocated_milli - $before);
                if ($take <= 0) {
                    continue;
                }
                $original = $this->inventory->posted($line->product_id)->find($a->inventory_batch_item_id) ?? abort(409, 'retail.return_limit');
                $destination = $row['destination'] ?? 'original';
                if ($resell) {
                    $product = Product::findOrFail($line->product_id);
                    abort_unless($product->unit === $line->unit_snapshot && $original->unit_snapshot === $line->unit_snapshot
                        && $original->stock_status === 'saleable' && ! $this->inventory->balance($product)['legacy_pending'], 409, 'retail.inspection_required');
                    $this->inventory->reconcile($original);
                }
                $start = $used[$line->id];
                $end = $start + $take;
                $gross0 = Exact::rounded($line->line_total_minor, $start, $line->qty_milli);
                $gross1 = Exact::rounded($line->line_total_minor, $end, $line->qty_milli);
                $slice = ['allocation_id' => (int) $a->id, 'sale_line_id' => (int) $line->id, 'source' => (int) $original->id, 'product' => (int) $line->product_id, 'unit' => $line->unit_snapshot,
                    'destination' => $resell ? $destination : null, 'quantity_milli' => $take, 'disposition' => $row['disposition'], 'attribution' => empty($row['allocation']) ? 'reverse_original' : 'identified',
                    'gross_minor' => $gross1 - $gross0, 'tax_minor' => $lineTax($gross1) - $lineTax($gross0), 'previous_milli' => $before];
                foreach (['purchase_cost4', 'transport_cost4', 'labor_cost4', 'posted_cogs_minor'] as $field) {
                    abort_if($a->$field === null, 409, 'retail.return_limit');
                    $slice[$field] = Exact::rounded($a->$field, $before + $take, $a->qty_allocated_milli) - Exact::rounded($a->$field, $before, $a->qty_allocated_milli);
                }
                // Where the delivery's price was corrected since, the goods go back at the right price.
                $root = $resell ? $this->lots->root((int) $original->id) : null;
                if ($root !== null && $this->lots->unitCost4($root) !== (int) $original->unit_purchase_cost4) {
                    $slice['fixed'] = ['root' => $root, 'item' => (int) $original->id, 'unit_cost4' => $this->lots->unitCost4($root),
                        'extra_cost4' => DeliveryLots::cost($this->lots->unitCost4($root), $take) - DeliveryLots::cost((int) $original->unit_purchase_cost4, $take)];
                }
                $refund += $slice['gross_minor'];
                $tax += $slice['tax_minor'];
                if ($resell) {
                    $cogs += $slice['posted_cogs_minor'];
                    $restored += $slice['purchase_cost4'] + $slice['transport_cost4'] + $slice['labor_cost4'];
                }
                $slices[] = $slice;
                $used[$line->id] = $end;
                $allocated[$a->id] += $take;
                $remaining -= $take;
                if ($remaining === 0) {
                    break;
                }
            }
            abort_if($remaining, 409, 'retail.return_limit');
        }
        $priorRefund = (int) $this->ledger->table('customer_returns')->where('sale_id', $sale->id)->where('status', 'posted')->sum('refund_minor');
        abort_if($priorRefund + $refund > $sale->total_minor, 409, 'retail.return_limit');

        return compact('slices', 'refund', 'tax', 'cogs') + ['bridge' => $cogs * 100 - $restored];
    }

    public function settle(int $returnId, int $actor, int $operation, array $proposal): void
    {
        $tenant = $this->ledger->context->requireId();
        $now = now('UTC');
        $movements = [];
        foreach ($proposal['slices'] as $slice) {
            $destination = null;
            if (isset($slice['fixed'])) {
                $destination = $this->backAtRightPrice($returnId, $actor, $operation, $slice);
            } elseif ($slice['disposition'] === 'resellable') {
                $destination = $slice['source'] ?? null;
                if ($slice['destination'] === 'linked') {
                    $batch = DB::table('inventory_batches')->insertGetId(['tenant_id' => $tenant, 'batch_code' => 'R-'.Str::ulid(), 'received_date' => $now->copy()->timezone('Africa/Addis_Ababa')->toDateString(), 'posting_status' => 'posted', 'source_kind' => 'inspected_return', 'currency' => 'ETB', 'policy_version' => self::POLICY, 'available_at' => $now, 'actor_id' => $actor]);
                    $values = ['tenant_id' => $tenant, 'batch_id' => $batch, 'product_id' => $slice['product'], 'stock_status' => 'saleable', 'unit_snapshot' => $slice['unit'], 'qty_received_milli' => $slice['quantity_milli'], 'qty_remaining_milli' => 0];
                    foreach (['purchase', 'transport', 'labor'] as $component) {
                        $values[$component.'_original_cost4'] = $slice[$component.'_cost4'];
                        $values[$component.'_remaining_cost4'] = 0;
                    }
                    if (isset($slice['unrecorded'])) {
                        // A lot of its own, at the cost the sale recorded.
                        $values['unit_purchase_cost4'] = $values['landed_unit_cost4'] = Exact::rounded($slice['purchase_cost4'], 1000, $slice['quantity_milli'], Exact::COST_MAX);
                    }
                    $destination = DB::table('inventory_batch_items')->insertGetId($values);
                }
                $movement = $movements[$destination] ?? ['quantity_delta_milli' => 0, 'purchase_delta_cost4' => 0, 'transport_delta_cost4' => 0, 'labor_delta_cost4' => 0];
                $movement['quantity_delta_milli'] += $slice['quantity_milli'];
                foreach (['purchase', 'transport', 'labor'] as $component) {
                    $movement[$component.'_delta_cost4'] += $slice[$component.'_cost4'];
                }
                $movements[$destination] = $movement;
            }
            if (isset($slice['unrecorded'])) {
                DB::table('return_unrecorded')->insert(['tenant_id' => $tenant, 'return_id' => $returnId, 'sale_line_id' => $slice['sale_line_id'], 'shortage_id' => $slice['unrecorded'], 'disposition' => $slice['disposition'],
                    'quantity_milli' => $slice['quantity_milli'], 'cost4' => $slice['purchase_cost4'], 'posted_cogs_minor' => $slice['posted_cogs_minor'], 'gross_minor' => $slice['gross_minor'], 'tax_minor' => $slice['tax_minor']]);
                // Goods that are back need no explaining any more.
                $this->ledger->table('stock_shortages')->where('id', $slice['unrecorded'])->where('status', 'open')
                    ->where('quantity_milli', '<=', (int) $this->ledger->table('return_unrecorded')->where('shortage_id', $slice['unrecorded'])->sum('quantity_milli'))
                    ->update(['status' => 'returned', 'closed_by' => $actor, 'closed_at' => $now]);

                continue;
            }
            DB::table('return_allocations')->insert(Arr::except($slice, ['source', 'product', 'unit', 'destination', 'previous_milli', 'fixed']) + ['destination_id' => $destination, 'return_id' => $returnId, 'tenant_id' => $tenant]);
        }
        ksort($movements);
        foreach ($movements as $id => $movement) {
            $item = InventoryBatchItem::query()->lockForUpdate()->findOrFail($id);
            $values = ['qty_remaining_milli' => $item->qty_remaining_milli + $movement['quantity_delta_milli']];
            foreach (['purchase', 'transport', 'labor'] as $component) {
                $field = $component.'_remaining_cost4';
                $values[$field] = $item->$field + $movement[$component.'_delta_cost4'];
            }
            $this->ledger->table('inventory_batch_items')->where('id', $id)->update($values);
            DB::table('stock_movements')->insert($movement + ['tenant_id' => $tenant, 'batch_item_id' => $id, 'product_id' => $item->product_id, 'operation_id' => $operation, 'actor_id' => $actor, 'reason' => StockMovement::CUSTOMER_RETURN, 'policy_version' => self::POLICY, 'posted_at' => $now]);
            $this->inventory->reconcile($item->refresh());
        }
    }

    /**
     * A lot of its own for goods of a corrected delivery, and the part of the correction that comes back with them.
     *
     * @param  array<string, mixed>  $slice
     */
    private function backAtRightPrice(int $returnId, int $actor, int $operation, array $slice): int
    {
        $fixed = $slice['fixed'];
        $user = User::query()->where('tenant_id', $this->ledger->context->requireId())->findOrFail($actor);
        $tenant = Tenant::query()->findOrFail($this->ledger->context->requireId());
        $purchase = max(0, $slice['purchase_cost4'] + $fixed['extra_cost4']);
        $item = $this->fixes->newLot($user, InventoryBatchItem::query()->findOrFail($fixed['item']), $slice['quantity_milli'], $fixed['unit_cost4'], $purchase,
            $slice['transport_cost4'], $slice['labor_cost4'], $operation, StockMovement::CUSTOMER_RETURN);
        $fix = $this->fixes->record($user, $tenant, $operation, 'return', null, -($purchase - $slice['purchase_cost4']), null, $returnId);
        $this->fixes->link($fix, $fixed['root'], $item, $fixed['unit_cost4']);

        return $item;
    }
}
