<?php

namespace App\Http\Controllers\Platform;

use App\Http\Controllers\Controller;
use App\Http\Requests\AdministrationRequest;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Services\ShopBilling;
use App\Services\ShopRequests;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

/** Owners asking for a shop: to call, free now, said no. */
class RequestController extends Controller
{
    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', Tenant::class);
        $tab = $request->validate(['tab' => 'nullable|in:new,opened,declined'])['tab'] ?? 'new';
        $query = DB::table('shop_requests as r')->where('r.status', $tab);
        if ($tab === 'opened') {
            // Free now: the free month is the latest thing paid, and it has not run out.
            $query->join('tenants as t', 't.id', '=', 'r.tenant_id')->where('t.assignment_ends_at', '>', now())
                ->whereNotExists(fn ($paid) => $paid->selectRaw('1')->from('shop_payments as p')->whereColumn('p.tenant_id', 't.id')->where('p.kind', 'paid'));
        }
        $rows = $query->orderByDesc('r.id')->limit(100)->get($tab === 'opened' ? ['r.*', 't.assignment_ends_at'] : ['r.*']);

        return Inertia::render('Platform/Requests', ['tab' => $tab, 'requests' => $rows->map(fn (object $row): array => $this->row($row) + [
            'free_until' => isset($row->assignment_ends_at) ? CarbonImmutable::parse($row->assignment_ends_at, 'UTC')->toIso8601String() : null,
            'url' => $row->tenant_id ? route('platform.shops.show', $row->tenant_id) : route('platform.requests.show', $row->id),
        ])->all(), 'counts' => DB::table('shop_requests')->selectRaw('status, count(*) as total')->groupBy('status')->pluck('total', 'status')]);
    }

    public function show(int $shopRequest, ShopBilling $billing): Response|RedirectResponse
    {
        Gate::authorize('viewAny', Tenant::class);
        $row = DB::table('shop_requests')->find($shopRequest) ?? abort(404);
        if ($row->status === 'opened') {
            return redirect()->route('platform.shops.show', $row->tenant_id);
        }

        return Inertia::render('Platform/Request', ['request' => $this->row($row) + ['status' => $row->status],
            'plans' => SubscriptionPlan::offered()->map(fn (SubscriptionPlan $plan): array => ['slug' => $plan->slug, 'name' => $plan->name, 'price' => (int) $plan->price_monthly])->all(),
            'freeUntil' => now()->addDays(ShopBilling::FREE_DAYS)->toIso8601String(), 'freeUsed' => $billing->freeUsed(null, $row->phone),
            'askedBefore' => DB::table('shop_requests')->where('phone', $row->phone)->where('id', '!=', $row->id)->count(),
            'operationKey' => (string) Str::uuid(),
            'actions' => ['open' => route('platform.requests.open', $row->id), 'decline' => route('platform.requests.decline', $row->id), 'back' => route('platform.requests.index')]]);
    }

    public function open(AdministrationRequest $request, int $shopRequest, ShopRequests $requests): RedirectResponse
    {
        Gate::authorize('create', Tenant::class);
        $tenant = $requests->open($request->user(), $shopRequest, $request->validated());
        $sent = DB::table('account_links')->where('tenant_id', $tenant->id)->where('purpose', 'invite')->where('delivery_status', 'sent')->exists();

        return redirect()->route('platform.shops.show', $tenant)->with('status', $sent ? 'adminui.shop_open' : 'adminui.shop_open_not_sent');
    }

    public function decline(Request $request, int $shopRequest, ShopRequests $requests): RedirectResponse
    {
        Gate::authorize('create', Tenant::class);
        $requests->decline($request->user(), $shopRequest);

        return redirect()->route('platform.requests.index')->with('status', 'adminui.saved');
    }

    /** @return array<string, mixed> */
    private function row(object $row): array
    {
        return ['id' => $row->id, 'shop' => $row->shop_name, 'name' => $row->name, 'phone' => $row->phone, 'place' => $row->place, 'plan' => $row->plan,
            'email' => $row->email, 'asked' => CarbonImmutable::parse($row->created_at, 'UTC')->toIso8601String()];
    }
}
