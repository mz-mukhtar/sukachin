<?php

namespace App\Support;

use App\Models\Tenant;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;

class Capabilities
{
    public const ROLES = [
        'shop.view' => ['super_admin', 'owner', 'manager', 'cashier', 'storekeeper', 'accountant'],
        'shop.settings.update' => ['owner'],
        'shop.publish' => ['owner'],
        'staff.view' => ['owner', 'manager'],
        'staff.manage' => ['owner'],
        'staff.roles.manage' => ['owner'],
        'catalog.view' => ['owner', 'manager', 'cashier', 'storekeeper', 'accountant'],
        'catalog.manage' => ['owner', 'manager'],
        'catalog.publish' => ['owner', 'manager'],
        'catalog.import' => ['owner', 'manager'],
        'costs.view' => ['owner', 'manager', 'storekeeper', 'accountant'],
        'suppliers.view' => ['owner', 'manager', 'storekeeper', 'accountant'],
        'suppliers.manage' => ['owner', 'manager', 'storekeeper'],
        'inventory.view' => ['owner', 'manager', 'cashier', 'storekeeper', 'accountant'],
        'inventory.receive' => ['owner', 'manager', 'storekeeper'],
        'inventory.adjust.propose' => ['owner', 'manager', 'storekeeper'],
        'inventory.adjust.approve' => ['owner', 'manager'],
        'inventory.correct' => ['owner'],
        'costs.correct' => ['owner'],
        'sales.create' => ['owner', 'manager', 'cashier'],
        'sales.view' => ['owner', 'manager', 'cashier', 'accountant'],
        'sales.history' => ['owner', 'manager', 'cashier', 'accountant'],
        'sales.override' => ['owner', 'manager'],
        'sales.below_cost' => ['owner'],
        'sales.refund' => ['owner', 'manager'],
        'sales.delegated_refund' => [],
        'returns.finish' => ['owner'],
        'cash.session.open_close' => ['owner', 'manager', 'cashier'],
        'cash.entries.view' => ['owner', 'manager', 'cashier', 'accountant'],
        'cash.tills.manage' => ['owner'],
        'cash.move' => ['owner', 'manager'],
        'cash.review' => ['owner', 'accountant'],
        'payments.check' => ['owner'],
        'money.owner_take' => ['owner'],
        'inventory.shortage' => ['owner'],
        'activity.view' => ['owner'],
        'customers.view' => ['owner', 'manager', 'cashier', 'accountant'],
        'customers.manage' => ['owner', 'manager', 'cashier', 'accountant'],
        'customers.export' => ['owner', 'accountant'],
        'expenses.view' => ['owner', 'manager', 'accountant'],
        'expenses.record' => ['owner', 'manager', 'accountant'],
        'expenses.reverse' => ['owner', 'accountant'],
        'reports.sales' => ['owner', 'manager', 'accountant'],
        'reports.financial' => ['owner', 'accountant'],
        'reports.inventory' => ['owner', 'manager', 'storekeeper', 'accountant'],
        'reports.export' => ['owner', 'manager', 'accountant'],
        'plans.view_assignment' => ['super_admin', 'owner'],
        'platform.tenants.manage' => ['super_admin'],
        'platform.plans.manage' => ['super_admin'],
        'platform.config.manage' => ['super_admin'],
        'platform.audit.view' => ['super_admin'],
    ];

    private const OWN = [
        'sales.view' => ['cashier'],
        'sales.history' => ['cashier'],
        'cash.session.open_close' => ['cashier'],
        'cash.entries.view' => ['cashier'],
    ];

    public function __construct(private TenantContext $context, private PlanEligibility $plans) {}

    /**
     * A cashier sees only their own sales and box. So does anyone who was only switched on to sell.
     *
     * @param  array{added: list<string>, removed: list<string>}  $changes
     */
    private function ownOnly(string $job, array $changes, string $capability): bool
    {
        if (in_array($job, self::OWN[$capability] ?? [], true)) {
            return true;
        }
        if (in_array($job, self::ROLES[$capability], true)) {
            return false;
        }

        return $capability === 'cash.session.open_close'
            || (in_array($capability, ['sales.view', 'cash.entries.view'], true) && ! AccessSwitches::gives($job, $changes, 'sales.history'));
    }

    /** @return list<string> the shop rights a job has by itself */
    public static function roleList(string $job): array
    {
        return array_values(array_keys(array_filter(self::ROLES, fn (array $jobs, string $capability): bool => ! str_starts_with($capability, 'platform.') && in_array($job, $jobs, true), ARRAY_FILTER_USE_BOTH)));
    }

    public function platform(User $actor): bool
    {
        $user = User::query()->when(DB::transactionLevel() > 0, fn (Builder $query) => $query->lockForUpdate())->find($actor->id);

        return $user && $user->is_active && $user->hasVerifiedEmail() && $user->role === 'super_admin'
            && $user->tenant_id === null && $user->is_platform_admin;
    }

    /** Whether an ended plan is the only thing that stops this person in their own shop. */
    public function stoppedByEndedPlan(User $actor, string $capability): bool
    {
        $changes = AccessSwitches::changes($actor->permissions_json);
        $tenant = $actor->tenant;

        return $changes !== null && AccessSwitches::gives((string) $actor->role, $changes, $capability)
            && $tenant && $tenant->status === 'active' && $this->plans->valid($tenant, true) && $this->plans->expired($tenant);
    }

    public function allows(User $actor, string $capability, ?Model $resource = null, bool $reconcileCash = false): bool
    {
        $user = User::query()->when(DB::transactionLevel() > 0, fn (Builder $query) => $query->lockForUpdate())->find($actor->id);
        if (! $user || ! $user->is_active || ! $user->hasVerifiedEmail() || ! isset(self::ROLES[$capability])) {
            return false;
        }
        if (str_starts_with($capability, 'platform.')) {
            return $this->platform($user);
        }
        if ($capability === 'plans.view_assignment' && $this->platform($user)) {
            return true;
        }
        // The job, then what the owner added or removed for this person. An unreadable record allows nothing.
        $changes = AccessSwitches::changes($user->permissions_json);
        if ($user->role === 'super_admin' || $changes === null || ! AccessSwitches::gives((string) $user->role, $changes, $capability)
            || $user->tenant_id === null || $this->context->get() !== (int) $user->tenant_id) {
            return false;
        }
        $tenant = Tenant::query()->when(DB::transactionLevel() > 0, fn (Builder $query) => $query->lockForUpdate())->find($user->tenant_id);
        if (! $tenant || $tenant->status !== 'active' || ! $this->plans->valid($tenant, true)) {
            return false;
        }
        if ($resource !== null) {
            $tenantId = $resource instanceof Tenant ? $resource->id : $resource->getAttribute('tenant_id');
            if ((int) $tenantId !== (int) $tenant->id) {
                return false;
            }
        }
        if ($this->ownOnly((string) $user->role, $changes, $capability)
            && ($resource === null || (int) ($resource->getAttribute('user_id') ?? $resource->getAttribute('cashier_id')) !== (int) $user->id)) {
            return false;
        }
        if ($this->plans->expired($tenant)) {
            if ($reconcileCash && in_array($capability, ['sales.refund', 'sales.delegated_refund', 'returns.finish'], true)) {
                return ($tenant->plan_snapshot_json['features']['walk_in_pos'] ?? false) === true;
            }
            if ($reconcileCash && in_array($capability, ['cash.session.open_close', 'cash.entries.view', 'cash.review', 'payments.check'], true)) {
                return true;
            }

            return in_array($user->role, ['owner', 'accountant'], true)
                && (in_array($capability, ['costs.view', 'customers.export', 'shop.view', 'staff.view', 'catalog.view', 'suppliers.view', 'inventory.view', 'sales.view', 'sales.history', 'customers.view', 'expenses.view', 'cash.entries.view', 'plans.view_assignment', 'activity.view'], true)
                || str_starts_with($capability, 'reports.'));
        }
        $feature = match (true) {
            $capability === 'reports.export' => 'report_files',
            str_starts_with($capability, 'customers.') => 'customer_list',
            $capability === 'catalog.import' => 'bulk_import',
            $capability === 'shop.publish' || $capability === 'catalog.publish' => 'live_showcase',
            str_starts_with($capability, 'sales.') || str_starts_with($capability, 'cash.') || str_starts_with($capability, 'payments.') || str_starts_with($capability, 'money.') || $capability === 'reports.sales' => 'walk_in_pos',
            str_starts_with($capability, 'inventory.') && $capability !== 'inventory.view', $capability === 'reports.inventory' => 'inventory_batches',
            str_starts_with($capability, 'expenses.') || $capability === 'reports.financial' => 'expenses',
            default => null,
        };

        return $feature === null || $this->plans->feature($tenant, $feature);
    }
}
