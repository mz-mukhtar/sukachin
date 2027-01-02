<?php

namespace App\Http\Controllers\Shop;

use App\Http\Controllers\Controller;
use App\Http\Requests\AdministrationRequest;
use App\Models\Tenant;
use App\Models\User;
use App\Services\ShopAdministration;
use App\Support\AccessSwitches;
use App\Support\Capabilities;
use App\Support\OptionalTools;
use App\Support\PlanEligibility;
use App\Support\TenantContext;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class StaffController extends Controller
{
    public function index(TenantContext $context, PlanEligibility $plans): Response
    {
        Gate::authorize('staff.view');
        $tenant = Tenant::query()->findOrFail($context->requireId());
        $staff = User::query()->where('tenant_id', $tenant->id)->where('role', '!=', 'super_admin')->orderBy('id')->paginate(20, ['id', 'name', 'email', 'phone', 'role', 'is_active', 'email_verified_at', 'permissions_json']);
        $invitations = DB::table('staff_invitations')->where('tenant_id', $tenant->id)->whereIn('user_id', $staff->pluck('id'))->get()->keyBy('user_id');
        $links = DB::table('account_links')->where('purpose', 'invite')->whereIn('user_id', $staff->pluck('id'))->get()->keyBy('user_id');
        $canViewRestrictions = Gate::allows('staff.roles.manage');
        $canManage = Gate::allows('staff.manage');
        $staff->through(fn (User $user): array => $this->person($user, $invitations->get($user->id), $links->get($user->id), $canViewRestrictions)
            + ['url' => $canManage ? route('shop.staff.show', $user) : null]);

        return Inertia::render('Shop/Staff', ['staff' => $staff, 'capacity' => Gate::allows('plans.view_assignment') ? ['used' => $plans->staffCount($tenant), 'limit' => $tenant->plan_snapshot_json['max_users']] : null,
            'canManage' => $canManage, 'canRestrict' => $canViewRestrictions, 'createUrl' => $canManage ? route('shop.staff.create') : null]);
    }

    public function create(): Response
    {
        Gate::authorize('staff.manage');

        return Inertia::render('Shop/Staff/Add', ['jobs' => AccessSwitches::jobs(), 'action' => route('shop.staff.store'), 'back' => route('shop.staff.index')]);
    }

    /** "What can they do": one person's job, switches and account. */
    public function show(User $staff, TenantContext $context): Response
    {
        Gate::authorize('update', $staff);
        abort_if($staff->is_platform_admin || $staff->role === 'super_admin', 404);
        $invitation = DB::table('staff_invitations')->where('tenant_id', $context->requireId())->where('user_id', $staff->id)->first();
        $changes = AccessSwitches::changes($staff->permissions_json) ?? ['added' => [], 'removed' => Capabilities::roleList($staff->role)];

        return Inertia::render('Shop/Staff/Access', ['person' => $this->person($staff, $invitation, $this->link($staff), false),
            'editable' => $staff->role !== 'owner' && $staff->id !== request()->user()->id, 'states' => $staff->role === 'owner' ? null : AccessSwitches::states($staff->role, $changes),
            'jobs' => AccessSwitches::jobs(), 'back' => route('shop.staff.index'),
            // A box they still hold open, which must be counted before the account can be stopped.
            'openBox' => ! OptionalTools::on(request()->user()->tenant, 'cash') ? null : DB::table('cash_sessions')->join('cash_tills', 'cash_tills.id', '=', 'cash_sessions.till_id')->where('cash_sessions.tenant_id', $context->requireId())
                ->where('cash_sessions.user_id', $staff->id)->whereNull('closed_at')->value('cash_tills.name'),
            'cashUrl' => route('shop.sales.cash')]);
    }

    /** @return array<string, mixed> */
    private function person(User $user, ?object $invitation, ?object $link, bool $rights): array
    {
        $changes = AccessSwitches::changes($user->permissions_json);

        return $user->only(['id', 'name', 'email', 'phone', 'role', 'is_active'])
            + ($rights ? ['denied' => is_array($user->permissions_json['denied'] ?? null) ? $user->permissions_json['denied'] : [],
                'switches' => $user->role === 'owner' || $changes === null ? null : AccessSwitches::states($user->role, $changes)] : [])
            + ['verified' => $user->hasVerifiedEmail(), 'invitation' => $invitation?->status, 'invitation_expired' => $invitation && now()->greaterThanOrEqualTo($invitation->expires_at), 'delivery' => $link?->delivery_status,
                // Still waiting, and no email with a working link has gone to the address it is for.
                'not_sent' => $invitation?->status === 'pending' && ! ($link?->delivery_status === 'sent' && $link->email === $invitation->email),
                'updateUrl' => route('shop.staff.update', $user), 'invitationUrl' => route('shop.staff.invitation', $user)];
    }

    public function store(AdministrationRequest $request, TenantContext $context, ShopAdministration $admin): RedirectResponse
    {
        Gate::authorize('staff.manage');
        $admin->invite($request->user(), Tenant::query()->findOrFail($context->requireId()), $request->validated());

        return $this->saved($this->emailed(User::query()->where('email', $request->validated('email'))->firstOrFail(), null));
    }

    public function update(AdministrationRequest $request, User $staff, TenantContext $context, ShopAdministration $admin): RedirectResponse
    {
        Gate::authorize('update', $staff);
        $email = $staff->email;
        $before = $this->link($staff)?->token_hash;
        $admin->updateStaff($request->user(), Tenant::query()->findOrFail($context->requireId()), $staff, $request->validated());
        // A new address on an invitation still waiting means a new email.
        $due = $staff->fresh()->email !== $email && DB::table('staff_invitations')->where('user_id', $staff->id)->where('status', 'pending')->exists();

        return $this->saved(! $due || $this->emailed($staff, $before));
    }

    public function invitation(AdministrationRequest $request, User $staff, TenantContext $context, ShopAdministration $admin): RedirectResponse
    {
        Gate::authorize('update', $staff);
        $before = $this->link($staff)?->token_hash;
        $admin->invitation($request->user(), Tenant::query()->findOrFail($context->requireId()), $staff, $request->validated('action'));

        return $this->saved($request->validated('action') !== 'resend' || $this->emailed($staff, $before));
    }

    private function link(User $staff): ?object
    {
        return DB::table('account_links')->where('purpose', 'invite')->where('user_id', $staff->id)->first();
    }

    /** Whether an email with a new link went out to this person just now. Asking again too soon sends nothing. */
    private function emailed(User $staff, ?string $before): bool
    {
        $link = $this->link($staff);

        return $link !== null && $link->delivery_status === 'sent' && $link->token_hash !== $before;
    }

    private function saved(bool $emailed): RedirectResponse
    {
        return redirect()->route('shop.staff.index')->with('status', $emailed ? 'adminui.saved' : 'staff.saved_not_sent');
    }
}
