<?php

namespace App\Services;

use App\Models\Tenant;
use App\Models\User;
use App\Support\Exact;
use App\Support\OptionalTools;
use App\Support\PlanEligibility;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;

class CustomerReturns
{
    private const ITEM_RULES = [
        'items' => 'required|array|list|min:1|max:100', 'items.*' => 'array:line,quantity,disposition,allocation,destination',
        'items.*.line' => 'required|integer|min:1', 'items.*.quantity' => 'required|string|max:24', 'items.*.disposition' => 'required|in:pending,nonresellable,resellable',
        'items.*.allocation' => 'nullable|integer|min:1', 'items.*.destination' => 'nullable|in:original,linked',
    ];

    public function __construct(public RetailLedger $ledger, private ReturnValuation $valuation, private PlanEligibility $plans, private ActivityLog $activity) {}

    /** Whether this shop takes goods back from buyers. */
    public function on(): bool
    {
        return OptionalTools::on(Tenant::query()->find($this->ledger->context->requireId()), 'returns');
    }

    public function settings(): array
    {
        $json = $this->ledger->table('return_settings_events')->latest('id')->value('selected');
        // A shop without returns has only the owner putting a wrong sale right, so there is no second person to ask.
        $mode = $json && $this->on() ? json_decode($json, true, flags: JSON_THROW_ON_ERROR)['mode'] : 'one';
        // Who is named comes from each person's own record; the older event only keeps the history.
        $rights = app(StaffRights::class);
        $staff = array_values(array_unique([...$rights->named('returns.finish'), ...$rights->named('sales.delegated_refund')]));
        sort($staff);

        return ['mode' => $mode, 'staff' => $staff];
    }

    /** A request made under the two-person rule stops needing two once the shop no longer asks for it. */
    public function modeFor(?object $record): string
    {
        $current = $this->settings()['mode'];

        return $record && $record->mode === 'one' ? 'one' : $current;
    }

    public function manage(User $actor, string $key, array $selected): array
    {
        // The screen sends only the rule. Naming staff here still works, and writes the same record the switches do.
        $selected = Validator::make($selected, ['mode' => 'required|in:one,two', 'staff' => 'sometimes|present|array|list|max:500', 'staff.*' => 'required|distinct|integer|min:1'])->validate();
        if (array_key_exists('staff', $selected)) {
            $selected['staff'] = array_map('intval', $selected['staff']);
            sort($selected['staff']);
        }

        return $this->ledger->run($actor, 'returns.settings', $key, $selected, fn (User $actor) => abort_unless($this->ledger->access->allows($actor, 'shop.settings.update'), 403), function (User $actor, Tenant $tenant) use ($selected): int {
            $previous = $this->settings();
            if (array_key_exists('staff', $selected)) {
                abort_unless($this->ledger->table('users')->whereIn('id', $selected['staff'])->where('is_active', true)->whereNotNull('email_verified_at')->whereIn('role', ['storekeeper', 'manager'])->count() === count($selected['staff']), 422, 'retail.invalid');
                $rights = app(StaffRights::class);
                $rights->name('returns.finish', ['manager'], $selected['staff']);
                $rights->name('sales.delegated_refund', ['storekeeper'], $selected['staff']);
            }
            $selected += ['staff' => $previous['staff']];
            $id = DB::table('return_settings_events')->insertGetId(['tenant_id' => $tenant->id, 'actor_id' => $actor->id, 'previous' => json_encode($previous), 'selected' => json_encode($selected), 'changed_at' => now('UTC')]);
            $this->activity->record($actor, (int) $tenant->id, 'returns.settings_changed', ['old' => $previous, 'new' => $selected], 'return_settings', $id);

            return $id;
        });
    }

    /** Refunds only because they were named to, not because giving money back is part of their access. */
    public function delegated(User $actor): bool
    {
        return ! $this->ledger->access->allows($actor, 'sales.refund', null, true);
    }

    public function eligible(User $actor, string $mode, bool $approve = false): bool
    {
        if ($actor->role !== 'owner' && ! $this->on()) {
            return false;
        }
        $delegated = $this->delegated($actor);
        if ($delegated && ! $this->ledger->access->allows($actor, 'sales.delegated_refund', null, true)) {
            return false;
        }
        if ($actor->role === 'owner') {
            return true;
        }
        if ($mode === 'two') {
            return ! $delegated;
        }
        if (! $approve || $delegated) {
            return true;
        }

        return $this->ledger->access->allows($actor, 'returns.finish', null, true);
    }

    /** How the customer paid, which is also how any refund is given. Older sales have no row and were cash. */
    public function paidBy(int $saleId): string
    {
        return $this->ledger->table('sale_payments')->where('sale_id', $saleId)->value('method') ?? 'cash';
    }

    /** telebirr and bank money can only be given back once it is known to have arrived. */
    private function requireMoney(int $saleId): void
    {
        $payment = $this->ledger->table('sale_payments')->where('sale_id', $saleId)->lockForUpdate()->first(['method', 'status']);
        abort_if($payment && $payment->method !== 'cash' && $payment->status !== 'arrived', 409, 'retail.not_arrived');
        // Cash for a sale sent after its box was counted is in no box yet, so none can be given back.
        abort_if($this->ledger->table('offline_sales')->where('sale_id', $saleId)->whereNotNull('cash_held_minor')->exists(), 409, 'pay.cash_not_in_box');
    }

    /**
     * The goods came back because the money never arrived: the sale is undone and nothing is paid out.
     * Call inside the posting that records why. Returns the id of the return.
     */
    public function takeBack(User $actor, int $saleId, int $operation, bool $damaged): int
    {
        $items = $this->ledger->table('sale_lines')->where('sale_id', $saleId)->orderBy('id')->get(['id', 'qty_milli', 'unit_snapshot'])
            ->map(function (object $line) use ($damaged): ?array {
                $left = (int) $line->qty_milli - $this->valuation->returnedMilli((int) $line->id);

                return $left > 0 ? ['line' => (int) $line->id, 'quantity' => $line->unit_snapshot === 'pcs' ? (string) intdiv($left, 1000) : Exact::format($left, 3), 'disposition' => $damaged ? 'nonresellable' : 'resellable'] : null;
            })->filter()->values()->all();
        abort_if($items === [], 409, 'retail.return_limit');
        $data = ['reason' => 'Payment did not arrive; goods returned', 'evidence' => $damaged ? 'Damaged' : 'Back on the shelf', 'session' => null, 'items' => $items];
        $quote = $this->valuation->quote($saleId, $data);
        $now = now('UTC');
        $id = DB::table('customer_returns')->insertGetId(['tenant_id' => $this->ledger->context->requireId(), 'sale_id' => $saleId, 'mode' => 'one', 'policy_version' => ReturnValuation::POLICY, 'status' => 'posted',
            'requester_id' => $actor->id, 'approver_id' => $actor->id, 'poster_id' => $actor->id, 'requested_at' => $now, 'approved_at' => $now, 'posted_at' => $now,
            'request_data' => json_encode($data), 'proposal' => json_encode($quote), 'refund_minor' => $quote['refund'], 'tax_minor' => $quote['tax'], 'reversed_cogs_minor' => $quote['cogs'], 'bridge_cost4' => $quote['bridge'],
            'paid_by' => $this->paidBy($saleId), 'money_returned' => false]);
        $this->valuation->settle($id, $actor->id, $operation, $quote);

        return $id;
    }

    public function sale(int $id, User $actor): object
    {
        $sale = $this->ledger->table('sales')->where('policy_version', Exact::POLICY)->find($id) ?? abort(404);
        $tenant = $actor->tenant;
        abort_if($this->plans->expired($tenant) && $sale->sold_at >= $tenant->assignment_ends_at->utc()->toDateTimeString(), 403);

        return $sale;
    }

    public function record(int $id): object
    {
        return $this->ledger->table('customer_returns')->find($id) ?? abort(404);
    }

    private function data(array $input): array
    {
        // Goods that go straight back on the shelf need no note. Damaged or unchecked goods do.
        $needsNote = collect(is_array($input['items'] ?? null) ? $input['items'] : [])->contains(fn (mixed $row): bool => ($row['disposition'] ?? null) !== 'resellable');
        $data = Validator::make($input, [
            'reason' => 'required|string|max:300', 'evidence' => [$needsNote ? 'required' : 'nullable', 'string', 'max:400'], 'session' => 'nullable|integer|min:1',
        ] + self::ITEM_RULES)->validate();

        return ['evidence' => (string) ($data['evidence'] ?? '')] + $data;
    }

    /** What a return would give back, so the money is on screen before it leaves the box. Nothing is written. */
    public function preview(User $actor, int $saleId, array $input): array
    {
        abort_unless($this->eligible($actor, $this->settings()['mode']), 403);
        $this->sale($saleId, $actor);

        return ['refund' => $this->valuation->quote($saleId, Validator::make($input, self::ITEM_RULES)->validate())['refund']];
    }

    private function hash(int $id, int $sale, string $mode, int $version, array $data, array $quote): string
    {
        return hash('sha256', json_encode([ReturnValuation::POLICY, $this->ledger->context->requireId(), $id, $sale, $mode, $version, $data, $quote], JSON_THROW_ON_ERROR));
    }

    /**
     * "request", "edit", "approve" and "post" are the steps. Where one person may do all of them,
     * "refund" does them at once for a new return and "finish" for one already saved.
     */
    public function act(User $actor, string $action, int $id, array $input): array
    {
        $key = $input['operation_key'] ?? '';
        $atOnce = in_array($action, ['refund', 'finish'], true);
        $new = in_array($action, ['request', 'refund'], true);
        $edit = $new || $action === 'edit';
        $version = $new ? 1 : (int) Validator::make($input, ['version' => 'required|integer|min:1'])->validate()['version'];
        $data = $edit ? $this->data($input) : [];
        $shown = Validator::make($input, ['shown' => 'nullable|integer|min:0'])->validate()['shown'] ?? null;

        // Giving the money back at once is recorded as a posting, which is what the reports count as a refund.
        return $this->ledger->run($actor, 'returns.'.($atOnce ? 'post' : $action), $key, $atOnce ? [$action, $id, $version, $data] : [$id, $version, $data], function (User $user) use ($id, $action, $atOnce, $new): void {
            $record = $new ? null : $this->record($id);
            $mode = $this->modeFor($record);
            abort_unless($this->eligible($user, $mode, $atOnce || in_array($action, ['approve', 'post'], true)), 403);
            abort_if($atOnce && $mode !== 'one', 403);
            if ($action === 'edit') {
                abort_unless((int) $record->requester_id === $user->id, 403);
            }
            if ($action === 'approve' && $mode === 'two') {
                abort_if((int) $record->requester_id === $user->id, 403);
            }
            if ($action === 'post') {
                abort_unless((int) $record->approver_id === $user->id, 403);
            }
            $this->sale($record?->sale_id ?? $id, $user);
        }, function (User $user, Tenant $tenant, int $operation) use ($action, $atOnce, $new, $id, $version, $data, $edit, $shown): int {
            $r = $new ? null : $this->record($id);
            $saleId = (int) ($r?->sale_id ?? $id);
            if ($r) {
                abort_unless((int) $r->version === $version && $r->status !== 'posted', 409, 'retail.state');
            }
            $this->requireMoney($saleId);
            if ($edit) {
                $quote = $this->valuation->quote($saleId, $data);
                $fields = ['request_data' => json_encode($data), 'proposal' => json_encode($quote), 'status' => in_array('pending', array_column($data['items'], 'disposition'), true) ? 'inspection' : 'requested',
                    'approver_id' => null, 'approved_at' => null, 'approved_hash' => null, 'refund_minor' => $quote['refund'], 'tax_minor' => $quote['tax'], 'reversed_cogs_minor' => $quote['cogs'], 'bridge_cost4' => $quote['bridge']];
                if ($r) {
                    $this->ledger->table('customer_returns')->where('id', $id)->update($fields + ['version' => $version + 1]);

                    return $id;
                }
                $id = DB::table('customer_returns')->insertGetId($fields + ['tenant_id' => $tenant->id, 'mode' => $this->settings()['mode'], 'sale_id' => $saleId, 'requester_id' => $user->id, 'policy_version' => ReturnValuation::POLICY, 'requested_at' => now('UTC')]);
                if (! $atOnce) {
                    return $id;
                }
                $r = $this->record($id);
            }
            $table = $this->ledger->table('customer_returns')->where('id', $id);
            $requester = User::query()->where('tenant_id', $tenant->id)->findOrFail($r->requester_id);
            // What staff asked for before returns were switched off, the owner may still finish.
            abort_unless($this->eligible($requester, $this->modeFor($r)) || ($user->role === 'owner' && ! $this->on()), 403);
            $data = json_decode($r->request_data, true, flags: JSON_THROW_ON_ERROR);
            $quote = $this->valuation->quote($saleId, $data);
            abort_unless($quote == json_decode($r->proposal, true, flags: JSON_THROW_ON_ERROR), 409, 'retail.return_changed');
            // The button says how much; if that is no longer right, nothing moves.
            abort_if($shown !== null && (int) $shown !== $quote['refund'], 409, 'retail.amount_changed');
            $hash = $this->hash($id, $saleId, $r->mode, $version, $data, $quote);
            if ($action === 'approve') {
                abort_unless($r->status === 'requested', 409, 'retail.inspection_required');
                $table->update(['approver_id' => $user->id, 'approved_at' => now('UTC'), 'approved_hash' => $hash, 'status' => 'approved']);

                return $id;
            }
            if ($atOnce && $r->status === 'requested') {
                (clone $table)->update(['approver_id' => $user->id, 'approved_at' => now('UTC'), 'approved_hash' => $hash, 'status' => 'approved']);
            } else {
                abort_if($atOnce && $r->status !== 'approved', 409, 'retail.inspection_required');
                abort_unless($r->status === 'approved' && hash_equals($r->approved_hash, $hash), 409, 'retail.return_changed');
                abort_unless((int) $r->approver_id === $user->id, 403);
            }
            $entry = null;
            $paidBy = $this->paidBy($saleId);
            // Only a cash sale is refunded from the box; telebirr and bank money goes back the way it came.
            if ($paidBy === 'cash' && $quote['refund'] > 0) {
                $session = $this->ledger->table('cash_sessions')->whereNull('closed_at')->lockForUpdate()->find($data['session'] ?? ($this->ledger->quietBox($user) ?? 0)) ?? abort(409, 'retail.funding');
                $entry = $this->ledger->entry($user, $session->id, $operation, 'refund', -$quote['refund'], 'Return '.$id);
            }
            $this->valuation->settle($id, $user->id, $operation, $quote);
            $table->update(['poster_id' => $user->id, 'posted_at' => now('UTC'), 'status' => 'posted', 'cash_entry_id' => $entry, 'paid_by' => $paidBy, 'money_returned' => true]);

            return $id;
        });
    }
}
