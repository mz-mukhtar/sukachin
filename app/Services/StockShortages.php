<?php

namespace App\Services;

use App\Models\Product;
use App\Models\Tenant;
use App\Models\User;
use App\Support\Exact;
use App\Support\FifoAllocation;
use Illuminate\Support\Facades\DB;

/**
 * Stock that was sold without being on record. It is closed by counting the product, where the counted
 * number is final, or by saying that the goods came from stock that has since been recorded. Nothing closes itself.
 */
class StockShortages
{
    public const FIXER_ROLES = ['manager', 'cashier', 'storekeeper', 'accountant'];

    public function __construct(private RetailLedger $ledger, private InventoryQuery $stock, private FifoAllocation $fifo, private SaleStock $saleStock, private ActivityLog $activity) {}

    /** @return list<int> the staff the owner lets fix missing stock */
    public function fixers(): array
    {
        $json = $this->ledger->table('stock_fixers')->latest('id')->value('staff');

        return $json ? json_decode($json, true, flags: JSON_THROW_ON_ERROR) : [];
    }

    public function canFix(User $actor): bool
    {
        return $this->ledger->access->allows($actor, 'inventory.shortage');
    }

    public function open(int $productId): bool
    {
        return $this->ledger->table('stock_shortages')->where('product_id', $productId)->where('status', 'open')->exists();
    }

    /** @param list<mixed> $staff */
    public function saveFixers(User $actor, string $key, array $staff): array
    {
        $staff = array_values(array_unique(array_map('intval', $staff)));
        sort($staff);

        return $this->ledger->run($actor, 'stock.fixers', $key, $staff, fn (User $user) => abort_unless($this->ledger->access->allows($user, 'shop.settings.update'), 403), function (User $user, Tenant $tenant) use ($staff): int {
            abort_unless($this->ledger->table('users')->whereIn('id', $staff)->where('is_active', true)->whereNotNull('email_verified_at')->whereIn('role', self::FIXER_ROLES)->count() === count($staff), 422, 'retail.invalid');
            $previous = $this->fixers();
            $id = DB::table('stock_fixers')->insertGetId(['tenant_id' => $tenant->id, 'actor_id' => $user->id, 'staff' => json_encode($staff), 'changed_at' => now('UTC')]);
            $this->activity->record($user, (int) $tenant->id, 'stock.fixers_changed', ['old' => $previous, 'new' => $staff], 'stock_fixers', $id);

            return $id;
        });
    }

    /** How much of a shortage still needs explaining, after any of those goods came back. */
    public function outstanding(object $shortage): int
    {
        return (int) $shortage->quantity_milli - (int) $this->ledger->table('return_unrecorded')->where('shortage_id', $shortage->id)->sum('quantity_milli');
    }

    /** A counted number covers everything sold before it, so nothing more is taken off. Call inside the correction. */
    public function closeByCount(User $actor, int $productId): void
    {
        $this->ledger->table('stock_shortages')->where('product_id', $productId)->where('status', 'open')->update(['status' => 'counted', 'closed_by' => $actor->id, 'closed_at' => now('UTC')]);
    }

    /** The goods sold really came from stock recorded since: take them from it now. */
    public function takeFromStock(User $actor, int $shortage, string $key): array
    {
        return $this->ledger->run($actor, 'stock.shortage', $key, [$shortage], fn (User $user) => abort_unless($this->canFix($user), 403), function (User $user, Tenant $tenant, int $operation) use ($shortage): int {
            $record = $this->ledger->table('stock_shortages')->lockForUpdate()->find($shortage) ?? abort(404);
            abort_unless($record->status === 'open', 409, 'retail.state');
            $product = Product::query()->lockForUpdate()->findOrFail($record->product_id);
            $lots = $this->stock->eligible($product->id, true)->get()->keyBy('id');
            $quantity = $this->outstanding($record);
            $estimate = (int) $record->estimated_cost4 - (int) $this->ledger->table('return_unrecorded')->where('shortage_id', $record->id)->sum('cost4');
            abort_if($lots->sum('qty_remaining_milli') < $quantity, 409, 'pay.not_enough_stock');
            $this->stock->reconcileAll($lots);
            $allocations = $this->fifo->plan($lots->values()->toArray(), $quantity);
            $weights = array_map(fn (array $allocation): int => $allocation['purchase_cost4'] + $allocation['labor_cost4'] + $allocation['transport_cost4'], $allocations);
            $shares = Exact::allocate(Exact::postedCost(array_sum($weights))['cogs_minor'], $weights);
            foreach ($allocations as $index => $allocation) {
                $allocations[$index]['posted_cogs_minor'] = $shares[$index];
            }
            $sequence = (int) $this->ledger->table('sale_batch_allocations')->where('sale_line_id', $record->sale_line_id)->max('sequence');
            $this->saleStock->take($user, $operation, (int) $record->sale_line_id, $product->id, $product->unit, $allocations, $sequence);
            // The sale keeps its estimate. The difference is posted today, so earlier days stay as they were.
            $this->ledger->table('stock_shortages')->where('id', $record->id)->update(['status' => 'taken', 'difference_cost4' => array_sum($weights) - $estimate,
                'operation_id' => $operation, 'closed_by' => $user->id, 'closed_at' => now('UTC')]);

            return (int) $record->id;
        });
    }
}
