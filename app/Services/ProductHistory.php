<?php

namespace App\Services;

use App\Models\Product;
use App\Models\Sale;
use App\Models\User;
use App\Support\Exact;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\JoinClause;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/** "What happened" on a product's page: who did what, and when. It never carries what the shop paid. */
class ProductHistory
{
    private const LIMIT = 20;

    private const CHANGES = ['product.created' => 'created', 'product.price_changed' => 'price', 'product.published' => 'published',
        'product.unpublished' => 'unpublished', 'product.archived' => 'stopped', 'product.restored' => 'selling'];

    public function __construct(private RetailLedger $ledger) {}

    /** @return list<array{what: string, by: string, you: bool, time: string, quantity: ?string, price_minor: ?int, old_price_minor: ?int, reason: ?string}> */
    public function recent(User $actor, Product $product): array
    {
        $rows = collect();
        if ($this->ledger->access->allows($actor, 'inventory.view')) {
            $rows = $rows->concat($this->stockRows($product))->concat($this->corrections($product));
        }
        $rows = $rows->concat($this->sales($actor, $product))->concat($this->changes($product))
            ->sortByDesc(fn (array $row): string => CarbonImmutable::parse($row['at'], 'UTC')->format('U.u'))->take(self::LIMIT)->values();
        $names = $this->ledger->table('users')->whereIn('id', $rows->pluck('actor')->unique())->pluck('name', 'id');

        return $rows->map(fn (array $row): array => ['what' => $row['what'], 'by' => (string) ($names[$row['actor']] ?? ''), 'you' => (int) $row['actor'] === $actor->id,
            'time' => Sale::localTime($row['at']), 'quantity' => isset($row['milli']) ? ($row['milli'] > 0 ? '+' : '-').Exact::quantityText(abs($row['milli']), $product->unit) : null,
            'price_minor' => $row['price'] ?? null, 'old_price_minor' => $row['old_price'] ?? null, 'reason' => $row['reason'] ?? null])->all();
    }

    /** A person who may only see their own sales sees only those here too. */
    private function sales(User $actor, Product $product): Collection
    {
        $all = $this->ledger->access->allows($actor, 'sales.view', $this->ledger->scope($actor, 0));
        if (! $all && ! $this->ledger->access->allows($actor, 'sales.view', $this->ledger->scope($actor))) {
            return collect();
        }
        $tenant = $this->ledger->context->requireId();

        return DB::table('sales')->join('sale_lines', fn (JoinClause $join) => $join->on('sale_lines.sale_id', '=', 'sales.id')->where('sale_lines.tenant_id', $tenant))
            ->where('sales.tenant_id', $tenant)->where('sale_lines.product_id', $product->id)->whereNotNull('sales.policy_version')
            ->when(! $all, fn ($query) => $query->where('sales.user_id', $actor->id))
            ->orderByDesc('sales.sold_at')->orderByDesc('sales.id')->limit(self::LIMIT)->get(['sales.user_id', 'sales.sold_at', 'sale_lines.qty_milli'])
            ->map(fn (object $sale): array => ['what' => 'sold', 'actor' => (int) $sale->user_id, 'at' => $sale->sold_at, 'milli' => -(int) $sale->qty_milli]);
    }

    /** Stock that came in: deliveries and goods customers gave back. */
    private function stockRows(Product $product): Collection
    {
        $what = ['supplier_receipt' => 'added', 'opening_stock' => 'added', 'customer_return' => 'returned', 'delivery_fix' => 'fixed'];

        return $this->ledger->table('stock_movements')->where('product_id', $product->id)->whereIn('reason', array_keys($what))
            ->whereNotIn('operation_id', $this->ledger->table('stock_corrections')->select('operation_id'))
            ->groupBy('operation_id', 'reason', 'actor_id')
            // A price correction moves stock from one lot to another and changes no quantity.
            ->havingRaw('SUM(quantity_delta_milli) != 0')->orderByRaw('MAX(id) DESC')->limit(self::LIMIT)
            ->selectRaw('reason, actor_id, MAX(posted_at) AS at, SUM(quantity_delta_milli) AS milli')->get()
            ->map(fn (object $row): array => ['what' => $what[$row->reason], 'actor' => (int) $row->actor_id, 'at' => $row->at, 'milli' => (int) $row->milli]);
    }

    private function corrections(Product $product): Collection
    {
        return $this->ledger->table('stock_corrections')->where('product_id', $product->id)->orderByDesc('id')->limit(self::LIMIT)
            ->get(['actor_id', 'reason', 'before_milli', 'after_milli', 'created_at'])
            ->map(fn (object $row): array => ['what' => 'corrected', 'actor' => (int) $row->actor_id, 'at' => $row->created_at, 'reason' => $row->reason,
                'milli' => (int) $row->after_milli - (int) $row->before_milli]);
    }

    private function changes(Product $product): Collection
    {
        return $this->ledger->table('shop_activity')->where('subject_type', 'product')->where('subject_id', $product->id)->whereIn('event', array_keys(self::CHANGES))
            ->orderByDesc('id')->limit(self::LIMIT)->get(['actor_id', 'event', 'details', 'created_at'])
            ->map(function (object $row): array {
                $details = json_decode($row->details, true);

                return ['what' => self::CHANGES[$row->event], 'actor' => (int) $row->actor_id, 'at' => $row->created_at,
                    'price' => $details['new_price_minor'] ?? null, 'old_price' => $details['old_price_minor'] ?? null];
            });
    }
}
