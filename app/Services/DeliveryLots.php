<?php

namespace App\Services;

use App\Support\Exact;
use App\Support\TenantContext;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/**
 * After a price is corrected, what is left of a delivery lot lives in another lot. The lot the delivery
 * made and every lot that has held some of it are one family, with one current price.
 */
class DeliveryLots
{
    public function __construct(private TenantContext $context) {}

    /** The lot the delivery made, for any member of a corrected family; null for a lot never corrected. */
    public function root(int $itemId): ?int
    {
        $root = DB::table('delivery_fix_lots')->where('tenant_id', $this->context->requireId())
            ->where(fn ($query) => $query->where('root_item_id', $itemId)->orWhere('new_item_id', $itemId))->value('root_item_id');

        return $root === null ? null : (int) $root;
    }

    /** @return list<int> the first lot and every lot that has held some of it */
    public function family(int $rootId): array
    {
        return [$rootId, ...DB::table('delivery_fix_lots')->where('tenant_id', $this->context->requireId())->where('root_item_id', $rootId)
            ->whereNotNull('new_item_id')->pluck('new_item_id')->map(fn (mixed $id): int => (int) $id)->all()];
    }

    /** What one unit of this family costs to buy now, or null when its price was never corrected. */
    public function unitCost4(int $rootId): ?int
    {
        $cost = DB::table('delivery_fix_lots')->where('tenant_id', $this->context->requireId())->where('root_item_id', $rootId)->orderByDesc('id')->value('unit_cost4');

        return $cost === null ? null : (int) $cost;
    }

    /** Lots of deliveries that were replaced or removed say nothing about prices any more. */
    public function withdrawn(): Builder
    {
        $tenant = $this->context->requireId();

        return DB::table('delivery_fix_lots')->where('tenant_id', $tenant)->whereIn('fix_id', DB::table('delivery_fixes')->where('tenant_id', $tenant)->whereIn('kind', ['replaced', 'removed'])->select('id'))
            ->select('root_item_id');
    }

    /** What quantity and unit price cost together, to the fourth decimal. */
    public static function cost(int $unitCost4, int $milli): int
    {
        return Exact::rounded($unitCost4, $milli, 1000, Exact::COST_MAX);
    }
}
