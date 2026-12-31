<?php

namespace Tests\Feature;

use App\Models\Tenant;
use App\Models\User;
use App\Services\PeriodReport;
use App\Support\EthiopianCalendar;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Concerns\BuildsPayments;
use Tests\TestCase;

class CalendarAndReportsTest extends TestCase
{
    use BuildsPayments, LazilyRefreshDatabase;

    /** @return list<array{string, int, int, int}> */
    public static function days(): array
    {
        return [
            'new year' => ['2026-09-11', 2019, 1, 1],
            'the day before new year is Pagume' => ['2026-09-10', 2018, 13, 5],
            'first day of Pagume' => ['2026-09-06', 2018, 13, 1],
            'last day of Nehase' => ['2026-09-05', 2018, 12, 30],
            'sixth day of Pagume, before a Gregorian leap year' => ['2027-09-11', 2019, 13, 6],
            'new year after it, a day later than usual' => ['2027-09-12', 2020, 1, 1],
            'an earlier leap' => ['2023-09-11', 2015, 13, 6],
            'today' => ['2026-12-31', 2019, 4, 22],
        ];
    }

    #[DataProvider('days')]
    public function test_the_ethiopian_date_of_a_day_and_back(string $gregorian, int $year, int $month, int $day): void
    {
        $this->assertSame([$year, $month, $day], EthiopianCalendar::fromDate(CarbonImmutable::parse($gregorian)));
        $this->assertSame($gregorian, EthiopianCalendar::toDate($year, $month, $day)->toDateString());
    }

    public function test_every_day_of_ten_years_comes_back_to_itself_and_follows_the_day_before(): void
    {
        $previous = null;
        for ($date = CarbonImmutable::parse('2020-01-01'); $date->year < 2030; $date = $date->addDay()) {
            [$year, $month, $day] = EthiopianCalendar::fromDate($date);
            $this->assertSame($date->toDateString(), EthiopianCalendar::toDate($year, $month, $day)->toDateString());
            if ($previous !== null) {
                [$lastYear, $lastMonth, $lastDay] = $previous;
                $this->assertTrue(($year === $lastYear && $month === $lastMonth && $day === $lastDay + 1) || ($day === 1 && ($month === $lastMonth + 1 || ($month === 1 && $lastMonth === 13 && $year === $lastYear + 1))), $date->toDateString());
            }
            $previous = [$year, $month, $day];
        }
    }

    /** @return list<array{string, string, string, string, string, string}> */
    public static function periods(): array
    {
        return [
            // kind, today, from, to, the time before: from and to
            'week starts Monday' => ['week', '2026-12-31', '2026-12-28', '2026-12-31', '2026-12-21', '2026-12-27'],
            'month is Tahsas' => ['month', '2026-12-31', '2026-12-10', '2026-12-31', '2026-11-10', '2026-12-09'],
            'three months' => ['quarter', '2026-12-31', '2026-10-11', '2026-12-31', '2026-07-08', '2026-10-10'],
            'year from 1 Meskerem' => ['year', '2026-12-31', '2026-09-11', '2026-12-31', '2025-09-11', '2026-09-10'],
            'Pagume counts with Nehase' => ['month', '2026-09-08', '2026-08-07', '2026-09-08', '2026-07-08', '2026-08-06'],
            'the month before Meskerem takes Pagume with it' => ['month', '2026-09-12', '2026-09-11', '2026-09-12', '2026-08-07', '2026-09-10'],
            'new year starts the year again' => ['year', '2026-09-11', '2026-09-11', '2026-09-11', '2025-09-11', '2026-09-10'],
            'the last day of Pagume ends the old year' => ['year', '2027-09-11', '2026-09-11', '2027-09-11', '2025-09-11', '2026-09-10'],
        ];
    }

    #[DataProvider('periods')]
    public function test_report_periods_follow_the_ethiopian_calendar(string $kind, string $today, string $from, string $to, string $beforeFrom, string $beforeTo): void
    {
        $range = app(PeriodReport::class)->range($kind, 'ethiopian', CarbonImmutable::parse($today, 'Africa/Addis_Ababa'));

        $this->assertSame([$from, $to, $beforeFrom, $beforeTo], array_map(fn (CarbonImmutable $date): string => $date->toDateString(), array_values($range)));
    }

    public function test_the_year_starts_on_meskerem_with_either_calendar_and_a_month_follows_the_one_chosen(): void
    {
        $range = fn (string $kind): string => app(PeriodReport::class)->range($kind, 'gregorian', CarbonImmutable::parse('2026-12-31', 'Africa/Addis_Ababa'))['from']->toDateString();

        $this->assertSame(['2026-12-01', '2026-10-01', '2026-09-11'], [$range('month'), $range('quarter'), $range('year')]);
    }

    public function test_reports_open_on_today_with_best_sellers_how_people_paid_and_what_was_spent(): void
    {
        $this->travelTo('2027-01-07 09:00:00');
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $session = $this->open($owner, $owner);
        $this->pay($session, $item, 'cash', '2');
        $this->pay($session, $item, 'telebirr');
        $this->act('expenses', ['title' => 'Transport', 'reason' => 'Taxi', 'amount' => '30', 'date' => '2027-01-07', 'source' => 'other'])->assertOk();

        $this->get('/shop/reports')->assertInertia(fn (Assert $page) => $page->where('summary.kind', 'today')->where('summary.sold_minor', 30000)->where('summary.difference_minor', 30000)
            ->where('summary.paid.cash', 20000)->where('summary.paid.telebirr', 10000)->where('summary.expenses_minor', 3000)->where('summary.expenses.0.title', 'Transport')
            ->where('summary.best.0.name', $item->name)->where('summary.best.0.quantity', '3')->where('summary.best.0.total_minor', 30000)->where('long', true));
        foreach (PeriodReport::KINDS as $kind) {
            $this->get('/shop/reports?period='.$kind)->assertOk()->assertInertia(fn (Assert $page) => $page->where('summary.kind', $kind)->where('summary.sold_minor', 30000));
        }
        $this->withUnencryptedCookie('calendar', 'gregorian')->get('/shop/reports?period=month')->assertInertia(fn (Assert $page) => $page->where('summary.from', '2027-01-01T00:00:00+03:00'));
        // Chosen dates still give the detailed figures on their own.
        $this->get('/shop/reports?from=2027-01-07')->assertInertia(fn (Assert $page) => $page->where('summary', null)->where('totals.gross', 30000));
    }

    public function test_basic_stops_at_a_month(): void
    {
        $owner = User::factory()->owner()->create();
        $shop = Tenant::find($owner->tenant_id);
        $snapshot = $shop->plan_snapshot_json;
        $snapshot['features']['long_reports'] = false;
        $shop->forceFill(['plan_snapshot_json' => $snapshot])->save();
        $this->loginAs($owner);

        $this->get('/shop/reports?period=month')->assertOk()->assertInertia(fn (Assert $page) => $page->where('long', false));
        $this->get('/shop/reports?period=quarter')->assertStatus(422);
        $this->get('/shop/reports?period=year')->assertStatus(422);
    }
}
