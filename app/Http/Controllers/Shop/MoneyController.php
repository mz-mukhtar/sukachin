<?php

namespace App\Http\Controllers\Shop;

use App\Http\Controllers\Controller;
use App\Models\Tenant;
use App\Models\User;
use App\Services\RetailLedger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

/** Money going out in one step. Expenses are posted as expenses; what the owner takes is not an expense. */
class MoneyController extends Controller
{
    public function __construct(private RetailLedger $ledger) {}

    public function index(Request $request): Response
    {
        $actor = $request->user();
        $can = fn (string $capability): bool => $this->ledger->access->allows($actor, $capability);
        abort_unless($can('expenses.record') || $can('money.owner_take'), 403);
        $boxes = $can('cash.move') ? DB::table('cash_sessions')->join('cash_tills', 'cash_tills.id', '=', 'cash_sessions.till_id')
            ->where('cash_sessions.tenant_id', $actor->tenant_id)->whereNull('closed_at')->orderByRaw('CASE WHEN cash_sessions.user_id = ? THEN 0 ELSE 1 END', [$actor->id])->orderBy('cash_sessions.id')
            ->get(['cash_sessions.id', 'cash_tills.name'])->map(fn (object $box): array => ['id' => (int) $box->id, 'name' => $box->name])->all() : [];
        $draws = $can('money.owner_take') ? $this->ledger->table('owner_draws')->whereNull('reversal_of')->latest('id')->limit(10)->get(['id', 'amount_minor', 'reason', 'posted_at'])
            ->map(fn (object $draw): array => ['id' => (int) $draw->id, 'amount_minor' => (int) $draw->amount_minor, 'reason' => $draw->reason,
                'reversed' => $this->ledger->table('owner_draws')->where('reversal_of', $draw->id)->exists()])->all() : [];

        return Inertia::render('Shop/Money', ['scopeKey' => $actor->tenant_id.'-'.$actor->id, 'boxes' => $boxes, 'canOwner' => $can('money.owner_take'),
            'canExpense' => $can('expenses.record'), 'draws' => $draws, 'today' => now('Africa/Addis_Ababa')->toDateString()]);
    }

    /** The owner takes money, or with an id, puts it back. */
    public function owner(Request $request, ?int $id = null): JsonResponse
    {
        $this->ledger->restoreSubmission($request);
        $data = $request->validate($id ? ['reason' => 'required|string|max:240'] : ['amount' => 'required|string|max:22', 'reason' => 'required|string|max:240',
            'source' => 'required|string|in:box,other', 'session' => 'nullable|integer|min:1']);
        $authorize = fn (User $user) => abort_unless($this->ledger->access->allows($user, 'money.owner_take'), 403);
        if ($request->boolean('prepare')) {
            $authorize($request->user());
            $key = $request->validate(['operation_key' => 'required|uuid']);

            return response()->json(['ticket' => $this->ledger->ticket($request, $data + $key)]);
        }
        $kind = $id ? 'money.owner_reverse' : 'money.owner';

        return response()->json($this->ledger->run($request->user(), $kind, $request->input('operation_key', ''), [$id, $data], $authorize, function (User $user, Tenant $tenant, int $operation) use ($id, $data): int {
            $original = $id ? ($this->ledger->table('owner_draws')->lockForUpdate()->find($id) ?? abort(404)) : null;
            abort_if($original && ($original->reversal_of !== null || $this->ledger->table('owner_draws')->where('reversal_of', $id)->exists()), 409, 'retail.state');
            $amount = $original ? (int) $original->amount_minor : $this->ledger->money($data['amount']);
            abort_unless($amount > 0, 422, 'retail.positive');
            $entry = null;
            if ($original?->cash_entry_id) {
                $entry = $this->ledger->entry($user, $this->ledger->openBox($user), $operation, 'owner.reversal', $amount, $data['reason']);
            } elseif (! $original && $data['source'] === 'box') {
                $entry = $this->ledger->entry($user, $this->ledger->openBox($user, isset($data['session']) ? (int) $data['session'] : null), $operation, 'owner', -$amount, $data['reason']);
            }

            return DB::table('owner_draws')->insertGetId(['tenant_id' => $tenant->id, 'actor_id' => $user->id, 'cash_entry_id' => $entry, 'reversal_of' => $id,
                'amount_minor' => $amount, 'reason' => $data['reason'], 'posted_at' => now('UTC')]);
        }));
    }
}
