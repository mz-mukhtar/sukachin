<?php

namespace App\Http\Middleware;

use App\Models\User;
use App\Services\CustomerReturns;
use App\Services\PaymentService;
use App\Services\RetailLedger;
use App\Services\ShopPicture;
use App\Support\Capabilities;
use App\Support\OptionalTools;
use App\Support\PlanEligibility;
use App\Support\TenantContext;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that's loaded on the first page visit.
     *
     * @see https://inertiajs.com/server-side-setup#root-template
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Determines the current asset version.
     *
     * @see https://inertiajs.com/asset-versioning
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @see https://inertiajs.com/shared-data
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        if ($request->routeIs('home', 'directory.*', 'public.*')) {
            Inertia::flushShared();
        }
        if ($request->routeIs('directory.*')) {
            return [];
        }
        // Public pages get only the form errors and the message after saving.
        if ($request->routeIs('public.*')) {
            return parent::share($request) + ['status' => $request->session()->get('status')];
        }
        if ($request->routeIs('home')) {
            return [
                'account' => $request->user() ? ['verified' => $request->user()->hasVerifiedEmail()] : null,
                // For the one button this page shows someone signed in.
                'workplace' => $request->user() ? $this->workplace($request->user()) : null,
                'accountRoutes' => ['login' => route('login'), 'account' => route('account.show'), 'verification' => route('verification.notice')],
            ];
        }
        if ($request->is('platform', 'shop', 'shop/*', 'platform/*')) {
            Inertia::encryptHistory();
        }

        return [
            ...parent::share($request),
            // Whose waiting sales this phone may show and send: only the signed-in shop user's own.
            'offlineSelling' => (bool) config('ethionext.offline_selling'),
            // The number behind "Need help?".
            'help' => $request->user()?->tenant_id ? config('ethionext.help_phone') : null,
            // A plan that ran out: the owner is told how to pay, and staff whom to ask.
            'planEnded' => fn (): ?array => $request->is('shop', 'shop/*') && $request->user()?->tenant && app(PlanEligibility::class)->expired($request->user()->tenant)
                ? ['owner' => $request->user()->role === 'owner', 'pay' => config('ethionext.pay_details'), 'help' => config('ethionext.help_phone')] : null,
            'offlineOwner' => config('ethionext.offline_selling') && $request->user()?->tenant_id ? $request->user()->tenant_id.'-'.$request->user()->id : null,
            'navigation' => function () use ($request): array {
                $user = $request->user();
                $links = [];
                if (! $user || ! $user->hasVerifiedEmail()) {
                    return $links;
                }
                $access = app(Capabilities::class);
                if ($access->platform($user)) {
                    $links[] = ['label' => 'adminui.platform', 'url' => route('platform.shops.index')];
                }
                $tenant = $user->tenant;
                if (! $request->routeIs('account.show') && $tenant && $tenant->status === 'active' && $user->role !== 'super_admin') {
                    $links = [...$links, ...app(TenantContext::class)->runForUser($user, function () use ($user, $access): array {
                        $navigation = [];
                        foreach (['shop.view' => ['adminui.portal', 'shop.home'], 'catalog.view' => ['catalogui.products', 'shop.products.index'], 'suppliers.view' => ['catalogui.suppliers', 'shop.suppliers.index'], 'inventory.view' => ['inventory.title', 'shop.inventory.index'], 'staff.view' => ['adminui.staff', 'shop.staff.index'], 'shop.settings.update' => ['adminui.settings', 'shop.settings']] as $capability => [$label, $route]) {
                            if ($capability === 'suppliers.view' && ! OptionalTools::on($user->tenant, 'suppliers')) {
                                continue;
                            }
                            if ($access->allows($user, $capability)) {
                                $navigation[] = ['label' => $label, 'url' => route($route)];
                                if ($capability === 'catalog.view') {
                                    $navigation[] = ['label' => 'catalogui.categories', 'url' => route('shop.categories.index')];
                                }
                            }
                        }

                        if ($access->allows($user, 'sales.create')) {
                            $navigation[] = ['label' => 'keep.title', 'url' => route('shop.kept.index')];
                        }

                        $navigation[] = ['label' => 'msg.title', 'url' => route('shop.alerts')];

                        if ($access->allows($user, 'activity.view')) {
                            $navigation[] = ['label' => 'log.title', 'url' => route('shop.activity')];
                        }

                        $ledger = app(RetailLedger::class);
                        $own = $ledger->scope($user);
                        if ($access->allows($user, 'sales.view', $own) || $access->allows($user, 'cash.session.open_close', $own, true)) {
                            $navigation[] = ['label' => 'retail.sales', 'url' => route('shop.sales.index')];
                        }

                        if (app(PaymentService::class)->canCheck($user)) {
                            $navigation[] = ['label' => 'pay.check_title', 'url' => route('shop.payments.index')];
                        }
                        if ($access->allows($user, 'expenses.record') || $access->allows($user, 'money.owner_take')) {
                            $navigation[] = ['label' => 'pay.money_out', 'url' => route('shop.money.index')];
                        }

                        if (config('ethionext.offline_selling') && ($user->role === 'owner' || $access->allows($user, 'inventory.shortage'))) {
                            $navigation[] = ['label' => 'pay.late_sales', 'url' => route('shop.offline.index')];
                        }

                        $returns = app(CustomerReturns::class);
                        if (OptionalTools::on($user->tenant, 'returns') && ($returns->eligible($user, 'one') || $returns->eligible($user, 'two'))) {
                            $navigation[] = ['label' => 'retail.returns', 'url' => route('shop.returns.index')];
                        }

                        foreach (['customers.view' => 'customers', 'expenses.view' => 'expenses'] as $cap => $page) {
                            if ($access->allows($user, $cap) && ($page !== 'customers' || OptionalTools::on($user->tenant, 'customers'))) {
                                $navigation[] = ['label' => 'retail.'.$page, 'url' => route('shop.'.$page.'.index')];
                            }
                        }
                        if ($access->allows($user, 'reports.sales') || $access->allows($user, 'reports.inventory') || $access->allows($user, 'reports.financial')) {
                            $navigation[] = ['label' => 'retail.reports', 'url' => route('shop.reports.index')];
                        }

                        return $navigation;
                    })];
                }

                return $links;
            },
            'tools' => fn (): ?array => $request->user()?->tenant ? OptionalTools::all($request->user()->tenant) : null,
            'account' => fn (): ?array => $request->user() ? [
                'name' => $request->user()->name,
                'email' => $request->user()->email,
                'verified' => $request->user()->hasVerifiedEmail(),
            ] : null,
            'workspace' => fn (): ?array => $request->routeIs('shop.*') && ($tenant = $request->user()?->tenant) ? ['name' => $tenant->name,
                'picture' => ShopPicture::owned($tenant->logo, (int) $tenant->id) ? route('shop.page.picture', ['v' => ShopPicture::version($tenant->logo)], false) : null] : null,
            'timeZone' => config('app.timezone'),
            'status' => fn (): ?string => $request->session()->get('status'),
            'operationRetryAfter' => fn (): ?string => $request->session()->get('operationRetryAfter'),
            'accountRoutes' => [
                'home' => route('home'), 'login' => route('login'), 'logout' => route('logout'),
                'forgot' => route('password.request'), 'reset' => route('password.reset'),
                'account' => route('account.show'), 'invitation' => route('invitation.show'), 'verification' => route('verification.notice'),
                'sendCode' => route('verification.send'), 'verifyCode' => route('verification.verify'),
            ],
        ];
    }

    /** @return array{label: string, url: string}|null */
    private function workplace(User $user): ?array
    {
        if (! $user->hasVerifiedEmail()) {
            return null;
        }
        if (app(Capabilities::class)->platform($user)) {
            return ['label' => 'adminui.platform', 'url' => route('platform.overview')];
        }

        return $user->tenant?->status === 'active' ? ['label' => 'public.my_shop', 'url' => route('shop.home')] : null;
    }
}
