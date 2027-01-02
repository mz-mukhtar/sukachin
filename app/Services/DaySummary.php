<?php

namespace App\Services;

use App\Models\Tenant;
use App\Models\User;
use App\Support\OpeningHours;
use App\Support\OptionalTools;
use App\Support\PlanEligibility;
use App\Support\TenantContext;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/** "Today in short": what was sold, what needs looking at, sent to the owner once each evening. */
class DaySummary
{
    /** Without opening hours, the day is taken to end here. */
    private const USUAL_CLOSING = '21:00';

    /** A box closed to hand over to the next seller is opened again within this long. */
    private const WAIT_AFTER_CLOSING = 15;

    public function __construct(private OwnerReports $reports, private InventoryQuery $stock, private Keeps $keeps, private PhoneMessages $messages, private PlanEligibility $plans, private TenantContext $context) {}

    /**
     * The figures for one day, the same ones the reports show. Call with the owner's shop selected.
     *
     * @return array<string, mixed>
     */
    public function figures(User $owner, string $date): array
    {
        $totals = fn (string $day): array => $this->reports->data($owner, $this->reports->snapshot($owner, ['from' => $day, 'to' => $day]))['totals'];
        $today = $totals($date);
        $before = $totals(CarbonImmutable::parse($date)->subDay()->toDateString());
        $period = $this->reports->period(['from' => $date]);
        $tenant = (int) $owner->tenant_id;
        $missing = DB::table('cash_sessions')->join('users', 'users.id', '=', 'cash_sessions.user_id')->where('cash_sessions.tenant_id', $tenant)
            ->where('closed_at', '>=', $period['start'])->where('closed_at', '<', $period['end'])->where('variance_minor', '<', 0)
            ->orderBy('cash_sessions.id')->get(['users.name', 'variance_minor', 'counted_minor']);
        $low = $this->stock->lowStockIds()->get()->pluck('id');

        return [
            'date' => $date,
            'sold_minor' => (int) ($today['after_refunds'] ?? 0),
            'difference_minor' => (int) ($today['after_refunds'] ?? 0) - (int) ($before['after_refunds'] ?? 0),
            'profit_minor' => $today['after_expenses'] ?? $today['gross_profit'] ?? null,
            'taken' => OwnerReports::takenFromSales($today),
            'missing_minor' => -(int) $missing->sum('variance_minor'),
            'missing' => $missing->map(fn (object $row): array => ['name' => $row->name, 'missing_minor' => -(int) $row->variance_minor, 'counted_minor' => (int) $row->counted_minor])->all(),
            'check' => DB::table('sale_payments')->where('tenant_id', $tenant)->whereIn('status', ['unchecked', 'problem'])->count(),
            'low' => $low->count(),
            'low_first' => $low->isEmpty() ? null : DB::table('products')->where('tenant_id', $tenant)->where('id', $low->first())->value('name'),
            'kept' => $this->keeps->count($tenant),
            'open' => OptionalTools::on(Tenant::query()->find($tenant), 'cash') && DB::table('cash_sessions')->where('tenant_id', $tenant)->whereNull('closed_at')->exists(),
        ];
    }

    /** Sends the summaries that are due: after the last box is closed, or at closing time if nobody closed it. */
    public function sendDue(): void
    {
        $now = CarbonImmutable::now(OwnerReports::ZONE);
        $owners = User::query()->where('role', 'owner')->where('is_active', true)->where('evening_summary', true)
            ->whereIn('id', DB::table('push_subscriptions')->select('user_id'))->get();
        foreach ($owners->groupBy('tenant_id') as $tenant => $people) {
            $shop = Tenant::query()->find($tenant);
            if (! $shop || $shop->status !== 'active' && $shop->status?->value !== 'active' || ! $this->plans->valid($shop)) {
                continue;
            }
            foreach ([$now->subDay(), $now] as $day) {
                $date = $day->toDateString();
                if (($shop->summary_day !== null && substr((string) $shop->summary_day, 0, 10) >= $date) || ! $this->due($shop, $day, $now)) {
                    continue;
                }
                // Marked first, so a second run of the job does not send it again.
                DB::table('tenants')->where('id', $shop->id)->update(['summary_day' => $date]);
                $figures = $this->context->runForUser($people->first(), fn (): array => $this->figures($people->first(), $date));
                $this->messages->queue($people->pluck('id')->all(), 'summary', array_intersect_key($figures, array_flip(['sold_minor', 'profit_minor', 'missing_minor', 'check', 'low', 'open'])),
                    '/shop/summary?date='.$date, 'summary:'.$shop->id.':'.$date);
            }
        }
    }

    private function due(Tenant $shop, CarbonImmutable $day, CarbonImmutable $now): bool
    {
        $start = $day->startOfDay()->utc()->toDateTimeString();
        $end = $day->startOfDay()->addDay()->utc()->toDateTimeString();
        $boxes = DB::table('cash_sessions')->where('tenant_id', $shop->id);
        $shut = (clone $boxes)->where('closed_at', '>=', $start)->where('closed_at', '<', $end);
        // Only a box somebody counted ends the day. One the app closed itself, when counting was switched on, does not.
        $closed = (clone $shut)->whereNotNull('counted_minor')->max('closed_at');
        $used = (clone $shut)->exists() || (clone $boxes)->where('opened_at', '>=', $start)->where('opened_at', '<', $end)->exists()
            || DB::table('sales')->where('tenant_id', $shop->id)->where('sold_at', '>=', $start)->where('sold_at', '<', $end)->exists();
        if (! $used) {
            return false;
        }
        if ($closed !== null && ! (clone $boxes)->whereNull('closed_at')->exists() && CarbonImmutable::parse($closed, 'UTC')->addMinutes(self::WAIT_AFTER_CLOSING) <= $now) {
            return true;
        }

        return $now >= $this->closing($shop, $day);
    }

    /** When the shop closes on that day; after midnight for a shop that stays open late. */
    private function closing(Tenant $shop, CarbonImmutable $day): CarbonImmutable
    {
        $hours = $shop->open_times[OpeningHours::DAYS[$day->dayOfWeekIso - 1]] ?? null;
        $closing = $day->setTimeFromTimeString($hours['to'] ?? self::USUAL_CLOSING);

        return $hours && $hours['to'] <= $hours['from'] ? $closing->addDay() : $closing;
    }
}
