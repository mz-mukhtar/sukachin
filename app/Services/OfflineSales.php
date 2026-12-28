<?php

namespace App\Services;

use App\Models\Product;
use App\Models\Sale;
use App\Models\Tenant;
use App\Models\User;
use App\Support\Exact;
use App\Support\FifoAllocation;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;

/**
 * Sales made with no internet. Such a sale has already happened, so it is recorded as the customer paid it
 * and anything unusual is flagged for the owner. The money is worked out here from the price list the server
 * gave that seller, never from prices the phone sends.
 */
class OfflineSales
{
    public function __construct(private RetailLedger $ledger, private InventoryQuery $stock, private FifoAllocation $fifo, private SaleStock $saleStock, private ActivityLog $activity) {}

    /**
     * What a phone needs to sell without internet: this seller's open box, prices, tax settings and stock. No costs.
     *
     * @return array<string, mixed>
     */
    public function priceList(User $actor, SellScreenQuery $screen): array
    {
        abort_unless($this->ledger->access->allows($actor, 'sales.create'), 403);
        $session = $this->ledger->table('cash_sessions')->where('user_id', $actor->id)->whereNull('closed_at')->first(['id']) ?? abort(409, 'retail.open_box_first');
        $tenant = Tenant::query()->findOrFail($this->ledger->context->requireId());
        [$rate, $mode] = CashCheckout::taxTerms($tenant);
        $catalog = $screen->catalog();
        $ids = array_column($catalog['products'], 'id');
        $legacy = array_flip($this->stock->legacyPending($ids));
        $lots = $this->stock->eligibleFor($ids);

        $items = $products = [];
        foreach ($catalog['products'] as $product) {
            if (isset($legacy[$product['id']])) {
                continue;
            }
            // Selling below what the shop paid needs the owner online. The phone is told only to ask, never the cost.
            $next = $lots->get($product['id'])?->first();
            $net = Exact::tax($product['selling_price_minor'], 1000, $rate, $mode)['net'];
            $items[$product['id']] = ['price' => $product['selling_price_minor'], 'name' => $product['name'], 'unit' => $product['unit']];
            $products[] = ['id' => $product['id'], 'name' => $product['name'], 'unit' => $product['unit'], 'selling_price_minor' => $product['selling_price_minor'], 'sku' => $product['sku'], 'barcode' => $product['barcode'],
                'category_id' => $product['category_id'], 'stock' => $product['stock'], 'low' => $product['low'], 'image' => $this->thumbnail($product['image']), 'ask_owner' => $next !== null && (int) $next->getAttribute('landed_unit_cost4') > $net * 100];
        }
        $hash = hash('sha256', json_encode([$rate, $mode, $tenant->tax_mode, $items], JSON_THROW_ON_ERROR));
        $list = $this->ledger->table('offline_price_lists')->where('user_id', $actor->id)->where('session_id', $session->id)->latest('id')->first(['id', 'hash']);
        $id = $list?->hash === $hash ? $list->id : DB::table('offline_price_lists')->insertGetId(['tenant_id' => $tenant->id, 'user_id' => $actor->id, 'session_id' => $session->id,
            'tax_rate_percent4' => $rate, 'tax_mode' => $mode, 'tax_label' => $tenant->tax_mode, 'items' => json_encode((object) $items, JSON_THROW_ON_ERROR), 'hash' => $hash, 'created_at' => now('UTC')]);

        return ['id' => (int) $id, 'owner' => $tenant->id.'-'.$actor->id, 'tenant' => $tenant->id, 'session' => (int) $session->id, 'seller' => $actor->name,
            'shop' => $tenant->only(['name', 'address', 'phone']), 'tax' => ['rate' => $rate, 'mode' => $mode],
            'products' => $products, 'categories' => $catalog['categories'], 'top' => $catalog['top'], 'soldBefore' => $catalog['soldBefore']];
    }

    /** The address of this shop's own small picture, for the phone to keep; pictures hosted elsewhere are left out. */
    private function thumbnail(?string $url): ?string
    {
        if ($url === null || ! str_contains($url, '/thumb?')) {
            return null;
        }

        return parse_url($url, PHP_URL_PATH).'?'.parse_url($url, PHP_URL_QUERY);
    }

    /**
     * Records one saved sale, once.
     *
     * @param  array<string, mixed>  $input
     * @return array{id: int, replay: bool}
     */
    public function receive(User $actor, array $input): array
    {
        $data = Validator::make($input, ['operation_key' => 'required|uuid', 'reference' => ['required', 'string', 'regex:/\AP-[A-Z0-9]{4,8}\z/'], 'price_list' => 'required|integer|min:1',
            'sold_at' => 'required|date', 'total' => 'required|string|max:22', 'tender' => 'required|string|max:22', 'method' => 'required|string|in:'.implode(',', PaymentService::METHODS), 'phone' => 'nullable|string|max:20',
            'lines' => 'required|array|list|min:1|max:100', 'lines.*.product_id' => 'required|integer|min:1|distinct', 'lines.*.quantity' => 'required|string|max:24'])->validate();
        $lines = array_map(fn (array $line): array => ['product_id' => (int) $line['product_id'], 'quantity' => (string) $line['quantity']], $data['lines']);
        $total = $this->ledger->money($data['total']);
        $tender = $this->ledger->money($data['tender']);
        $list = $this->ledger->table('offline_price_lists')->where('user_id', $actor->id)->find((int) $data['price_list']) ?? abort(404);

        // An online checkout with this key may already have posted before its reply was lost.
        $posted = $this->ledger->table('tenant_operations')->where('operation_key', strtolower($data['operation_key']))->where('actor_id', $actor->id)->where('kind', 'sale.post')->whereNotNull('result_id')->value('result_id');
        if ($posted !== null) {
            return ['id' => (int) $posted, 'replay' => true];
        }
        $meaning = ['offline', $data['reference'], (int) $list->id, $data['sold_at'], $total, $tender, $data['method'], $data['phone'] ?? null, $lines];
        $authorize = function (User $user) use ($actor): void {
            // Still allowed after a plan ends: the customer has already paid.
            abort_unless($user->id === $actor->id && $this->ledger->access->allows($user, 'cash.session.open_close', $this->ledger->scope($user), true), 403);
        };

        return $this->ledger->run($actor, 'sale.post', $data['operation_key'], $meaning, $authorize, fn (User $user, Tenant $tenant, int $operation): int => $this->post($user, $tenant, $operation, $list, $lines, $total, $tender, $data));
    }

    /**
     * @param  list<array{product_id: int, quantity: string}>  $input
     * @param  array<string, mixed>  $data
     */
    private function post(User $user, Tenant $tenant, int $operation, object $list, array $input, int $paid, int $tender, array $data): int
    {
        $items = json_decode($list->items, true, flags: JSON_THROW_ON_ERROR);
        $rate = (int) $list->tax_rate_percent4;
        $mode = $list->tax_mode;
        $ids = array_column($input, 'product_id');
        $products = Product::query()->whereIn('id', $ids)->orderBy('id')->lockForUpdate()->get()->keyBy('id');
        usort($input, fn (array $a, array $b): int => $a['product_id'] <=> $b['product_id']);
        $flags = [];
        $lines = [];
        foreach ($input as $row) {
            $listed = $items[$row['product_id']] ?? abort(422, 'pay.not_on_list');
            $product = $products->get($row['product_id']) ?? abort(422, 'pay.not_on_list');
            $quantity = Exact::quantity($row['quantity'], $listed['unit']);
            $lines[] = ['product' => $product, 'name' => $listed['name'], 'unit' => $listed['unit'], 'quantity' => $quantity, 'price' => (int) $listed['price']] + Exact::tax((int) $listed['price'], $quantity, $rate, $mode);
            if ($product->archived_at) {
                $flags['archived'] = true;
            }
            if ((int) $product->selling_price_minor !== (int) $listed['price']) {
                $flags['price_changed'] = true;
            }
        }
        $expected = array_sum(array_column($lines, 'total'));
        if ($paid !== $expected) {
            // What the customer paid stands. It is shared over the lines and flagged.
            $flags['total_differs'] = true;
            foreach (Exact::allocate($paid, array_column($lines, 'total')) as $index => $share) {
                $tax = $mode === 'off' ? 0 : Exact::rounded($share, $rate, 1_000_000 + $rate, Exact::MONEY_MAX);
                $lines[$index] = ['total' => $share, 'tax' => $tax, 'net' => $share - $tax] + $lines[$index];
            }
        }

        $lots = $this->stock->eligibleFor($ids, true);
        $this->stock->reconcileAll($lots->flatten());
        foreach ($lines as $index => $line) {
            $lines[$index] += $this->cost($line, $lots->get($line['product']->id) ?? collect());
            if ($lines[$index]['short'] > 0) {
                $flags['short_stock'] = true;
            }
            if ($lines[$index]['cost'] > $line['net'] * 100) {
                $flags['below_cost'] = true;
            }
        }

        $session = $this->ledger->table('cash_sessions')->lockForUpdate()->find($list->session_id) ?? abort(404);
        $sold = CarbonImmutable::parse($data['sold_at'])->utc();
        $opened = CarbonImmutable::parse($session->opened_at, 'UTC');
        if ($sold->greaterThan(now()->addMinutes(5)) || $sold->lessThan($opened->subMinutes(5))) {
            $flags['clock'] = true;
        }
        // Nothing was sold before its box opened or after now, whatever the phone's clock says.
        $sold = $sold->max($opened)->min(CarbonImmutable::now('UTC'));
        $closed = $session->closed_at !== null;
        if ($closed) {
            $flags['box_closed'] = true;
        }
        ksort($flags);

        $method = $data['method'];
        $sum = fn (string $key): int => array_sum(array_column($lines, $key));
        $common = ['tenant_id' => $tenant->id, 'policy_version' => Exact::POLICY];
        $number = 1 + (int) $this->ledger->table('sales')->lockForUpdate()->max('receipt_no');
        $sale = DB::table('sales')->insertGetId($common + ['receipt_no' => $number, 'payment_method' => $method === 'cash' ? 'cash' : 'mobile_money', 'customer_type' => 'walk_in', 'user_id' => $user->id,
            'session_id' => $session->id, 'currency' => 'ETB', 'sold_at' => $sold->toDateTimeString(), 'reference_no' => 'S-'.Str::ulid(), 'tax_mode' => $list->tax_label, 'tax_rate_percent4' => $rate, 'tax_inclusive' => $mode === 'included',
            'subtotal_minor' => $sum('net'), 'tax_amount_minor' => $sum('tax'), 'discount_amount_minor' => 0, 'total_minor' => $paid, 'total_cogs_minor' => $sum('cogs_minor'), 'gross_profit_minor' => $sum('net') - $sum('cogs_minor')]);
        foreach ($lines as $line) {
            $id = DB::table('sale_lines')->insertGetId($common + ['sale_id' => $sale, 'product_id' => $line['product']->id, 'description' => $line['name'], 'sku_snapshot' => $line['product']->sku,
                'unit_snapshot' => $line['unit'], 'qty_milli' => $line['quantity'], 'normal_price_minor' => $line['price'], 'unit_price_minor' => $line['price'], 'adjustment_reason' => '',
                'tax_rate_percent4' => $rate, 'tax_treatment' => $mode, 'line_tax_minor' => $line['tax'], 'net_minor' => $line['net'], 'line_total_minor' => $line['total'],
                'discount_minor' => 0, 'line_cogs_minor' => $line['cogs_minor'], 'line_profit_minor' => $line['net'] - $line['cogs_minor'], 'allocated_cost4' => $line['cost'], 'rounding_bridge_cost4' => $line['bridge_cost4']]);
            $this->saleStock->take($user, $operation, $id, $line['product']->id, $line['unit'], $line['allocations']);
            if ($line['short'] > 0) {
                // Stock never goes below zero. What was not on record is kept apart, costed at the last price paid.
                DB::table('stock_shortages')->insert(['tenant_id' => $tenant->id, 'product_id' => $line['product']->id, 'sale_id' => $sale, 'sale_line_id' => $id,
                    'quantity_milli' => $line['short'], 'estimated_cost4' => $line['short_cost4'], 'status' => 'open', 'created_at' => now('UTC')]);
            }
        }

        $held = $entry = null;
        $tender = $method === 'cash' ? max($tender, $paid) : $paid;
        if ($method === 'cash') {
            if ($closed) {
                // A counted day is never changed. The money waits for the owner to put it in an open box.
                $held = $paid;
            } else {
                $entry = $this->ledger->entry($user, $session->id, $operation, 'sale', $paid);
                DB::table('cash_payments')->insert(['tenant_id' => $tenant->id, 'sale_id' => $sale, 'cash_entry_id' => $entry, 'tender_minor' => $tender, 'change_minor' => $tender - $paid, 'retained_minor' => $paid]);
            }
        }
        DB::table('sale_payments')->insert(['tenant_id' => $tenant->id, 'sale_id' => $sale, 'method' => $method, 'amount_minor' => $paid,
            'phone' => $method === 'cash' ? null : ($data['phone'] ?? null), 'status' => $method === 'cash' ? null : 'unchecked']);
        $reference = $data['reference'];
        while ($this->ledger->table('offline_sales')->where('reference', $reference)->exists()) {
            $reference .= 'X';
        }
        DB::table('offline_sales')->insert(['tenant_id' => $tenant->id, 'sale_id' => $sale, 'price_list_id' => $list->id, 'user_id' => $user->id, 'reference' => $reference,
            'sold_at' => $sold->toDateTimeString(), 'received_at' => now('UTC'), 'expected_total_minor' => $expected, 'flags' => json_encode(array_keys($flags)), 'after_close' => $closed, 'cash_held_minor' => $held, 'tender_minor' => $tender]);
        $this->activity->record($user, (int) $tenant->id, 'sale.sent_later', ['reference' => $reference, 'sold_at' => $sold->toIso8601String(), 'sent_at' => now('UTC')->toIso8601String(), 'total_minor' => $paid, 'flags' => array_keys($flags)], 'sale', $sale);

        return $sale;
    }

    /**
     * What this line takes from stock, oldest first, and what is costed by estimate because there was none.
     *
     * @param  array<string, mixed>  $line
     * @return array{allocations: list<array<string, int>>, short: int, short_cost4: int, cost: int, cogs_minor: int, bridge_cost4: int}
     */
    private function cost(array $line, Collection $lots): array
    {
        $available = (int) $lots->sum('qty_remaining_milli');
        $take = min($available, $line['quantity']);
        $allocations = $take > 0 ? $this->fifo->plan($lots->values()->toArray(), $take) : [];
        $weights = array_map(fn (array $allocation): int => $allocation['purchase_cost4'] + $allocation['labor_cost4'] + $allocation['transport_cost4'], $allocations);
        $short = $line['quantity'] - $take;
        $shortCost = $short > 0 ? Exact::rounded($this->stock->latestUnitCost4($line['product']->id) ?? 0, $short, 1000, Exact::COST_MAX) : 0;
        $weights[] = $shortCost;
        $cost = array_sum($weights);
        $posting = Exact::postedCost($cost);
        $shares = Exact::allocate($posting['cogs_minor'], $weights);
        foreach ($allocations as $index => $allocation) {
            $allocations[$index]['posted_cogs_minor'] = $shares[$index];
        }

        return ['allocations' => $allocations, 'short' => $short, 'short_cost4' => $shortCost, 'cost' => $cost] + $posting;
    }

    /** The owner takes cash that arrived after its box was counted into a box that is open now. */
    public function acceptCash(User $actor, int $record, string $key, ?int $session = null): array
    {
        return $this->ledger->run($actor, 'offline.accept', $key, [$record, $session], fn (User $user) => abort_unless($user->role === 'owner' && $this->ledger->access->allows($user, 'cash.move'), 403), function (User $user, Tenant $tenant, int $operation) use ($record, $session): int {
            $late = $this->ledger->table('offline_sales')->lockForUpdate()->find($record) ?? abort(404);
            abort_unless($late->cash_held_minor !== null, 409, 'retail.state');
            $entry = $this->ledger->entry($user, $this->ledger->openBox($user, $session, true), $operation, 'sale', (int) $late->cash_held_minor);
            DB::table('cash_payments')->insert(['tenant_id' => $tenant->id, 'sale_id' => $late->sale_id, 'cash_entry_id' => $entry, 'tender_minor' => $late->tender_minor,
                'change_minor' => $late->tender_minor - $late->cash_held_minor, 'retained_minor' => $late->cash_held_minor]);
            $this->ledger->table('offline_sales')->where('id', $late->id)->update(['cash_held_minor' => null, 'cash_entry_id' => $entry]);

            return (int) $late->id;
        });
    }

    public function markSeen(User $actor, int $record, string $key): array
    {
        return $this->ledger->run($actor, 'offline.review', $key, [$record], fn (User $user) => abort_unless($user->role === 'owner', 403), function (User $user) use ($record): int {
            $late = $this->ledger->table('offline_sales')->lockForUpdate()->find($record) ?? abort(404);
            $this->ledger->table('offline_sales')->where('id', $late->id)->update(['reviewed_by' => $user->id, 'reviewed_at' => now('UTC')]);

            return (int) $late->id;
        });
    }

    /** The temporary number and both times of a sale that was sent later, or null. */
    public function times(int $saleId): ?array
    {
        $late = $this->ledger->table('offline_sales')->where('sale_id', $saleId)->first(['reference', 'sold_at', 'received_at']);

        return $late ? ['reference' => $late->reference, 'sold' => Sale::localTime($late->sold_at), 'sent' => Sale::localTime($late->received_at)] : null;
    }
}
