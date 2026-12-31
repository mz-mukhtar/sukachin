<?php

namespace App\Http\Controllers\Shop;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\Sale;
use App\Models\Tenant;
use App\Models\User;
use App\Services\CashCheckout;
use App\Services\CustomerReturns;
use App\Services\InventoryQuery;
use App\Services\Keeps;
use App\Services\OfflineSales;
use App\Services\OwnerReports;
use App\Services\PaymentService;
use App\Services\RetailLedger;
use App\Services\SellScreenQuery;
use App\Support\Exact;
use App\Support\PlanEligibility;
use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class SalesController extends Controller
{
    public function index(Request $request, RetailLedger $ledger, PlanEligibility $plans, SellScreenQuery $screen): Response
    {
        $actor = $request->user();
        ['can' => $can, 'history' => $history, 'own' => $own] = $this->counter($actor, $ledger);
        $canSell = $can('sales.create') && $history;

        return Inertia::render('Shop/Sales/Index', [
            'session' => $own?->id, 'scopeKey' => $actor->tenant_id.'-'.$actor->id, 'expired' => $plans->expired($actor->tenant), 'canSell' => $canSell,
            'canInventory' => $plans->feature($actor->tenant, 'inventory_batches'), 'canOverride' => $can('sales.override'),
            'canCustomers' => $can('customers.view'), 'canHistory' => $can('sales.history'), 'canManage' => $can('cash.tills.manage'),
            'start' => $own ? null : $ledger->startOfDay($actor), 'boxes' => $can('cash.tills.manage') ? $ledger->table('cash_tills')->count() : null,
            'catalog' => $own && $canSell ? $screen->catalog() : null,
            // Arrived from the kept list: the cart starts with what was held for this buyer.
            'keep' => $own && $canSell && ($wanted = $request->integer('keep')) ? $this->keep($actor, $wanted) : null,
        ]);
    }

    /** @return ?array<string, mixed> */
    private function keep(User $actor, int $id): ?array
    {
        $keep = app(Keeps::class)->toSell((int) $actor->tenant_id, $id);
        $product = $keep ? Product::query()->whereNull('archived_at')->whereKey($keep->product_id)->first() : null;

        return $product ? ['id' => (int) $keep->id, 'code' => Keeps::code((int) $keep->number), 'name' => $keep->name, 'product_id' => $product->id, 'product' => $product->name, 'unit' => $product->unit,
            'selling_price_minor' => (int) $product->selling_price_minor, 'quantity' => Exact::quantityText((int) $keep->quantity_milli, $product->unit)] : null;
    }

    /** Cash drawers, their movements and closing, and the list of past sales. */
    public function cash(Request $request, RetailLedger $ledger, PlanEligibility $plans): Response
    {
        $actor = $request->user();
        ['can' => $can, 'history' => $history, 'cash' => $cash, 'own' => $own, 'sessions' => $sessions] = $this->counter($actor, $ledger);
        $drawers = $cash ? $sessions->select(['id', 'till_id', 'user_id', 'closed_at', 'expected_minor', 'counted_minor', 'variance_minor', 'reviewed_at'])
            ->selectSub($ledger->table('cash_tills')->select('name')->whereColumn('id', 'cash_sessions.till_id'), 'till_name')
            ->latest('id')->simplePaginate(15, ['*'], 'sessions')->through(fn ($s) => [...(array) $s, 'balance' => Exact::format($s->closed_at ? $s->expected_minor : $ledger->expected($s->id), 2), 'sum' => $this->sums($ledger, (int) $s->id)]) : null;

        return Inertia::render('Shop/Sales/CashBox', [
            'session' => $own?->id, 'scopeKey' => $actor->tenant_id.'-'.$actor->id, 'expired' => $plans->expired($actor->tenant),
            'canClose' => $can('cash.session.open_close', true), 'canManage' => $can('cash.tills.manage'),
            'canMove' => $can('cash.move'), 'canMoneyOut' => $can('expenses.record') || $can('money.owner_take'), 'canReview' => $can('cash.review', true), 'drawers' => $drawers,
            'sales' => $can('sales.history') ? Sale::query()->when($actor->role === 'cashier', fn ($q) => $q->where('user_id', $actor->id))->whereNotNull('policy_version')->latest('id')->simplePaginate(20, ['id', 'reference_no', 'receipt_no', 'sold_at', 'total_minor'])->withQueryString()->through(fn (Sale $sale): array => ['id' => $sale->id,
                'number' => Sale::shortNumber($sale->receipt_no, $sale->getRawOriginal('sold_at')) ?? $sale->reference_no, 'total_minor' => $sale->getAttribute('total_minor')]) : null,
        ]);
    }

    /**
     * The closing sum of one box, and apart from it what was paid into telebirr or the bank while it was open.
     *
     * @return array<string, int>
     */
    private function sums(RetailLedger $ledger, int $session): array
    {
        $kinds = $ledger->table('cash_entries')->where('session_id', $session)->groupBy('kind')->selectRaw('kind, SUM(amount_minor) AS total')->pluck('total', 'kind');
        $of = fn (string ...$names): int => array_sum(array_map(fn (string $name): int => (int) ($kinds[$name] ?? 0), $names));
        $sales = $ledger->table('sales')->where('session_id', $session)->whereNotIn('id', $ledger->table('offline_sales')->where('after_close', true)->select('sale_id'))->select('id');
        $sent = fn (string $method): int => (int) $ledger->table('sale_payments')->where('method', $method)->whereIn('sale_id', clone $sales)
            ->where(fn ($query) => $query->whereNull('outcome')->orWhereNotIn('outcome', ['lost', 'returned']))->sum('amount_minor')
            - (int) $ledger->table('customer_returns')->where('paid_by', $method)->where('money_returned', true)->where('status', 'posted')->whereIn('sale_id', clone $sales)->sum('refund_minor');

        return ['opening' => $of('opening'), 'sales' => $of('sale'), 'added' => $of('cash.in'), 'refunds' => -$of('refund'), 'expenses' => -$of('expense', 'expense.reversal'),
            'owner' => -$of('owner', 'owner.reversal'), 'paid_out' => -$of('cash.out'), 'expected' => (int) $kinds->sum(), 'telebirr' => $sent('telebirr'), 'bank' => $sent('bank')];
    }

    /** @return array{can: Closure, history: bool, cash: bool, own: ?object, sessions: Builder} */
    private function counter(User $actor, RetailLedger $ledger): array
    {
        $scope = $ledger->scope($actor);
        $can = fn (string $cap, bool $reconcile = false): bool => $ledger->access->allows($actor, $cap, $scope, $reconcile);
        $history = $can('sales.view');
        $cash = $can('cash.entries.view', true);
        abort_unless($history || $cash || $can('cash.session.open_close', true), 403);
        // Everyone else's boxes are for those who review them or whose records are not limited to their own.
        $everyBox = $ledger->access->allows($actor, 'cash.entries.view', $ledger->scope($actor, 0), true) || $ledger->access->allows($actor, 'cash.review', null, true);
        $sessions = $ledger->table('cash_sessions')->when(! $everyBox, fn ($q) => $q->where('user_id', $actor->id));
        $own = (clone $sessions)->whereNull('closed_at')->where('user_id', $actor->id)->first();

        return compact('can', 'history', 'cash', 'own', 'sessions');
    }

    public function lookup(Request $request, RetailLedger $ledger): JsonResponse
    {
        abort_unless($ledger->access->allows($request->user(), 'sales.create'), 403);
        $data = $request->validate(['q' => 'nullable|string|max:120', 'page' => 'nullable|integer|between:1,10000']);
        $pattern = '%'.strtr($data['q'] ?? '', ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
        $items = Product::query()->whereNull('archived_at')->whereNotNull('selling_price_minor')->whereIn('unit', ['pcs', 'kg'])->when($request->boolean('exact'), fn ($q) => $q->where(fn ($match) => $match->where('barcode', $data['q'] ?? '')->orWhere('sku', $data['q'] ?? '')))->where(fn ($q) => $q->whereRaw("name like ? escape '!' OR sku like ? escape '!' OR barcode like ? escape '!'", [$pattern, $pattern, $pattern]))->orderBy('name')->orderBy('id')->simplePaginate(20, ['id', 'name', 'sku', 'barcode', 'unit', 'selling_price_minor']);

        return response()->json(['items' => $items->items(), 'more' => $items->hasMorePages()]);
    }

    /**
     * Which item a scanned code is, or why it adds nothing. A shelf label holds the public product address;
     * an item code or barcode is accepted too. Only this shop's products are ever looked up.
     */
    public function scan(Request $request, RetailLedger $ledger, InventoryQuery $stock): JsonResponse
    {
        abort_unless($ledger->access->allows($request->user(), 'sales.create'), 403);
        $code = trim($request->validate(['code' => 'required|string|max:300'])['code']);
        if (preg_match('~\Ahttps?://[^/?#]+(?:/[^?#]*)?/shops/(\d{1,18})/products/(\d{1,18})/?\z~i', $code, $label)) {
            abort_unless((int) $label[1] === $request->user()->tenant_id, 422, 'sell.scan_other_shop');
            $product = Product::query()->find((int) $label[2]);
        } else {
            $term = mb_strtoupper($code);
            $product = Product::query()->where(fn ($query) => $query->whereRaw('UPPER(TRIM(sku)) = ?', [$term])->orWhereRaw('UPPER(TRIM(barcode)) = ?', [$term]))->first();
        }
        abort_unless($product, 422, 'sell.scan_unknown');
        abort_unless(! $product->archived_at && $product->selling_price_minor !== null && in_array($product->unit, ['pcs', 'kg'], true), 422, 'sell.scan_not_for_sale');
        $balance = $stock->balance($product);
        abort_if($balance['legacy_pending'], 422, 'sell.scan_not_for_sale');
        abort_unless($balance['saleable_milli'] > 0, 422, 'sell.scan_out_of_stock');

        return response()->json(['item' => ['id' => $product->id, 'name' => $product->name, 'unit' => $product->unit, 'selling_price_minor' => (int) $product->selling_price_minor]]);
    }

    public function quote(Request $request, CashCheckout $checkout): JsonResponse
    {
        return response()->json($checkout->quote($request->user(), $request->all()));
    }

    public function post(Request $request, CashCheckout $checkout): JsonResponse
    {
        $result = $checkout->post($request->user(), $request->all());
        $sale = Sale::query()->findOrFail($result['id']);
        $change = DB::table('cash_payments')->where('tenant_id', $sale->tenant_id)->where('sale_id', $sale->id)->value('change_minor');
        $method = app(PaymentService::class)->methodOf($sale->id);

        return response()->json($result + ['receipt' => route('shop.sales.receipt', $sale->id),
            'number' => Sale::shortNumber($sale->receipt_no, $sale->getRawOriginal('sold_at')) ?? $sale->reference_no,
            'total' => Exact::format((int) $sale->getAttribute('total_minor'), 2), 'change' => Exact::format((int) $change, 2), 'method' => $method]);
    }

    public function drawer(Request $request, string $action, RetailLedger $ledger): JsonResponse
    {
        $ledger->restoreSubmission($request);
        $fields = match ($action) {
            'till.create' => ['name' => 'required|string|max:80'],
            'cash.open' => ['till' => 'nullable|integer|min:1', 'name' => 'nullable|string|max:80', 'amount' => 'required|string|max:22'],
            'cash.close' => ['session' => 'required|integer|min:1', 'amount' => 'required|string|max:22'],
            'cash.review' => ['session' => 'required|integer|min:1'],
            default => ['session' => 'required|integer|min:1', 'amount' => 'required|string|max:22', 'reason' => 'required|string|max:180'],
        };

        $data = $request->validate(['operation_key' => 'required|uuid', ...$fields]);
        if ($request->boolean('prepare') && in_array($action, ['cash.in', 'cash.out'], true)) {
            $session = $ledger->table('cash_sessions')->find($data['session']) ?? abort(404);
            abort_unless($ledger->access->allows($request->user(), 'cash.move', $ledger->scope($request->user(), $session->user_id)), 403);

            return response()->json(['ticket' => $ledger->ticket($request, $data)]);
        }

        return response()->json($ledger->drawer($request->user(), $action, $data));
    }

    public function entries(Request $request, int $id, RetailLedger $ledger, OwnerReports $reports): Response
    {
        $actor = $request->user();
        $session = $ledger->table('cash_sessions')->find($id) ?? abort(404);
        abort_unless($ledger->access->allows($actor, 'cash.entries.view', $ledger->scope($actor, $session->user_id), true) || $ledger->access->allows($actor, 'cash.review', null, true), 403);
        $period = $reports->detail($request, 'close', $id);
        $entries = $ledger->table('cash_entries')->when($period, fn ($q) => $q->where('operation_id', '<=', $period['last']))->where('session_id', $id)
            ->select(['id', 'kind', 'posted_at', 'reason', 'amount_minor'])
            ->selectSub($ledger->table('users')->whereColumn('users.id', 'cash_entries.actor_id')->select('name'), 'actor')
            ->orderByDesc('id')->simplePaginate(30)->withQueryString();

        return Inertia::render('Shop/Sales/Drawer', [
            'reportUrl' => $period ? route('shop.reports.index', $reports->parameters($period)) : null,
            'till' => $ledger->table('cash_tills')->where('id', $session->till_id)->value('name'),
            'expected' => $session->expected_minor ?? $ledger->expected($id), 'counted' => $session->counted_minor,
            'variance' => $session->variance_minor, 'entries' => $entries,
        ]);
    }

    /** Past sales, newest first, found by the day in Addis Ababa or the exact total. A seller sees only their own. */
    public function history(Request $request, RetailLedger $ledger): Response
    {
        $actor = $request->user();
        abort_unless($ledger->access->allows($actor, 'sales.history', $ledger->scope($actor)), 403);
        // The screen shows amounts with commas, so people type them back that way.
        if (is_string($amount = $request->query('amount'))) {
            $request->merge(['amount' => str_replace(',', '', $amount) ?: null]);
        }
        $rules = Validator::make($request->all(), ['number' => 'nullable|string|max:40', 'method' => 'nullable|string|in:'.implode(',', PaymentService::METHODS), 'date' => 'nullable|date_format:Y-m-d', 'amount' => ['nullable', 'string', 'regex:/\A\d{1,12}(\.\d{1,2})?\z/']]);
        if ($rules->fails()) {
            // Said outright, so a wrong search typed into the address bar cannot bounce between pages.
            throw (new ValidationException($rules))->redirectTo(route('shop.sales.history'));
        }
        $filters = $rules->validated();
        $day = ($filters['date'] ?? null) ? CarbonImmutable::createFromFormat('!Y-m-d', $filters['date'], OwnerReports::ZONE) : null;

        $sales = Sale::query()->whereNotNull('policy_version')
            ->when($actor->role === 'cashier', fn ($query) => $query->where('user_id', $actor->id))
            ->when($day, fn ($query) => $query->where('sold_at', '>=', $day->utc()->toDateTimeString())->where('sold_at', '<', $day->addDay()->utc()->toDateTimeString()))
            ->when($filters['amount'] ?? null, fn ($query, string $amount) => $query->where('total_minor', $ledger->money($amount)))
            ->when($filters['number'] ?? null, fn ($query, string $number) => $query->matchingReceipt($number))
            // Sales from before there was a choice have no payment row and are cash.
            ->when($filters['method'] ?? null, fn ($query, string $method) => $method === 'cash'
                ? $query->whereNotIn('id', $ledger->table('sale_payments')->where('method', '!=', 'cash')->select('sale_id'))
                : $query->whereIn('id', $ledger->table('sale_payments')->where('method', $method)->select('sale_id')))
            ->latest('id')->simplePaginate(20, ['id', 'reference_no', 'receipt_no', 'sold_at', 'total_minor'])->withQueryString();
        $lines = $ledger->table('sale_lines')->whereIn('sale_id', $sales->getCollection()->modelKeys())->orderBy('id')->get(['sale_id', 'description'])->groupBy('sale_id');
        $refunds = $this->refunded($ledger, $sales->getCollection()->modelKeys());
        $payments = $ledger->table('sale_payments')->whereIn('sale_id', $sales->getCollection()->modelKeys())->get(['sale_id', 'method', 'outcome'])->keyBy('sale_id');

        return Inertia::render('Shop/Sales/History', [
            'filters' => ['date' => $filters['date'] ?? '', 'amount' => $filters['amount'] ?? '', 'method' => $filters['method'] ?? '', 'number' => $filters['number'] ?? ''],
            'sales' => $sales->through(function (Sale $sale) use ($lines, $refunds, $payments): array {
                $names = $lines->get($sale->id)?->pluck('description') ?? collect();
                [$date, $time] = explode(' ', Sale::localTime($sale->getRawOriginal('sold_at')));

                return ['id' => $sale->id, 'number' => Sale::shortNumber($sale->receipt_no, $sale->getRawOriginal('sold_at')) ?? $sale->reference_no,
                    'day' => $date, 'time' => $time, 'items' => $names->take(3)->implode(', '), 'more' => max(0, $names->count() - 3), 'total_minor' => (int) $sale->getAttribute('total_minor'), 'refunded_minor' => $refunds[$sale->id] ?? 0,
                    'method' => $payments->get($sale->id)?->method ?? 'cash', 'outcome' => $payments->get($sale->id)?->outcome];
            }),
        ]);
    }

    /** @return array{method: string, status: ?string, outcome: ?string, tender_minor: int, change_minor: int} */
    private function paymentOf(RetailLedger $ledger, Sale $sale): array
    {
        $payment = $ledger->table('sale_payments')->where('sale_id', $sale->id)->first(['method', 'status', 'outcome']);
        $cash = $ledger->table('cash_payments')->where('sale_id', $sale->id)->first(['tender_minor', 'change_minor']);
        // An old sale has no payment row and must still have its cash record.
        abort_unless($payment || $cash, 404);

        return ['method' => $payment->method ?? 'cash', 'status' => $payment?->status, 'outcome' => $payment?->outcome,
            'tender_minor' => (int) ($cash->tender_minor ?? $sale->getAttribute('total_minor')), 'change_minor' => (int) ($cash->change_minor ?? 0)];
    }

    /**
     * Money actually given back per sale: posted returns only.
     *
     * @param  list<int>  $sales
     * @return array<int, int>
     */
    private function refunded(RetailLedger $ledger, array $sales): array
    {
        return $ledger->table('customer_returns')->whereIn('sale_id', $sales)->where('status', 'posted')
            ->where(fn ($query) => $query->whereNull('money_returned')->orWhere('money_returned', true))->groupBy('sale_id')
            ->selectRaw('sale_id, SUM(refund_minor) AS refunded')->pluck('refunded', 'sale_id')->map(fn (mixed $minor): int => (int) $minor)->all();
    }

    public function receipt(Request $request, int $id, RetailLedger $ledger, OwnerReports $reports): Response
    {
        $sale = Sale::query()->whereNotNull('policy_version')->findOrFail($id);
        abort_unless($ledger->access->allows($request->user(), 'sales.view', $sale), 403);

        $period = $reports->detail($request, 'sale', $id);

        $returns = app(CustomerReturns::class);
        $shop = Tenant::query()->findOrFail($sale->tenant_id);
        $soldAt = $sale->getRawOriginal('sold_at');

        return Inertia::render('Shop/Sales/Receipt', [
            'reportUrl' => $period ? route('shop.reports.index', $reports->parameters($period)) : null,
            'canReturn' => $returns->eligible($request->user(), $returns->settings()['mode']),
            'canHistory' => $ledger->access->allows($request->user(), 'sales.history', $ledger->scope($request->user())),
            'shop' => $shop->only(['name', 'address', 'phone']),
            'sale' => ['id' => $sale->id, 'reference_no' => $sale->reference_no, 'number' => Sale::shortNumber($sale->receipt_no, $soldAt) ?? $sale->reference_no,
                'time' => Sale::localTime($soldAt), 'seller' => $ledger->table('users')->where('id', $sale->user_id)->value('name'),
                'total_minor' => (int) $sale->getAttribute('total_minor'), 'subtotal_minor' => (int) $sale->getAttribute('subtotal_minor'),
                'refunded_minor' => $this->refunded($ledger, [$sale->id])[$sale->id] ?? 0, 'tax_amount_minor' => (int) $sale->getAttribute('tax_amount_minor'),
                'tax_rate' => (int) $sale->getAttribute('tax_rate_percent4') / 10000, 'tax_inclusive' => (bool) $sale->tax_inclusive],
            'lines' => $ledger->table('sale_lines')->where('sale_id', $id)->orderBy('id')->get(['description', 'unit_snapshot', 'qty_milli', 'unit_price_minor', 'net_minor', 'line_total_minor']),
            'payment' => $this->paymentOf($ledger, $sale),
            'offline' => app(OfflineSales::class)->times($sale->id),
            'canAddPhoto' => app(PaymentService::class)->canAddPhoto($request->user(), $sale),
            'hasPhoto' => app(PaymentService::class)->photoPath($sale->id) !== null,
        ]);
    }
}
