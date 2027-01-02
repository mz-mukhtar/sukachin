<?php

namespace App\Services;

use App\Models\Sale;
use App\Models\Tenant;
use App\Support\Exact;
use App\Support\OptionalTools;
use App\Support\TenantContext;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * "Who did what" in one shop, newest first. It is read from the records the shop keeps anyway, so it reaches back
 * before this screen existed. Those records are only ever added to: nothing in the app edits or deletes them.
 */
class ActivityFeed
{
    public const PER_PAGE = 30;

    private int $tenant;

    private ?int $person = null;

    private ?string $until = null;

    public function __construct(private TenantContext $context) {}

    /**
     * @param  ?array{0: string, 1: string}  $after  the time and key of the last row already shown
     * @return array{rows: list<array<string, mixed>>, next: ?array{0: string, 1: string}}
     */
    public function page(?int $person, ?array $after): array
    {
        $this->tenant = $this->context->requireId();
        $this->person = $person;
        // Times are stored to the second in most places and finer in a few, so a whole second is read again and trimmed below.
        $this->until = $after === null ? null : CarbonImmutable::parse($after[0], 'UTC')->addSecond()->format('Y-m-d H:i:s');

        $rows = collect()
            ->concat($this->sales())->concat($this->refunds())->concat($this->payments())->concat($this->boxes())->concat($this->money())
            ->concat($this->stock())->concat($this->changes())->concat($this->staffRecords())
            ->map(fn (array $row): array => ['at' => CarbonImmutable::parse($row['at'], 'UTC')->format('Y-m-d H:i:s.u')] + $row)
            ->filter(fn (array $row): bool => $after === null || [$row['at'], $row['key']] < [$after[0], $after[1]])
            ->sort(fn (array $a, array $b): int => [$b['at'], $b['key']] <=> [$a['at'], $a['key']])->values();
        $page = $rows->take(self::PER_PAGE);
        $names = DB::table('users')->where('tenant_id', $this->tenant)->pluck('name', 'id');

        return [
            'rows' => $page->map(fn (array $row): array => ['key' => $row['key'], 'what' => $row['what'], 'actor' => $row['actor'], 'by' => (string) ($names[$row['actor']] ?? ''),
                'time' => Sale::localTime($row['at']), 'amount_minor' => $row['amount'] ?? null, 'detail' => $row['detail'] ?? [], 'url' => $row['url'] ?? null])->all(),
            'next' => $rows->count() > self::PER_PAGE ? [$page->last()['at'], $page->last()['key']] : null,
        ];
    }

    /** One kind of record: this shop's, by the chosen person, not newer than what was already shown. */
    private function from(string $table, string $actor, string $time): Builder
    {
        return DB::table($table)->where($table.'.tenant_id', $this->tenant)->whereNotNull($actor)->whereNotNull($time)
            ->when($this->person !== null, fn (Builder $query) => $query->where($actor, $this->person))
            ->when($this->until !== null, fn (Builder $query) => $query->where($time, '<', $this->until))
            ->orderByDesc($time)->orderByDesc($table.'.id')->limit(self::PER_PAGE * 2);
    }

    /** @return array<string, mixed> */
    private function row(string $key, int $id, string $what, object $record, string $actor, string $time, array $more = []): array
    {
        return ['key' => $key.':'.str_pad((string) $id, 12, '0', STR_PAD_LEFT), 'what' => $what, 'actor' => (int) $record->{$actor}, 'at' => $record->{$time}] + $more;
    }

    private function sales(): Collection
    {
        $sales = $this->from('sales', 'sales.user_id', 'sales.sold_at')->whereNotNull('sales.policy_version')
            ->leftJoin('offline_sales', 'offline_sales.sale_id', '=', 'sales.id')
            ->get(['sales.id', 'sales.user_id', 'sales.sold_at', 'sales.total_minor', 'sales.receipt_no', 'offline_sales.received_at']);

        return $sales->map(fn (object $sale): array => $this->row('sale', (int) $sale->id, $sale->received_at ? 'sold_offline' : 'sold', $sale, 'user_id', 'sold_at', [
            'amount' => (int) $sale->total_minor, 'url' => route('shop.sales.receipt', $sale->id),
            'detail' => array_filter(['number' => Sale::shortNumber($sale->receipt_no === null ? null : (int) $sale->receipt_no, $sale->sold_at), 'sent' => $sale->received_at ? Sale::localTime($sale->received_at) : null]),
        ]));
    }

    private function refunds(): Collection
    {
        $columns = ['id', 'refund_minor', 'requester_id', 'approver_id', 'poster_id', 'requested_at', 'approved_at', 'posted_at'];
        $steps = ['refund_asked' => ['requester_id', 'requested_at'], 'refund_approved' => ['approver_id', 'approved_at'], 'refunded' => ['poster_id', 'posted_at']];

        return collect($steps)->flatMap(fn (array $step, string $what): Collection => $this->from('customer_returns', 'customer_returns.'.$step[0], 'customer_returns.'.$step[1])->get($columns)
            // One person doing all of it is one line: the money going back.
            ->reject(fn (object $return): bool => $what !== 'refunded' && $return->poster_id !== null && (int) $return->{$step[0]} === (int) $return->poster_id)
            ->map(fn (object $return): array => $this->row($what, (int) $return->id, $what, $return, $step[0], $step[1], ['amount' => -(int) $return->refund_minor])));
    }

    private function payments(): Collection
    {
        return $this->from('payment_events', 'payment_events.actor_id', 'payment_events.created_at')
            ->get(['id', 'sale_id', 'actor_id', 'event', 'method', 'amount_minor', 'created_at'])
            ->map(fn (object $event): array => $this->row('payment', (int) $event->id, 'pay_'.$event->event, $event, 'actor_id', 'created_at',
                ['amount' => (int) $event->amount_minor, 'detail' => ['method' => $event->method], 'url' => route('shop.payments.show', $event->sale_id)]));
    }

    private function boxes(): Collection
    {
        $tills = DB::table('cash_tills')->where('tenant_id', $this->tenant)->pluck('name', 'id');
        $columns = ['id', 'till_id', 'user_id', 'closed_by', 'reviewed_by', 'opened_at', 'closed_at', 'reviewed_at', 'opening_minor', 'counted_minor', 'variance_minor'];
        $steps = ['box_opened' => ['user_id', 'opened_at', 'opening_minor'], 'box_closed' => ['closed_by', 'closed_at', 'counted_minor'], 'box_reviewed' => ['reviewed_by', 'reviewed_at', 'counted_minor']];

        // A box that was opened or shut by itself, because nobody counts it, is not something a person did.
        $counting = OptionalTools::on(Tenant::query()->find($this->tenant), 'cash');

        return collect($steps)->flatMap(fn (array $step, string $what): Collection => $this->from('cash_sessions', 'cash_sessions.'.$step[0], 'cash_sessions.'.$step[1])->get($columns)
            ->reject(fn (object $box): bool => ($what === 'box_closed' && $box->counted_minor === null) || ($what === 'box_opened' && ! $counting && (int) $box->opening_minor === 0))
            ->map(fn (object $box): array => $this->row($what, (int) $box->id, $what, $box, $step[0], $step[1], ['amount' => (int) $box->{$step[2]},
                'detail' => array_filter(['box' => $tills[$box->till_id] ?? null, 'difference' => $what === 'box_closed' && (int) $box->variance_minor !== 0 ? Exact::format((int) $box->variance_minor, 2) : null]),
                'url' => route('shop.sales.entries', $box->id)])));
    }

    private function money(): Collection
    {
        $entries = $this->from('cash_entries', 'cash_entries.actor_id', 'cash_entries.posted_at')->whereIn('kind', ['cash.in', 'cash.out'])
            ->get(['id', 'actor_id', 'kind', 'amount_minor', 'reason', 'posted_at'])
            ->map(fn (object $entry): array => $this->row('cash', (int) $entry->id, $entry->kind === 'cash.in' ? 'cash_in' : 'cash_out', $entry, 'actor_id', 'posted_at',
                ['amount' => (int) $entry->amount_minor, 'detail' => array_filter(['note' => $entry->reason])]));
        $expenses = $this->from('expenses', 'expenses.actor_id', 'expenses.posted_at')->whereNotNull('policy_version')
            ->get(['id', 'actor_id', 'amount_minor', 'title', 'reversal_of', 'posted_at'])
            ->map(fn (object $expense): array => $this->row('expense', (int) $expense->id, $expense->reversal_of === null ? 'expense' : 'expense_undone', $expense, 'actor_id', 'posted_at',
                ['amount' => $expense->reversal_of === null ? -(int) $expense->amount_minor : (int) $expense->amount_minor, 'detail' => ['note' => $expense->title]]));
        $draws = $this->from('owner_draws', 'owner_draws.actor_id', 'owner_draws.posted_at')->get(['id', 'actor_id', 'amount_minor', 'reason', 'reversal_of', 'posted_at'])
            ->map(fn (object $draw): array => $this->row('draw', (int) $draw->id, $draw->reversal_of === null ? 'owner_took' : 'owner_returned', $draw, 'actor_id', 'posted_at',
                ['amount' => $draw->reversal_of === null ? -(int) $draw->amount_minor : (int) $draw->amount_minor, 'detail' => array_filter(['note' => $draw->reason])]));

        return $entries->concat($expenses)->concat($draws);
    }

    /** A count as a person says it: 90 or 2.5, never 90.000. */
    private static function amount(int $milli, string $unit): string
    {
        $text = Exact::quantityText($milli, $unit);

        return str_contains($text, '.') ? rtrim(rtrim($text, '0'), '.') : $text;
    }

    private function stock(): Collection
    {
        // Deliveries and first stock, one line for each product in each posting.
        $arrivals = $this->from('stock_movements', 'stock_movements.actor_id', 'stock_movements.posted_at')->whereIn('reason', ['supplier_receipt', 'opening_stock'])
            ->join('products', 'products.id', '=', 'stock_movements.product_id')
            ->get(['stock_movements.id', 'stock_movements.actor_id', 'stock_movements.posted_at', 'stock_movements.quantity_delta_milli', 'products.id as product', 'products.name', 'products.unit'])
            ->map(fn (object $move): array => $this->row('stock', (int) $move->id, 'stock_added', $move, 'actor_id', 'posted_at', [
                'detail' => ['product' => $move->name, 'quantity' => self::amount((int) $move->quantity_delta_milli, $move->unit)], 'url' => route('shop.products.show', $move->product)]));
        $corrections = $this->from('stock_corrections', 'stock_corrections.actor_id', 'stock_corrections.created_at')
            ->join('products', 'products.id', '=', 'stock_corrections.product_id')
            ->get(['stock_corrections.id', 'stock_corrections.actor_id', 'stock_corrections.created_at', 'stock_corrections.reason', 'stock_corrections.before_milli', 'stock_corrections.after_milli', 'products.id as product', 'products.name', 'products.unit'])
            ->map(fn (object $correction): array => $this->row('correction', (int) $correction->id, 'stock_corrected', $correction, 'actor_id', 'created_at', [
                'detail' => ['product' => $correction->name, 'reason' => $correction->reason, 'from' => self::amount((int) $correction->before_milli, $correction->unit), 'to' => self::amount((int) $correction->after_milli, $correction->unit)],
                'url' => route('shop.products.show', $correction->product)]));

        return $arrivals->concat($corrections);
    }

    /** Products, prices, rights and settings. Payment answers are listed from their own record above. */
    private function changes(): Collection
    {
        return $this->from('shop_activity', 'shop_activity.actor_id', 'shop_activity.created_at')->whereNotIn('event', ['payment.problem_ended', 'payment.answer_undone', 'sale.sent_later'])
            ->get(['id', 'actor_id', 'event', 'subject_type', 'subject_id', 'details', 'created_at'])
            ->map(function (object $record): array {
                $details = json_decode($record->details, true);
                $detail = array_filter(['name' => $details['name'] ?? null, 'switches' => $details['switches'] ?? null,
                    'old_price_minor' => $details['old_price_minor'] ?? null, 'new_price_minor' => $details['new_price_minor'] ?? null,
                    'email' => isset($details['old'], $details['new']) && is_string($details['new']) ? $details['old'].' → '.$details['new'] : null], fn (mixed $value): bool => $value !== null);

                return $this->row('change', (int) $record->id, str_replace('.', '_', $record->event), $record, 'actor_id', 'created_at', [
                    'detail' => $detail, 'url' => match ($record->subject_type) {
                        'product' => route('shop.products.show', $record->subject_id),
                        'receipt' => route('shop.receipts.show', $record->subject_id),
                        default => null,
                    }]);
            });
    }

    /** Adding people, turning accounts on or off and changing jobs. Platform entries are not the shop's to see. */
    private function staffRecords(): Collection
    {
        $names = DB::table('users')->where('tenant_id', $this->tenant)->pluck('name', 'id');

        return $this->from('administration_events', 'administration_events.actor_id', 'administration_events.created_at')
            ->whereIn('event', ['staff.invited', 'staff.updated', 'invitation.accepted', 'invitation.resend', 'invitation.cancel'])
            ->whereIn('actor_id', DB::table('users')->where('tenant_id', $this->tenant)->select('id'))
            ->get(['id', 'actor_id', 'subject_user_id', 'event', 'details', 'created_at'])
            ->map(function (object $record) use ($names): array {
                $details = json_decode($record->details, true);
                $before = $details['before'] ?? null;
                $after = $details['after'] ?? null;
                $what = match (true) {
                    $record->event !== 'staff.updated' => str_replace('.', '_', $record->event),
                    ($before['is_active'] ?? null) && ! ($after['is_active'] ?? null) => 'account_off',
                    ! ($before['is_active'] ?? true) && ($after['is_active'] ?? false) => 'account_on',
                    ($before['role'] ?? null) !== ($after['role'] ?? null) => 'job_changed',
                    default => 'staff_updated',
                };

                return $this->row('admin', (int) $record->id, $what, $record, 'actor_id', 'created_at', [
                    'detail' => array_filter(['name' => $names[$record->subject_user_id] ?? null, 'job' => $what === 'job_changed' ? $after['role'] : null])]);
            });
    }
}
