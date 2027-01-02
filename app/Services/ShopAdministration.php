<?php

namespace App\Services;

use App\Mail\EmailChangedMail;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Auth\AccountLinks;
use App\Support\AccessSwitches;
use App\Support\Capabilities;
use App\Support\MapLocation;
use App\Support\OptionalTools;
use App\Support\PlanEligibility;
use App\Support\TenantContext;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

class ShopAdministration
{
    public const STAFF_ROLES = ['manager', 'cashier', 'storekeeper', 'accountant'];

    public const SHOP_TYPES = ['grocery', 'clothing', 'electronics', 'hardware', 'pharmacy', 'cosmetics', 'stationery', 'household', 'other'];

    /** A custom rate can be kept, but not created, from the settings screen. @return list<string> */
    public static function taxModes(Tenant $tenant): array
    {
        $hasCustomRate = $tenant->tax_mode === 'custom' || ! in_array((int) $tenant->tax_rate_percent4, [0, 20000, 100000, 150000], true);

        return ['none', 'vat_15', 'tot_2', 'tot_10', ...($hasCustomRate ? ['custom'] : [])];
    }

    public function __construct(private Capabilities $access, private PlanEligibility $plans, private TenantContext $context, private AccountLinks $links, private ActivityLog $activity) {}

    /** @param array<string, mixed> $data */
    public function provision(User $actor, array $data): Tenant
    {
        abort_unless($this->access->allows($actor, 'platform.tenants.manage'), 403);
        $payload = $data;
        unset($payload['operation_key'], $payload['current_password']);
        ksort($payload);
        $hash = hash('sha256', json_encode($payload, JSON_THROW_ON_ERROR));
        try {
            return DB::transaction(function () use ($actor, $data, $hash): Tenant {
                DB::table('shop_provisionings')->insertOrIgnore(['operation_key' => $data['operation_key'], 'payload_hash' => $hash, 'actor_id' => $actor->id, 'created_at' => now(), 'updated_at' => now()]);
                $operation = DB::table('shop_provisionings')->where('operation_key', $data['operation_key'])->lockForUpdate()->first();
                abort_unless((int) $operation->actor_id === (int) $actor->id && hash_equals($operation->payload_hash, $hash), 409, 'adminui.conflict');
                User::query()->whereKey($actor->id)->lockForUpdate()->firstOrFail();
                abort_unless($this->access->allows($actor, 'platform.tenants.manage'), 403);
                if ($operation->tenant_id !== null) {
                    return Tenant::query()->findOrFail($operation->tenant_id);
                }
                abort_if(User::query()->whereRaw('LOWER(email) = ?', [$data['owner_email']])->exists(), 409, 'adminui.email_taken');
                $plan = SubscriptionPlan::query()->whereKey($data['plan_id'])->lockForUpdate()->firstOrFail();
                abort_unless($plan->isOffered(), 409, 'adminui.plan_required');
                $slug = $data['slug'] ?? null;
                if (! $slug) {
                    $base = substr(Str::slug($data['name']) ?: 'shop', 0, 60);
                    $slug = rtrim($base, '-').'-'.strtolower($data['operation_key']);
                    while (Tenant::where('slug', $slug)->exists()) {
                        $slug = rtrim($base, '-').'-'.Str::uuid();
                    }
                }
                $tenant = Tenant::query()->create(['name' => $data['name'], 'slug' => $slug, 'description' => $data['description'] ?? null, 'email' => $data['email'] ?? null, 'phone' => $data['phone'] ?? null, 'address' => $data['address'] ?? null, 'status' => 'pending', 'tools_off' => OptionalTools::KEYS, 'is_public_in_directory' => false]);
                $this->assign($actor, $tenant, $plan, $data['ends_at'] ?? null);
                $owner = new User;
                $owner->forceFill(['name' => $data['owner_name'], 'email' => $data['owner_email'], 'tenant_id' => $tenant->id, 'role' => 'owner', 'password' => Str::random(80), 'is_active' => false, 'session_version' => 1, 'is_platform_admin' => false]);
                $owner->save();
                $id = $this->newInvitation($actor, $tenant, $owner);
                DB::table('shop_provisionings')->where('operation_key', $data['operation_key'])->update(['tenant_id' => $tenant->id]);
                $this->audit($actor, $tenant, 'shop.provisioned', ['owner_id' => $owner->id], $owner);
                DB::afterCommit(fn () => $this->links->sendInvitation($id));

                return $tenant;
            }, 3);
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['owner_email' => 'adminui.conflict']);
        }
    }

    public function assignPlan(User $actor, Tenant $tenant, int $planId, ?string $endsAt): void
    {
        DB::transaction(function () use ($actor, $tenant, $planId, $endsAt): void {
            $tenant = Tenant::query()->whereKey($tenant->id)->lockForUpdate()->firstOrFail();
            User::query()->whereKey($actor->id)->lockForUpdate()->firstOrFail();
            abort_unless($this->access->allows($actor, 'platform.plans.manage'), 403);
            $plan = SubscriptionPlan::query()->whereKey($planId)->lockForUpdate()->firstOrFail();
            abort_unless($plan->isOffered(), 409, 'adminui.plan_required');
            $this->assign($actor, $tenant, $plan, $endsAt);
        }, 3);
    }

    /** Puts a shop on a plan until a date. The caller has checked who is asking and holds the shop locked. */
    public function assign(User $actor, Tenant $tenant, SubscriptionPlan $plan, ?string $endsAt): void
    {
        $before = ['plan_id' => $tenant->plan_id, 'snapshot' => $tenant->plan_snapshot_json, 'ends_at' => $tenant->assignment_ends_at?->toIso8601String()];
        $tenant->forceFill(['plan_id' => $plan->id, 'plan_snapshot_json' => $this->plans->snapshot($plan, $tenant->kept_plan_json), 'assignment_starts_at' => now(), 'assignment_ends_at' => $endsAt])->save();
        $this->audit($actor, $tenant, 'plan.assigned', ['before' => $before, 'after' => ['plan_id' => $plan->id, 'snapshot' => $tenant->plan_snapshot_json, 'ends_at' => $endsAt]]);
    }

    /**
     * An owner who lost their email: the site admin changes it after checking who is asking. A link to set a password
     * goes to the new address, the old one is told, and every phone signed in with the account is signed out.
     */
    public function changeOwnerEmail(User $actor, Tenant $tenant, User $owner, string $email): void
    {
        DB::transaction(function () use ($actor, $tenant, $owner, $email): void {
            Tenant::query()->whereKey($tenant->id)->lockForUpdate()->firstOrFail();
            abort_unless($this->access->allows($actor, 'platform.tenants.manage'), 403);
            $owner = User::query()->whereKey($owner->id)->lockForUpdate()->firstOrFail();
            abort_unless((int) $owner->tenant_id === (int) $tenant->id && $owner->role === 'owner', 404);
            $old = (string) $owner->email;
            if ($email === strtolower($old)) {
                return;
            }
            if (User::query()->whereKeyNot($owner->id)->whereRaw('LOWER(email) = ?', [$email])->exists()) {
                throw ValidationException::withMessages(['email' => 'adminui.email_taken']);
            }
            $invitation = DB::table('staff_invitations')->where('tenant_id', $tenant->id)->where('user_id', $owner->id)->lockForUpdate()->first();
            $waiting = $invitation && $invitation->status === 'pending' && ! $owner->is_active;
            $owner->forceFill(['email' => $email, 'email_verified_at' => null, 'session_version' => $owner->session_version + 1, 'remember_token' => Str::random(60)])->save();
            DB::table('account_links')->where('user_id', $owner->id)->delete();
            app(PhoneMessages::class)->forget($owner->id);
            $this->audit($actor, $tenant, 'owner.email_changed', ['old' => $old, 'new' => $email, 'identity_checked' => true], $owner);
            if ($waiting) {
                DB::table('staff_invitations')->where('id', $invitation->id)->update(['email' => $email, 'created_by' => $actor->id, 'expires_at' => self::linkExpiry('owner'), 'updated_at' => now()]);
                DB::afterCommit(fn () => $this->links->sendInvitation($invitation->id));
            } else {
                DB::afterCommit(fn () => $this->links->sendReset($email));
            }
            DB::afterCommit(function () use ($old, $owner): void {
                try {
                    Mail::to($old)->send(new EmailChangedMail($owner->name));
                } catch (Throwable $exception) {
                    Log::warning('Notice to the old email failed.', ['exception_class' => $exception::class]);
                }
            });
        }, 3);
    }

    public function status(User $actor, Tenant $tenant, string $status): void
    {
        abort_unless(in_array($status, ['active', 'suspended'], true), 422);
        DB::transaction(function () use ($actor, $tenant, $status): void {
            $tenant = Tenant::query()->whereKey($tenant->id)->lockForUpdate()->firstOrFail();
            User::query()->whereKey($actor->id)->lockForUpdate()->firstOrFail();
            abort_unless($this->access->allows($actor, 'platform.tenants.manage'), 403);
            if ($tenant->status === $status) {
                return;
            }
            if ($status === 'active') {
                abort_unless($this->plans->valid($tenant), 409, 'adminui.plan_required');
                abort_unless(User::query()->where('tenant_id', $tenant->id)->where('role', 'owner')->where('is_active', true)->whereNotNull('email_verified_at')->exists(), 409, 'adminui.owner_required');
            }
            $before = $tenant->status;
            $tenant->status = $status;
            $tenant->save();
            $this->audit($actor, $tenant, 'shop.status', ['before' => $before, 'after' => $status]);
        }, 3);
    }

    /** @param array<string, mixed> $data */
    public function invite(User $actor, Tenant $tenant, array $data): void
    {
        DB::transaction(function () use ($actor, $tenant, $data): void {
            $tenant = Tenant::query()->whereKey($tenant->id)->lockForUpdate()->firstOrFail();
            User::query()->whereKey($actor->id)->lockForUpdate()->firstOrFail();
            abort_unless($this->access->allows($actor, 'staff.manage', $tenant), 403);
            abort_unless(in_array($data['role'], self::STAFF_ROLES, true), 403);
            $this->plans->assertStaffCapacity($tenant);
            abort_if(User::query()->whereRaw('LOWER(email) = ?', [$data['email']])->exists(), 409, 'adminui.email_taken');
            $user = new User;
            $rights = AccessSwitches::start($data['role'], $data['switches'] ?? []);
            $user->forceFill(['name' => $data['name'], 'email' => $data['email'], 'tenant_id' => $tenant->id, 'role' => $data['role'], 'password' => Str::random(80), 'is_active' => false, 'session_version' => 1, 'is_platform_admin' => false, 'permissions_json' => $rights]);
            $user->save();
            $id = $this->newInvitation($actor, $tenant, $user);
            DB::afterCommit(fn () => $this->links->sendInvitation($id));
        }, 3);
    }

    /** A new owner may not open their email for days; staff are usually there when they are added. */
    public static function linkExpiry(string $role): Carbon
    {
        return $role === 'owner' ? now()->addDays(7) : now()->addHour();
    }

    private function newInvitation(User $actor, Tenant $tenant, User $user): int
    {
        $id = DB::table('staff_invitations')->insertGetId(['tenant_id' => $tenant->id, 'user_id' => $user->id, 'created_by' => $actor->id, 'email' => $user->email, 'role' => $user->role, 'status' => 'pending', 'expires_at' => self::linkExpiry($user->role), 'created_at' => now(), 'updated_at' => now()]);
        $this->audit($actor, $tenant, 'staff.invited', ['role' => $user->role], $user);

        return $id;
    }

    public function invitation(User $actor, Tenant $tenant, User $target, string $action): void
    {
        abort_unless(in_array($action, ['resend', 'cancel'], true), 422);
        DB::transaction(function () use ($actor, $tenant, $target, $action): void {
            $tenant = Tenant::query()->whereKey($tenant->id)->lockForUpdate()->firstOrFail();
            $users = User::query()->whereIn('id', [$actor->id, $target->id])->orderBy('id')->lockForUpdate()->get()->keyBy('id');
            $target = $users->get($target->id);
            abort_unless($target && (int) $target->tenant_id === (int) $tenant->id, 404);
            $platform = $this->access->allows($actor, 'platform.tenants.manage') && $target->role === 'owner';
            abort_unless($platform || $this->access->allows($actor, 'staff.manage', $target), 403);
            $invitation = DB::table('staff_invitations')->where('tenant_id', $tenant->id)->where('user_id', $target->id)->lockForUpdate()->first();
            abort_unless($invitation && $invitation->status !== 'accepted' && ! $target->is_active, 409, 'adminui.conflict');
            if ($action === 'cancel') {
                if ($invitation->status === 'cancelled') {
                    return;
                }
                $target->forceFill(['session_version' => $target->session_version + 1])->save();
                DB::table('staff_invitations')->where('id', $invitation->id)->update(['status' => 'cancelled', 'cancelled_at' => now(), 'updated_at' => now()]);
            } else {
                abort_unless(in_array($tenant->status, ['pending', 'active'], true) && $this->plans->valid($tenant), 409, 'adminui.plan_required');
                if ($invitation->status !== 'pending' || now()->greaterThanOrEqualTo($invitation->expires_at)) {
                    $this->plans->assertStaffCapacity($tenant);
                }
                DB::table('staff_invitations')->where('id', $invitation->id)->update(['status' => 'pending', 'cancelled_at' => null, 'created_by' => $actor->id, 'expires_at' => self::linkExpiry($target->role), 'updated_at' => now()]);
                DB::afterCommit(fn () => $this->links->sendInvitation($invitation->id));
            }
            $this->audit($actor, $tenant, 'invitation.'.$action, ['invitation_id' => $invitation->id], $target);
        }, 3);
    }

    /** @param array<string, mixed> $data */
    public function updateStaff(User $actor, Tenant $tenant, User $target, array $data): void
    {
        DB::transaction(function () use ($actor, $tenant, $target, $data): void {
            $tenant = Tenant::query()->whereKey($tenant->id)->lockForUpdate()->firstOrFail();
            $users = User::query()->where('tenant_id', $tenant->id)->orderBy('id')->lockForUpdate()->get()->keyBy('id');
            $target = $users->get($target->id);
            abort_unless($target && ! $target->is_platform_admin && $target->role !== 'super_admin', 404);
            abort_unless($this->access->allows($actor, 'staff.manage', $target), 403);
            $role = $data['role'] ?? $target->role;
            abort_if($role !== $target->role && ((int) $target->id === (int) $actor->id || $target->role === 'owner' || ! in_array($role, self::STAFF_ROLES, true)), 403);
            if ($role !== $target->role) {
                abort_unless(DB::table('staff_invitations')->where('user_id', $target->id)->where('status', 'accepted')->exists(), 409, 'adminui.invitation_required');
            }
            $active = (bool) ($data['is_active'] ?? $target->is_active);
            if ($active && ! $target->is_active) {
                abort_unless(DB::table('staff_invitations')->where('user_id', $target->id)->where('status', 'accepted')->exists(), 409, 'adminui.invitation_required');
                $this->plans->assertStaffCapacity($tenant);
            }
            // Their cash must be counted while everyone can still see whose box it is.
            if ($target->is_active && ! $active && ! OptionalTools::on($tenant, 'cash')) {
                // Nobody counts here, so their box is shut as it is rather than holding up the switch.
                app(RetailLedger::class)->closeUncounted((int) $actor->id, (int) $target->id);
            }
            if ($target->is_active && ! $active && DB::table('cash_sessions')->where('tenant_id', $tenant->id)->where('user_id', $target->id)->whereNull('closed_at')->lockForUpdate()->exists()) {
                throw ValidationException::withMessages(['is_active' => 'adminui.close_box_first']);
            }
            if ($target->role === 'owner' && $target->is_active && $target->hasVerifiedEmail() && ! $active) {
                abort_if($users->filter(fn (User $user): bool => $user->role === 'owner' && $user->is_active && $user->hasVerifiedEmail())->count() <= 1, 409, 'adminui.last_owner');
            }
            $before = ['role' => $target->role, 'is_active' => $target->is_active];
            $this->correctEmail($actor, $tenant, $target, $data['email'] ?? null);
            $target->name = $data['name'] ?? $target->name;
            if (isset($data['phone']) && $data['phone'] !== $target->phone) {
                app(AccountPhone::class)->set($target, $data['phone']);
            }
            $target->role = $role;
            $target->is_active = $active;
            if (! $active) {
                // A phone of someone who may no longer sign in hears nothing more.
                app(PhoneMessages::class)->forget($target->id);
            }
            if (array_key_exists('switches', $data)) {
                $this->setRights($actor, $tenant, $target, $data['switches'], $before['role'] !== $role);
            }
            if (array_key_exists('denied', $data)) {
                // Permissions are part of every plan.
                abort_unless($this->access->allows($actor, 'staff.roles.manage', $target), 403);
                abort_if((int) $actor->id === (int) $target->id || $target->role === 'owner', 403);
                $oldDenied = array_values($target->permissions_json['denied'] ?? []);
                $newDenied = array_values($data['denied']);
                $target->permissions_json = ['schema_version' => 1, 'denied' => $newDenied];
                if (array_diff($oldDenied, $newDenied) !== [] || array_diff($newDenied, $oldDenied) !== []) {
                    $this->activity->record($actor, (int) $tenant->id, 'staff.permissions_changed', ['name' => $target->name, 'old_denied' => $oldDenied, 'new_denied' => $newDenied], 'user', $target->id);
                }
            }
            $target->save();
            $this->audit($actor, $tenant, 'staff.updated', ['before' => $before, 'after' => ['role' => $role, 'is_active' => $active]], $target);
        }, 3);
    }

    /**
     * The owner corrects a staff member's address, never another owner's. An invitation still waiting goes to the
     * new address, and the link sent to the old one stops working.
     */
    private function correctEmail(User $actor, Tenant $tenant, User $target, ?string $email): void
    {
        if ($email === null || $email === strtolower((string) $target->email)) {
            return;
        }
        abort_if($target->role === 'owner' || (int) $actor->id === (int) $target->id, 403);
        if (User::query()->whereKeyNot($target->id)->whereRaw('LOWER(email) = ?', [$email])->exists()) {
            throw ValidationException::withMessages(['email' => 'adminui.email_taken']);
        }
        $old = $target->email;
        $target->email = $email;
        $target->save();
        $invitation = DB::table('staff_invitations')->where('tenant_id', $tenant->id)->where('user_id', $target->id)->lockForUpdate()->first();
        if ($invitation && $invitation->status === 'pending') {
            DB::table('staff_invitations')->where('id', $invitation->id)->update(['email' => $email, 'created_by' => $actor->id, 'expires_at' => self::linkExpiry($target->role), 'updated_at' => now()]);
            DB::afterCommit(fn () => $this->links->sendInvitation($invitation->id));
        }
        $this->activity->record($actor, (int) $tenant->id, 'staff.email_changed', ['name' => $target->name, 'old' => $old, 'new' => $email], 'user', $target->id);
    }

    /**
     * Applies what the owner set on the "What can they do" screen. A new job starts from that job again.
     *
     * @param  array<string, string>  $switches
     */
    private function setRights(User $actor, Tenant $tenant, User $target, array $switches, bool $newJob): void
    {
        abort_unless($this->access->allows($actor, 'staff.roles.manage', $target), 403);
        abort_if((int) $actor->id === (int) $target->id || $target->role === 'owner', 403);
        $old = $target->permissions_json;
        $changes = AccessSwitches::changes($newJob ? null : $old) ?? ['added' => [], 'removed' => []];
        $new = AccessSwitches::set($target->role, $changes, $switches);
        $was = AccessSwitches::states($target->getOriginal('role'), AccessSwitches::changes($old) ?? ['added' => [], 'removed' => []]);
        $is = AccessSwitches::states($target->role, AccessSwitches::changes($new));
        $target->permissions_json = $new;
        if ($was !== $is) {
            $this->activity->record($actor, (int) $tenant->id, 'staff.permissions_changed', ['name' => $target->name, 'switches' => array_diff_assoc($is, $was)], 'user', $target->id);
        }
    }

    /** Switches one optional part of the shop on or off. */
    public function tool(User $actor, Tenant $tenant, string $tool, bool $on): void
    {
        DB::transaction(function () use ($actor, $tenant, $tool, $on): void {
            $tenant = Tenant::query()->whereKey($tenant->id)->lockForUpdate()->firstOrFail();
            User::query()->whereKey($actor->id)->lockForUpdate()->firstOrFail();
            abort_unless($this->access->allows($actor, 'shop.settings.update', $tenant), 403);
            if ($tool === 'cash' && $on && ! OptionalTools::on($tenant, 'cash')) {
                // The boxes nobody was counting are shut, so that counting starts from a real count.
                app(RetailLedger::class)->closeUncounted((int) $actor->id);
            }
            $off = array_diff($tenant->tools_off ?? [], [$tool]);
            if (! $on) {
                $off[] = $tool;
            }
            $tenant->tools_off = array_values(array_intersect(OptionalTools::KEYS, $off));
            $tenant->save();
        });
    }

    /** @param array<string, mixed> $data */
    public function settings(User $actor, Tenant $tenant, array $data): void
    {
        DB::transaction(function () use ($actor, $tenant, $data): void {
            $tenant = Tenant::query()->whereKey($tenant->id)->lockForUpdate()->firstOrFail();
            User::query()->whereKey($actor->id)->lockForUpdate()->firstOrFail();
            abort_unless($this->access->allows($actor, 'shop.settings.update', $tenant), 403);
            if (array_key_exists('is_public_in_directory', $data) || array_key_exists('publish_working_hours', $data) || array_key_exists('confirm_public_contact', $data)) {
                abort_unless($this->access->allows($actor, 'shop.publish', $tenant), 403);
            }
            $safe = array_intersect_key($data, array_flip(['name', 'description', 'email', 'phone', 'address', 'city', 'area', 'map_location', 'working_hours', 'open_times', 'publish_working_hours', 'is_public_in_directory', 'category', 'tax_mode', 'tax_inclusive']));
            if (isset($safe['map_location'])) {
                $safe['map_location'] = MapLocation::read($safe['map_location']);
            }
            $tax = fn (): array => ['mode' => (string) $tenant->tax_mode, 'included' => (bool) $tenant->tax_inclusive];
            $oldTax = $tax();
            $tenant->fill($safe);
            if ($tax() !== $oldTax) {
                $this->activity->record($actor, (int) $tenant->id, 'shop.tax_changed', ['old' => $oldTax, 'new' => $tax()], 'tenant', $tenant->id);
            }
            if (array_key_exists('confirm_public_contact', $data) || $tenant->isDirty(['phone', 'email'])) {
                $confirmed = (bool) ($data['confirm_public_contact'] ?? false);
                $safe['confirm_public_contact'] = $confirmed;
                if ($confirmed) {
                    DB::table('public_shop_contacts')->updateOrInsert(['tenant_id' => $tenant->id], ['fingerprint' => $tenant->contactHash()]);
                } else {
                    DB::table('public_shop_contacts')->where('tenant_id', $tenant->id)->delete();
                }
            }
            $tenant->save();
            $this->audit($actor, $tenant, 'shop.settings', ['fields' => array_keys($safe)]);
        }, 3);
    }

    /** @param array<string, mixed> $details */
    public function audit(User $actor, ?Tenant $tenant, string $event, array $details = [], ?User $subject = null): void
    {
        DB::table('administration_events')->insert(['tenant_id' => $tenant?->id, 'actor_id' => $actor->id, 'subject_user_id' => $subject?->id, 'event' => $event, 'details' => json_encode($details, JSON_THROW_ON_ERROR), 'created_at' => now()]);
    }
}
