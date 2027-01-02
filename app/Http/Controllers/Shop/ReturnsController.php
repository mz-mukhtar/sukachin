<?php

namespace App\Http\Controllers\Shop;

use App\Http\Controllers\Controller;
use App\Models\Sale;
use App\Services\CustomerReturns;
use App\Services\OwnerReports;
use App\Services\ReturnValuation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class ReturnsController extends Controller
{
    public function settings(Request $request, CustomerReturns $service): Response|RedirectResponse
    {
        abort_unless($service->ledger->access->allows($request->user(), 'shop.settings.update'), 403);
        if (! $service->on()) {
            return redirect()->route('shop.tools');
        }

        return Inertia::render('Shop/Returns/Settings', ['selected' => $service->settings(), 'staffUrl' => route('shop.staff.index')]);
    }

    public function save(Request $request, CustomerReturns $service): JsonResponse
    {
        abort_unless($service->on(), 403);

        return response()->json($service->manage($request->user(), $request->input('operation_key', ''), $request->all()));
    }

    public function index(Request $request, CustomerReturns $service, OwnerReports $reports): Response
    {
        $user = $request->user();
        $mode = $service->settings()['mode'];
        $current = $service->eligible($user, $mode);
        $one = $service->eligible($user, 'one');
        abort_unless($current || $one, 403);
        $lookup = $request->validate(['reference' => 'nullable|string|max:80'])['reference'] ?? null;
        $ledger = $service->ledger;
        $sale = null;
        if ($lookup && $current) {
            $found = Sale::query()->whereNotNull('policy_version')->matchingReceipt($lookup)->first(['id']);
            if ($found) {
                $sale = $service->sale($found->id, $user);
            }
        }
        $record = null;
        if ($request->filled('return')) {
            $record = $service->record((int) $request->input('return'));
            abort_unless($service->eligible($user, $service->modeFor($record)), 403);
            $sale = $service->sale($record->sale_id, $user);
        }
        $period = $reports->detail($request, 'refund', (int) $request->query('return'));
        if ($period) {
            return Inertia::render('Shop/Records/Refund', [
                'reportUrl' => route('shop.reports.index', $reports->parameters($period)),
                'reference' => $sale->reference_no, 'refund' => $record->refund_minor, 'tax' => $record->tax_minor, 'posted' => $record->posted_at,
            ]);
        }
        $atOnce = $service->modeFor($record) === 'one' && $service->eligible($user, 'one', true);
        $list = $ledger->table('customer_returns')->when($service->delegated($user), fn ($q) => $q->where('mode', 'one'))->latest('id')->simplePaginate(20, ['id', 'sale_id', 'status', 'mode', 'refund_minor']);
        $lines = $sale ? $ledger->table('sale_lines')->where('sale_id', $sale->id)->orderBy('id')->get(['id', 'description', 'unit_snapshot', 'qty_milli'])->map(function ($l) use ($ledger) {
            $l->remaining_milli = $l->qty_milli - app(ReturnValuation::class)->returnedMilli((int) $l->id);
            $l->allocations = $ledger->table('sale_batch_allocations')->where('sale_line_id', $l->id)->orderBy('sequence')->get(['id', 'sequence', 'inventory_batch_item_id']);

            return $l;
        }) : [];

        $quiet = $sale ? $ledger->quietBox($user) : null;
        $drawers = DB::table('cash_sessions')->where('cash_sessions.tenant_id', $user->tenant_id)
            ->join('cash_tills', 'cash_tills.id', '=', 'cash_sessions.till_id')->whereColumn('cash_sessions.tenant_id', 'cash_tills.tenant_id');
        $requestData = $record ? json_decode($record->request_data, true) : null;
        $actors = $record ? $ledger->table('users')->whereIn('id', [$record->requester_id, $record->approver_id])->pluck('name', 'id') : collect();
        $funding = isset($requestData['session']) ? (clone $drawers)->where('cash_sessions.id', $requestData['session'])->first(['cash_tills.name', 'cash_sessions.closed_at']) : null;

        return Inertia::render('Shop/Returns/Index', ['history' => $list, 'reference' => $lookup, 'mode' => $service->modeFor($record), 'atOnce' => $atOnce,
            'sale' => $sale ? ['id' => $sale->id, 'reference' => Sale::shortNumber($sale->receipt_no === null ? null : (int) $sale->receipt_no, $sale->sold_at) ?? $sale->reference_no,
                'sold_at' => Sale::localTime($sale->sold_at), 'total_minor' => (int) $sale->total_minor, 'paid_by' => $service->paidBy((int) $sale->id),
                'waiting' => $ledger->table('sale_payments')->where('sale_id', $sale->id)->where('method', '!=', 'cash')->where('status', '!=', 'arrived')->exists(), 'lines' => $lines] : null,
            'record' => $record ? ['id' => $record->id, 'status' => $record->status, 'version' => $record->version, 'data' => $requestData, 'funding' => $funding, 'refund' => $record->refund_minor, 'tax' => $record->tax_minor,
                'requester' => $actors->get($record->requester_id), 'approver' => $actors->get($record->approver_id),
                'edit' => $user->id === (int) $record->requester_id && $record->status !== 'posted',
                'approve' => $record->status === 'requested' && $service->eligible($user, $service->modeFor($record), true) && ($service->modeFor($record) === 'one' || $user->id !== (int) $record->requester_id),
                'finish' => $atOnce && ($record->status === 'requested' || ($record->status === 'approved' && $user->id === (int) $record->approver_id)),
                'post' => $record->status === 'approved' && $service->eligible($user, $service->modeFor($record), true) && $user->id === (int) $record->approver_id] : null,
            'drawers' => $sale ? $drawers->whereNull('closed_at')->when($quiet, fn ($query) => $query->where('cash_sessions.id', $quiet))->select(['cash_sessions.id', 'cash_tills.name'])->get() : []]);
    }

    public function quote(Request $request, int $id, CustomerReturns $service): JsonResponse
    {
        return response()->json($service->preview($request->user(), $id, $request->all()));
    }

    public function act(Request $request, string $action, int $id, CustomerReturns $service): JsonResponse
    {
        return response()->json($service->act($request->user(), $action, $id, $request->all()));
    }
}
