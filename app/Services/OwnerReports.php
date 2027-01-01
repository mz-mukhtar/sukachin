<?php

namespace App\Services;

use App\Models\User;
use App\Support\Exact;
use App\Support\PlanEligibility;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;

class OwnerReports
{
    public const ZONE = 'Africa/Addis_Ababa';

    public function __construct(private RetailLedger $ledger) {}

    public function period(array $input): array
    {
        $today = CarbonImmutable::now(self::ZONE)->toDateString();
        $dates = Validator::make(['from' => $input['from'] ?? $today, 'to' => $input['to'] ?? $input['from'] ?? $today], ['from' => 'required|date_format:Y-m-d', 'to' => 'required|date_format:Y-m-d|after_or_equal:from'])->validate();
        $first = CarbonImmutable::parse($dates['from'], self::ZONE)->startOfDay();
        $end = CarbonImmutable::parse($dates['to'], self::ZONE)->addDay()->startOfDay();
        abort_if($first->diffInDays($end) > 366, 422, 'retail.date_range');

        return $dates + ['start' => $first->utc()->toDateTimeString(), 'end' => $end->utc()->toDateTimeString()];
    }

    /** Retail postings for one tenant acquire the tenant lock before allocating an operation ID. */
    public function snapshot(User $actor, array $input): array
    {
        $period = $this->period($input);
        // Basic reads up to a month at a time.
        abort_if(! app(PlanEligibility::class)->has($actor->tenant, 'long_reports')
            && CarbonImmutable::parse($period['from'])->diffInDays(CarbonImmutable::parse($period['to'])) >= 31, 422, 'retail.longer_premium');
        abort_unless($this->ledger->access->allows($actor, 'reports.sales')
            || $this->ledger->access->allows($actor, 'reports.financial')
            || $this->ledger->access->allows($actor, 'reports.inventory'), 403);
        $token = $input['snapshot'] ?? null;
        if ($token !== null) {
            abort_unless(is_string($token) && strlen($token) <= 2048, 422);
            try {
                $boundary = json_decode(Crypt::decryptString($token), true, flags: JSON_THROW_ON_ERROR);
            } catch (DecryptException|\JsonException) {
                abort(422);
            }
            abort_unless($boundary['tenant'] === $actor->tenant_id && $boundary['actor'] === $actor->id, 403);
            abort_unless($boundary['from'] === $period['from'] && $boundary['to'] === $period['to'], 422);
        } else {
            $boundary = ['tenant' => $actor->tenant_id, 'actor' => $actor->id, 'from' => $period['from'], 'to' => $period['to'],
                'last' => (int) $this->ledger->table('tenant_operations')->max('id'), 'at' => now(self::ZONE)->format('Y-m-d H:i:s')];
            $token = Crypt::encryptString(json_encode($boundary, JSON_THROW_ON_ERROR));
        }

        return $period + ['last' => $boundary['last'], 'at' => $boundary['at'], 'snapshot' => $token];
    }

    public function results(array $period, string ...$kinds): Builder
    {
        return $this->ledger->table('tenant_operations')->whereIn('kind', $kinds)
            ->where('id', '<=', $period['last'])->select('result_id');
    }

    public function detail(Request $request, string $kind, int $id): ?array
    {
        if (! $request->has('snapshot')) {
            return null;
        }
        $period = $this->snapshot($request->user(), $request->query());
        $records = $this->data($request->user(), $period)['records'];
        abort_unless($records && $records->where('kind', $kind)->where('id', $id)->exists(), 404);

        return $period;
    }

    /**
     * What came off the money sold to leave the profit, line by line, so that a loss explains itself.
     *
     * @param  array<string, int>  $totals
     * @return list<array{key: string, minor: int}>
     */
    public static function takenFromSales(array $totals): array
    {
        if (! isset($totals['gross_profit'])) {
            return [];
        }
        $keys = ['net_tax', 'net_cogs'];
        if (isset($totals['after_expenses'])) {
            array_push($keys, 'expenses', 'stock_loss', 'money_lost', 'stock_difference', 'delivery_fix');
        }
        $taken = [];
        foreach ($keys as $key) {
            if (($totals[$key] ?? 0) !== 0) {
                $taken[] = ['key' => $key, 'minor' => (int) $totals[$key]];
            }
        }

        return $taken;
    }

    public function parameters(array $period): array
    {
        return array_intersect_key($period, array_flip(['from', 'to', 'snapshot']));
    }

    private function during(string $table, string $column, array $period): Builder
    {
        return $this->ledger->table($table)->where($column, '>=', $period['start'])->where($column, '<', $period['end']);
    }

    public function data(User $actor, array $period): array
    {
        $can = fn (string $cap): bool => $this->ledger->access->allows($actor, $cap);
        $sales = $can('reports.sales');
        $inventory = $can('reports.inventory');
        $finance = $can('reports.financial');
        $cost = $can('costs.view');
        abort_unless($sales || $inventory || $finance, 403);
        $totals = [];
        $units = [];
        $legacy = false;
        $records = null;
        if ($sales) {
            $all = $this->during('sales', 'sold_at', $period);
            $legacy = (clone $all)->whereNull('policy_version')->exists();
            $sold = $all->where('policy_version', Exact::POLICY)->whereIn('id', $this->results($period, 'sale.post'));
            // Refunds, and sales undone because the goods came back instead of the money.
            $takenBack = $this->ledger->table('payment_events')->whereNotNull('return_id')->where('operation_id', '<=', $period['last'])->select('return_id');
            $returned = $this->during('customer_returns', 'posted_at', $period)->where('status', 'posted')
                ->where(fn (Builder $query) => $query->whereIn('id', $this->results($period, 'returns.post'))->orWhereIn('id', $takenBack));
            $gross = (int) (clone $sold)->sum('total_minor');
            // Goods that came back without money ever arriving cancel the sale: nothing was paid out.
            $paidBack = (clone $returned)->where(fn (Builder $query) => $query->whereNull('money_returned')->orWhere('money_returned', true));
            $undone = (clone $returned)->where('money_returned', false);
            $refund = (int) (clone $paidBack)->sum('refund_minor');
            $cancelled = (int) (clone $undone)->sum('refund_minor');
            $tax = (int) (clone $sold)->sum('tax_amount_minor') - (int) (clone $returned)->sum('tax_minor');
            $net = $gross - $refund - $cancelled - $tax;
            $cash = $this->during('cash_entries', 'posted_at', $period)->where('operation_id', '<=', $period['last']);
            $closed = $this->during('cash_sessions', 'closed_at', $period)->whereIn('id', $this->results($period, 'cash.close'));
            $totals = ['gross' => $gross, 'refunds' => $refund, 'cancelled' => $cancelled, 'after_refunds' => $gross - $refund - $cancelled, 'net_tax' => $tax, 'net_sales' => $net, 'retained' => (int) (clone $cash)->where('kind', 'sale')->sum('amount_minor'),
                'cash_after_refunds' => (int) (clone $cash)->whereIn('kind', ['sale', 'refund'])->sum('amount_minor'), 'variance' => (int) (clone $closed)->sum('variance_minor')];
            foreach (['telebirr', 'bank'] as $method) {
                $totals['sales_'.$method] = (int) (clone $sold)->whereIn('id', $this->ledger->table('sale_payments')->where('method', $method)->select('sale_id'))->sum('total_minor');
            }
            $totals['sales_cash'] = $gross - $totals['sales_telebirr'] - $totals['sales_bank'];
            if ($cost) {
                $cogs = (int) (clone $sold)->sum('total_cogs_minor') - (int) (clone $returned)->sum('reversed_cogs_minor');
                $totals += ['net_cogs' => $cogs, 'gross_profit' => $net - $cogs];
                $bridge = (int) $this->ledger->table('sale_lines')->whereIn('sale_id', (clone $sold)->select('id'))->sum('rounding_bridge_cost4') - (int) (clone $returned)->sum('bridge_cost4');
                $totals['bridge_cost4'] = $bridge;
            }
            $records = (clone $sold)->selectRaw("id, reference_no AS label, sold_at AS moment, total_minor AS amount, 'sale' AS kind")
                ->unionAll($paidBack->selectRaw("id, NULL AS label, posted_at AS moment, -refund_minor AS amount, 'refund' AS kind"))
                ->unionAll($undone->selectRaw("id, NULL AS label, posted_at AS moment, -refund_minor AS amount, 'cancel' AS kind"))
                ->unionAll($closed->selectRaw("id, NULL AS label, closed_at AS moment, variance_minor AS amount, 'close' AS kind"));
        }
        if ($cost && ($inventory || $finance)) {
            $totals['stock_loss'] = (int) $this->during('stock_corrections', 'created_at', $period)->whereIn('id', $this->results($period, 'stock.correct'))->sum('loss_minor');
        }
        if ($cost || $finance) {
            // Taking a "lost" answer back cancels it on the day it is taken back; earlier days keep what they showed.
            $lost = $this->during('payment_events', 'created_at', $period)->where('operation_id', '<=', $period['last']);
            $totals['money_lost'] = (int) (clone $lost)->where('event', 'lost')->sum('amount_minor') - (int) (clone $lost)->where('event', 'undo_lost')->sum('amount_minor');
        }
        if ($cost && ($inventory || $finance)) {
            // What stock sold without internet really cost, once known, less the estimate it was posted with.
            $difference = (int) $this->ledger->table('stock_shortages')->where('status', 'taken')->whereIn('id', $this->results($period, 'stock.shortage'))->where('closed_at', '>=', $period['start'])->where('closed_at', '<', $period['end'])->sum('difference_cost4');
            $totals['stock_difference'] = intdiv($difference + ($difference >= 0 ? 50 : -50), 100);
            // A delivery price put right after some of it had gone counts on the day it was put right.
            $fixed = (int) $this->during('delivery_fixes', 'created_at', $period)->where('operation_id', '<=', $period['last'])->sum('difference_cost4');
            if ($fixed !== 0) {
                $totals['delivery_fix'] = intdiv($fixed + ($fixed >= 0 ? 50 : -50), 100);
            }
        }
        if ($finance) {
            $draws = $this->during('owner_draws', 'posted_at', $period)->whereIn('id', $this->results($period, 'money.owner', 'money.owner_reverse'));
            $totals['owner_took'] = (int) (clone $draws)->whereNull('reversal_of')->sum('amount_minor') - (int) (clone $draws)->whereNotNull('reversal_of')->sum('amount_minor');
            $expenses = $this->ledger->table('expenses')->whereBetween('expense_date', [$period['from'], $period['to']]);
            $legacy = $legacy || (clone $expenses)->whereNull('policy_version')->exists();
            $expenses->whereNotNull('policy_version')->whereIn('id', $this->results($period, 'expense.record', 'expense.reverse'));
            $netExpenses = (int) (clone $expenses)->whereNull('reversal_of')->sum('amount_minor') - (int) (clone $expenses)->whereNotNull('reversal_of')->sum('amount_minor');
            $totals['expenses'] = $netExpenses;
            if (isset($totals['gross_profit'])) {
                $totals['after_expenses'] = $totals['gross_profit'] - $netExpenses - ($totals['stock_loss'] ?? 0) - ($totals['money_lost'] ?? 0) - ($totals['stock_difference'] ?? 0) - ($totals['delivery_fix'] ?? 0);
            }
            $expenseRows = (clone $expenses)->selectRaw("id,title AS label,posted_at AS moment,CASE WHEN reversal_of IS NULL THEN amount_minor ELSE -amount_minor END AS amount,'expense' AS kind");
            $records = $records ? $records->unionAll($expenseRows) : $expenseRows;
        }
        if ($inventory) {
            $tenant = $this->ledger->context->requireId();
            $items = DB::table('inventory_batch_items as i')->join('inventory_batches as b', 'b.id', '=', 'i.batch_id')->where('i.tenant_id', $tenant)->whereColumn('b.tenant_id', 'i.tenant_id')->where('b.posting_status', 'posted')->whereNotNull('b.available_at')
                ->selectRaw("i.unit_snapshot as unit, SUM(i.qty_remaining_milli) as on_hand, SUM(CASE WHEN i.stock_status='saleable' THEN i.qty_remaining_milli ELSE 0 END) as available");
            if ($cost) {
                $items->selectRaw('SUM(i.purchase_remaining_cost4+i.transport_remaining_cost4+i.labor_remaining_cost4) as value_cost4');
            }
            $units = $items->groupBy('i.unit_snapshot')->orderBy('i.unit_snapshot')->get();
            $legacy = $legacy || $this->ledger->table('inventory_batch_items')->where('stock_status', 'legacy')->where('qty_remaining', '>', 0)->exists();
        }

        return ['totals' => $totals, 'units' => $units, 'legacy' => $legacy, 'records' => $records ? DB::query()->fromSub($records, 'events')->orderByDesc('moment')->orderBy('kind')->orderByDesc('id') : null];
    }
}
