<?php

namespace App\Services;

use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\User;
use App\Support\Capabilities;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/** The free first month and the payments the site admin records. Each one moves the shop's end date. */
class ShopBilling
{
    /** Months paid for => days added. */
    public const LENGTHS = [1 => 30, 3 => 90, 12 => 365];

    public const FREE_DAYS = 30;

    public function __construct(private ShopAdministration $admin, private Capabilities $access) {}

    /** Time still left is added to; a plan that ran out, or never had an end, counts from today. */
    public function endAfter(Tenant $tenant, int $days): CarbonImmutable
    {
        $end = $tenant->assignment_ends_at?->toImmutable();

        return ($end !== null && $end->isFuture() ? $end : CarbonImmutable::now())->addDays($days);
    }

    public function freeUsed(?int $tenant, ?string $phone): bool
    {
        return DB::table('shop_payments')->where(fn ($query) => $query->where('free_tenant_id', $tenant ?? 0)->when($phone !== null, fn ($other) => $other->orWhere('free_phone', $phone)))->exists();
    }

    public function inFreeMonth(Tenant $tenant): bool
    {
        return $tenant->assignment_ends_at?->isFuture() === true
            && DB::table('shop_payments')->where('tenant_id', $tenant->id)->latest('id')->value('kind') === 'free';
    }

    /** Call inside a transaction that holds the shop. */
    public function freeMonth(User $actor, Tenant $tenant, SubscriptionPlan $plan, string $phone): void
    {
        abort_unless($this->access->allows($actor, 'platform.plans.manage'), 403);
        if ($this->freeUsed((int) $tenant->id, $phone)) {
            throw ValidationException::withMessages(['phone' => 'adminui.free_used']);
        }
        $end = $this->endAfter($tenant, self::FREE_DAYS);
        $this->record($actor, $tenant, $plan, ['kind' => 'free', 'months' => 1, 'amount_minor' => 0, 'free_tenant_id' => $tenant->id, 'free_phone' => $phone, 'operation_key' => (string) Str::uuid()], $end);
    }

    /** @param array{plan_id: int, months: int, amount_minor: int, method: string, note: ?string, operation_key: string, confirm_first_end?: bool} $data */
    public function pay(User $actor, Tenant $tenant, array $data): void
    {
        DB::transaction(function () use ($actor, $tenant, $data): void {
            $tenant = Tenant::query()->whereKey($tenant->id)->lockForUpdate()->firstOrFail();
            abort_unless($this->access->allows($actor, 'platform.plans.manage'), 403);
            // The same button pressed twice records one payment.
            if (DB::table('shop_payments')->where('operation_key', $data['operation_key'])->exists()) {
                return;
            }
            $plan = SubscriptionPlan::query()->whereKey($data['plan_id'])->lockForUpdate()->firstOrFail();
            abort_unless($plan->isOffered(), 409, 'adminui.plan_required');
            // A shop with no end date never expires. A payment gives it one, so the admin has to agree to that.
            if ($tenant->plan_id !== null && $tenant->assignment_ends_at === null && ! ($data['confirm_first_end'] ?? false)) {
                throw ValidationException::withMessages(['confirm_first_end' => 'adminui.confirm_first_end']);
            }
            $this->record($actor, $tenant, $plan, ['kind' => 'paid', 'months' => $data['months'], 'amount_minor' => $data['amount_minor'], 'method' => $data['method'], 'note' => $data['note'], 'operation_key' => $data['operation_key']],
                $this->endAfter($tenant, self::LENGTHS[$data['months']]));
        }, 3);
    }

    /** @param array<string, mixed> $row */
    private function record(User $actor, Tenant $tenant, SubscriptionPlan $plan, array $row, CarbonImmutable $end): void
    {
        $previous = $tenant->assignment_ends_at;
        $this->admin->assign($actor, $tenant, $plan, $end->utc()->toDateTimeString());
        DB::table('shop_payments')->insert($row + ['tenant_id' => $tenant->id, 'plan_id' => $plan->id, 'actor_id' => $actor->id, 'previous_ends_at' => $previous, 'ends_at' => $end->utc()->toDateTimeString(), 'created_at' => now()]);
    }
}
