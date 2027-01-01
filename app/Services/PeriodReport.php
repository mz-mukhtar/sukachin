<?php

namespace App\Services;

use App\Models\User;
use App\Support\EthiopianCalendar;
use App\Support\Exact;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Today, this week, this month, three months or this year, with how it compares to the time before, best sellers,
 * how people paid and what was spent. Weeks start on Monday and the year on 1 Meskerem. Totals come from the same
 * figures as the detailed report, so the two always agree.
 */
class PeriodReport
{
    public const KINDS = ['today', 'week', 'month', 'quarter', 'year'];

    /** More than a month, which Basic does not include. */
    public const LONG = ['quarter', 'year'];

    public function __construct(private OwnerReports $reports, private RetailLedger $ledger) {}

    /**
     * Pagume, the few days after Nehase, is counted with Nehase, so "last month" is never only five days.
     *
     * @return array{from: CarbonImmutable, to: CarbonImmutable, before_from: CarbonImmutable, before_to: CarbonImmutable}
     */
    public function range(string $kind, string $calendar, CarbonImmutable $today): array
    {
        $today = $today->startOfDay();
        [$year, $month] = EthiopianCalendar::fromDate($today);
        $start = function (int $back) use ($calendar, $today, $year, $month): CarbonImmutable {
            if ($calendar === 'gregorian') {
                return $today->startOfMonth()->subMonthsNoOverflow($back);
            }
            $count = $year * 12 + min($month, 12) - 1 - $back;

            return EthiopianCalendar::toDate(intdiv($count, 12), $count % 12 + 1, 1, $today->timezoneName);
        };
        [$from, $before] = match ($kind) {
            'today' => [$today, $today->subDay()],
            'week' => [$today->startOfWeek(CarbonImmutable::MONDAY), $today->startOfWeek(CarbonImmutable::MONDAY)->subWeek()],
            'month' => [$start(0), $start(1)],
            'quarter' => [$start(2), $start(5)],
            default => [EthiopianCalendar::toDate($year, 1, 1, $today->timezoneName), EthiopianCalendar::toDate($year - 1, 1, 1, $today->timezoneName)],
        };

        return ['from' => $from, 'to' => $today, 'before_from' => $before, 'before_to' => $from->subDay()];
    }

    /** @return array<string, mixed> */
    public function build(User $actor, string $kind, string $calendar): array
    {
        $range = $this->range($kind, $calendar, CarbonImmutable::now(OwnerReports::ZONE));
        $read = fn (CarbonImmutable $from, CarbonImmutable $to): array => [$period = $this->reports->snapshot($actor, ['from' => $from->toDateString(), 'to' => $to->toDateString()]), $this->reports->data($actor, $period)['totals']];
        [$period, $totals] = $read($range['from'], $range['to']);
        [, $before] = $read($range['before_from'], $range['before_to']);
        $sales = isset($totals['after_refunds']);

        return [
            'kind' => $kind, 'from' => $range['from']->toIso8601String(), 'to' => $range['to']->toIso8601String(),
            'sold_minor' => $sales ? (int) $totals['after_refunds'] : null,
            'difference_minor' => $sales ? (int) $totals['after_refunds'] - (int) ($before['after_refunds'] ?? 0) : null,
            'profit_minor' => $totals['after_expenses'] ?? $totals['gross_profit'] ?? null,
            'cost_minor' => $totals['net_cogs'] ?? null,
            'expenses_minor' => $totals['expenses'] ?? null,
            // Cost and expenses have their own lines above; these are the rest of what lowers the profit.
            'taken' => array_values(array_filter(OwnerReports::takenFromSales($totals), fn (array $line): bool => ! in_array($line['key'], ['net_cogs', 'expenses'], true))),
            'paid' => $sales ? ['cash' => (int) $totals['sales_cash'], 'telebirr' => (int) $totals['sales_telebirr'], 'bank' => (int) $totals['sales_bank']] : null,
            'bars' => $sales ? $this->bars($kind, $calendar, $range, $period) : null,
            'best' => $sales ? $this->best($period) : null,
            'expenses' => isset($totals['expenses']) ? $this->expenses($period) : null,
        ];
    }

    private function sold(array $period): Builder
    {
        return $this->ledger->table('sales')->where('policy_version', Exact::POLICY)->where('sold_at', '>=', $period['start'])->where('sold_at', '<', $period['end']);
    }

    /**
     * The chart: by time of day, by day, by week of the month, or by month.
     *
     * @return list<array{from: string, hours: ?string, amount_minor: int}>
     */
    private function bars(string $kind, string $calendar, array $range, array $period): array
    {
        // Hours are the finest step needed; Addis Ababa is three hours ahead all year.
        $hours = $this->sold($period)->selectRaw('substr(sold_at, 1, 13) as hour, SUM(total_minor) as total')->groupBy(DB::raw('substr(sold_at, 1, 13)'))->pluck('total', 'hour')
            ->mapWithKeys(fn (mixed $total, string $hour): array => [CarbonImmutable::createFromFormat('Y-m-d H', $hour, 'UTC')->setTimezone(OwnerReports::ZONE)->format('Y-m-d H') => (int) $total]);
        if ($kind === 'today') {
            $bars = [];
            foreach ([[0, 9], [9, 12], [12, 15], [15, 18], [18, 24]] as [$from, $to]) {
                $bars[] = ['from' => $range['from']->toIso8601String(), 'hours' => $from.'–'.$to,
                    'amount_minor' => (int) $hours->filter(fn (int $total, string $hour): bool => (int) substr($hour, 11) >= $from && (int) substr($hour, 11) < $to)->sum()];
            }

            return $bars;
        }
        $starts = [];
        for ($day = $range['from']; $day <= $range['to']; $day = $day->addDay()) {
            $new = match ($kind) {
                'week' => true,
                'month' => (int) $range['from']->diffInDays($day) % 7 === 0,
                default => $starts === [] || ($calendar === 'gregorian' ? $day->day === 1 : EthiopianCalendar::fromDate($day)[2] === 1 && EthiopianCalendar::fromDate($day)[1] !== 13),
            };
            if ($new) {
                $starts[$day->format('Y-m-d')] = ['from' => $day->toIso8601String(), 'hours' => null, 'amount_minor' => 0];
            }
        }
        foreach ($hours as $hour => $total) {
            $key = collect(array_keys($starts))->last(fn (string $start): bool => $start <= substr($hour, 0, 10));
            if ($key !== null) {
                $starts[$key]['amount_minor'] += $total;
            }
        }

        return array_values($starts);
    }

    /** @return list<array{name: string, quantity: string, unit: string, total_minor: int}> */
    private function best(array $period): array
    {
        return $this->ledger->table('sale_lines')->whereIn('sale_id', $this->sold($period)->select('id'))
            ->selectRaw('product_id, MAX(description) as name, MAX(unit_snapshot) as unit, SUM(qty_milli) as quantity, SUM(line_total_minor) as total')
            ->groupBy('product_id')->orderByDesc('total')->orderBy('product_id')->limit(5)->get()
            ->map(fn (object $row): array => ['name' => $row->name, 'quantity' => Exact::quantityText((int) $row->quantity, $row->unit), 'unit' => $row->unit, 'total_minor' => (int) $row->total])->all();
    }

    /** @return list<array{title: string, amount_minor: int}> */
    private function expenses(array $period): array
    {
        return $this->ledger->table('expenses')->whereNotNull('policy_version')->whereBetween('expense_date', [$period['from'], $period['to']])
            ->selectRaw('title, SUM(CASE WHEN reversal_of IS NULL THEN amount_minor ELSE -amount_minor END) as total')->groupBy('title')->orderByDesc('total')->limit(8)->get()
            ->filter(fn (object $row): bool => (int) $row->total > 0)->map(fn (object $row): array => ['title' => $row->title, 'amount_minor' => (int) $row->total])->values()->all();
    }
}
