<?php

namespace App\Http\Controllers\Shop;

use App\Http\Controllers\Controller;
use App\Http\Requests\AdministrationRequest;
use App\Models\Category;
use App\Models\Product;
use App\Models\Sale;
use App\Models\Tenant;
use App\Services\InventoryQuery;
use App\Services\Keeps;
use App\Services\OwnerReports;
use App\Services\PaymentService;
use App\Services\ProductMedia;
use App\Services\RetailLedger;
use App\Services\ShopAdministration;
use App\Services\ShopPicture;
use App\Support\OpeningHours;
use App\Support\OptionalTools;
use App\Support\PlanEligibility;
use App\Support\TenantContext;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class PortalController extends Controller
{
    public function index(Request $request, TenantContext $context, PlanEligibility $plans, RetailLedger $ledger, OwnerReports $reports): Response
    {
        Gate::authorize('shop.view');
        $tenant = Tenant::query()->select('tenants.*')->selectSub(Tenant::confirmedContactFingerprint(), 'confirmed_contact_hash')->findOrFail($context->requireId());

        $scope = $ledger->scope($request->user());
        $actor = $request->user();
        if ($actor->role === 'cashier') {
            $counting = $ledger->counting();
            $ledger->quietBox($actor);
            $session = $ledger->table('cash_sessions')->where('user_id', $actor->id)->whereNull('closed_at')->first(['id', 'opening_minor']);
            $cashAccess = $ledger->access->allows($actor, 'cash.session.open_close', $scope, true);
            $history = Gate::allows('sales.view', $scope);
            $past = Gate::allows('sales.history', $scope);

            return Inertia::render('Shop/Shift', [
                'open' => (bool) $session, 'canOpen' => Gate::allows('cash.session.open_close', $scope),
                'toCheck' => app(PaymentService::class)->canCheck($actor) ? $ledger->table('sale_payments')->whereIn('status', ['unchecked', 'problem'])->count() : null,
                'start' => $start = $session ? null : $ledger->startOfDay($actor), 'freeTill' => (bool) ($start['tills'] ?? []), 'name' => $actor->name, 'shop' => $tenant->name,
                'opening' => $session && $counting ? (int) $session->opening_minor : null,
                'soldToday' => $history ? (int) $ledger->table('sales')->where('user_id', $actor->id)->whereNotNull('policy_version')
                    ->where('sold_at', '>=', CarbonImmutable::now(OwnerReports::ZONE)->startOfDay()->utc()->toDateTimeString())->sum('total_minor') : null,
                'canClose' => $counting && $cashAccess && $session, 'canSell' => $history && Gate::allows('sales.create', $scope),
                'expired' => $plans->expired($tenant), 'history' => $past,
                'kept' => Gate::allows('sales.create') ? app(Keeps::class)->count((int) $tenant->id) : 0,
                'retained' => $session && $ledger->access->allows($actor, 'cash.entries.view', $scope, true)
                    ? (int) $ledger->table('cash_entries')->where('session_id', $session->id)->where('kind', 'sale')->sum('amount_minor') : null,
                'receipts' => $past ? $ledger->table('sales')->where('user_id', $actor->id)->whereNotNull('policy_version')->latest('id')->limit(5)->get(['id', 'reference_no', 'receipt_no', 'sold_at', 'total_minor'])
                    ->map(fn (object $sale): array => ['id' => $sale->id, 'number' => Sale::shortNumber($sale->receipt_no === null ? null : (int) $sale->receipt_no, $sale->sold_at) ?? $sale->reference_no, 'total_minor' => $sale->total_minor]) : [],
            ]);
        }
        $metrics = [];
        if (Gate::allows('reports.sales')) {
            $period = $reports->snapshot($actor, []);
            $data = $reports->data($actor, $period);
            $metrics['net_sales'] = $data['totals']['net_sales'];
            $metrics['sale_count'] = $data['records']->where('kind', 'sale')->count();
        }
        if (Gate::allows('cash.entries.view', $scope)) {
            $metrics['open_drawers'] = $ledger->counting() ? $ledger->table('cash_sessions')->whereNull('closed_at')->count() : 0;
        }
        $canCheck = app(PaymentService::class)->canCheck($actor);
        if ($canCheck) {
            $metrics['to_check'] = $ledger->table('sale_payments')->whereIn('status', ['unchecked', 'problem'])->count();
        }
        if (Gate::allows('inventory.view') && Product::whereNull('archived_at')->whereNotNull('low_stock_threshold_milli')->exists()) {
            $metrics['low_stock'] = app(InventoryQuery::class)->lowStockIds()->count();
        }
        $count = $plans->productCount($tenant);
        $canManage = Gate::allows('catalog.manage');
        $atLimit = $count >= $tenant->plan_snapshot_json['max_products'];

        // Flagged sales not yet seen, and late cash that is still in no box.
        $lateToSee = config('ethionext.offline_selling') && $actor->role === 'owner' ? $ledger->table('offline_sales')->where(fn ($query) => $query->whereNotNull('cash_held_minor')
            ->orWhere(fn ($flagged) => $flagged->whereNull('reviewed_at')->where('flags', '!=', '[]')))->count() : 0;

        return Inertia::render('Shop/Home', ['summaryUrl' => $actor->role === 'owner' ? route('shop.summary') : null, 'lateToSee' => $lateToSee, 'shop' => $tenant->only(['name', 'status']), 'expired' => $plans->expired($tenant),
            'metrics' => $metrics,
            // A new shop's first day: three steps that tick off as they are done.
            'setup' => $setup = $actor->role === 'owner' && ! $ledger->table('sales')->whereNotNull('policy_version')->exists(),
            'steps' => $setup ? ['shop' => filled($tenant->phone) && $tenant->hasConfirmedContact(), 'product' => $count > 0, 'page' => route('shop.page')] : null,
            'kept' => Gate::allows('sales.create') && ($held = app(Keeps::class)->count((int) $tenant->id)) ? ['count' => $held, 'url' => route('shop.kept.index')] : null,
            'actions' => [
                'sell' => Gate::allows('sales.view', $scope) && Gate::allows('sales.create', $scope) ? route('shop.sales.index') : null,
                'money' => Gate::any(['expenses.record', 'money.owner_take']) ? route('shop.money.index') : null,
                'today' => Gate::any(['reports.sales', 'reports.inventory', 'reports.financial']) ? route('shop.reports.index') : null,
                'create' => $canManage && ! $atLimit ? route('shop.products.create') : null,
                'receive' => Gate::allows('inventory.receive') && Gate::allows('costs.view') ? route('shop.products.index', ['add' => 'stock']) : null,
                'stock' => Gate::allows('inventory.view') ? route('shop.inventory.index') : null,
            ],
            'atProductLimit' => $canManage && $atLimit,
            'catalog' => Gate::allows('catalog.view') ? [
                'products' => $count,
                'published' => Product::query()->whereNull('archived_at')->where('is_published_publicly', true)->count(),
                'categories' => Category::query()->whereNull('archived_at')->count(),
                'url' => route('shop.products.index'),
            ] : null,
            'capacity' => Gate::allows('plans.view_assignment') ? ['products' => $count, 'product_limit' => $tenant->plan_snapshot_json['max_products'], 'staff' => $plans->staffCount($tenant), 'staff_limit' => $tenant->plan_snapshot_json['max_users']] : null]);
    }

    public function edit(TenantContext $context): Response
    {
        $tenant = Tenant::query()->select('tenants.*')->selectSub(Tenant::confirmedContactFingerprint(), 'confirmed_contact_hash')->findOrFail($context->requireId());
        Gate::authorize('update', $tenant);

        return Inertia::render('Shop/Settings', ['shop' => $tenant->only(['name', 'description', 'email', 'working_hours', 'open_times', 'publish_working_hours', 'category', 'tax_mode', 'tax_inclusive']), 'shopTypes' => ShopAdministration::SHOP_TYPES, 'taxModes' => ShopAdministration::taxModes($tenant),
            'customRate' => $tenant->tax_mode === 'custom' || in_array('custom', ShopAdministration::taxModes($tenant), true) ? (int) $tenant->tax_rate_percent4 / 10000 : null, 'contactConfirmed' => $tenant->hasConfirmedContact(), 'canPublish' => Gate::allows('shop.publish'), 'action' => route('shop.settings.update')]);
    }

    /** "Shop page and hours": what buyers see, and when the shop is open. */
    public function page(TenantContext $context, ProductMedia $media): Response
    {
        $tenant = Tenant::query()->select('tenants.*')->selectSub(Tenant::confirmedContactFingerprint(), 'confirmed_contact_hash')->findOrFail($context->requireId());
        Gate::authorize('update', $tenant);

        return Inertia::render('Shop/ShopPage', ['shop' => $tenant->only(['name', 'phone', 'address', 'city', 'area', 'map_location', 'open_times', 'working_hours', 'is_public_in_directory']), 'days' => OpeningHours::DAYS,
            'contactConfirmed' => $tenant->hasConfirmedContact(), 'canPublish' => Gate::allows('shop.publish'), 'action' => route('shop.settings.update'),
            'publicUrl' => $tenant->is_public_in_directory ? route('directory.shop', $tenant->id) : null,
            'picture' => ShopPicture::owned($tenant->logo, (int) $tenant->id) ? route('shop.page.picture', ['v' => ShopPicture::version($tenant->logo)], false) : null,
            'pictureAction' => route('shop.page.picture.store'), 'mediaAvailable' => $media->available()]);
    }

    /** "Extra tools": the parts of the shop the owner switches on only if they want them. */
    public function tools(Request $request, TenantContext $context): Response
    {
        $tenant = Tenant::query()->findOrFail($context->requireId());
        Gate::authorize('update', $tenant);

        return Inertia::render('Shop/Tools', ['canImport' => Gate::allows('catalog.import'),
            'unfinishedReturns' => DB::table('customer_returns')->where('tenant_id', $tenant->id)->where('status', '!=', 'posted')->count()]);
    }

    public function saveTool(Request $request, TenantContext $context, ShopAdministration $admin): RedirectResponse
    {
        $tenant = Tenant::query()->findOrFail($context->requireId());
        Gate::authorize('update', $tenant);
        $data = $request->validate(['tool' => ['required', 'string', Rule::in(OptionalTools::KEYS)], 'on' => ['required', 'boolean']]);
        $admin->tool($request->user(), $tenant, $data['tool'], (bool) $data['on']);

        return back()->with('status', 'adminui.saved');
    }

    public function update(AdministrationRequest $request, TenantContext $context, ShopAdministration $admin): RedirectResponse
    {
        $tenant = Tenant::query()->findOrFail($context->requireId());
        Gate::authorize('update', $tenant);
        $admin->settings($request->user(), $tenant, $request->validated());

        return redirect()->route($request->validated('from') === 'page' ? 'shop.page' : 'shop.settings')->with('status', 'adminui.saved');
    }
}
