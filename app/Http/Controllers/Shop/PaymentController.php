<?php

namespace App\Http\Controllers\Shop;

use App\Http\Controllers\Controller;
use App\Models\Sale;
use App\Services\PaymentService;
use App\Services\RetailLedger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** "Check the money": telebirr and bank payments, their photos, and how problems end. */
class PaymentController extends Controller
{
    public function __construct(private RetailLedger $ledger, private PaymentService $payments) {}

    public function index(Request $request): Response
    {
        $actor = $request->user();
        abort_unless($this->payments->canCheck($actor), 403);

        return Inertia::render('Shop/Payments/Index', [
            'waiting' => $this->list($actor->id, fn ($query) => $query->whereIn('status', ['unchecked', 'problem'])),
            'done' => $this->list($actor->id, fn ($query) => $query->whereIn('status', ['arrived', 'closed']), 20),
        ]);
    }

    public function show(Request $request, int $sale): Response
    {
        $actor = $request->user();
        abort_unless($this->payments->canCheck($actor), 403);
        $record = $this->sale($sale);
        $payment = $this->list($actor->id, fn ($query) => $query->where('sale_id', $record->id))[0] ?? abort(404);

        $history = $this->history($record->id);
        $answered = $actor->role === 'owner' && $this->payments->answered((object) $payment);
        $givenBack = $answered ? $this->payments->givenBack($record->id) : 0;

        return Inertia::render('Shop/Payments/Show', [
            'history' => $history, 'canAddPhoto' => $this->payments->canAddPhoto($actor, $record),
            'canUndo' => $answered && $givenBack === 0, 'givenBack' => $givenBack,
            'payment' => $payment, 'canAnswer' => $this->payments->canCheck($actor, $record), 'isOwner' => $actor->role === 'owner',
            'photo' => $payment['has_photo'] ? route('shop.payments.photo', $record->id) : null,
            'boxes' => $this->ledger->openBoxes($actor),
        ]);
    }

    public function photo(Request $request, int $sale): StreamedResponse
    {
        $record = $this->sale($sale);
        abort_unless($this->payments->canCheck($request->user()), 403);
        $path = $this->payments->photoPath($record->id);
        abort_unless($path && Storage::disk('local')->exists($path), 404);

        return Storage::disk('local')->response($path, 'payment.jpg', ['Content-Type' => 'image/jpeg', 'X-Content-Type-Options' => 'nosniff', 'Cache-Control' => 'private, no-store', 'Content-Security-Policy' => "default-src 'none'"], 'inline');
    }

    public function upload(Request $request, int $sale): JsonResponse
    {
        $data = $request->validate(['photo' => ['required', 'file', 'max:2048'], 'operation_key' => 'required|uuid']);

        return response()->json($this->payments->addPhoto($request->user(), $this->sale($sale), $data['operation_key'], $request->file('photo')));
    }

    public function check(Request $request, int $sale): JsonResponse
    {
        $data = $request->validate(['answer' => 'required|string|in:arrived,problem', 'operation_key' => 'required|uuid']);

        return response()->json($this->payments->mark($request->user(), $this->sale($sale), $data['operation_key'], $data['answer']));
    }

    public function resolve(Request $request, int $sale): JsonResponse
    {
        $data = $request->validate(['outcome' => 'required|string|in:'.implode(',', PaymentService::OUTCOMES), 'method' => 'nullable|string|in:'.implode(',', PaymentService::METHODS),
            'session' => 'nullable|integer|min:1', 'damaged' => 'sometimes|boolean', 'operation_key' => 'required|uuid']);

        return response()->json($this->payments->resolve($request->user(), $this->sale($sale), $data['operation_key'], $data['outcome'], $data));
    }

    public function undo(Request $request, int $sale): JsonResponse
    {
        $data = $request->validate(['operation_key' => 'required|uuid']);

        return response()->json($this->payments->undo($request->user(), $this->sale($sale), $data['operation_key']));
    }

    public function checkers(Request $request): JsonResponse
    {
        $data = $request->validate(['staff' => 'present|array|list|max:500', 'staff.*' => 'required|integer|min:1', 'operation_key' => 'required|uuid']);

        return response()->json($this->payments->saveCheckers($request->user(), $data['operation_key'], $data['staff']));
    }

    /**
     * Every answer and every photo of a payment, in the order they happened, with who and when.
     *
     * @return list<array{event: string, by: string, time: string}>
     */
    private function history(int $sale): array
    {
        $events = $this->ledger->table('payment_events')->where('sale_id', $sale)->get(['event', 'actor_id', 'created_at', 'operation_id']);
        $photos = $this->ledger->table('payment_photos')->where('sale_id', $sale)->orderBy('id')->get(['id', 'actor_id', 'created_at']);
        $uploads = $this->ledger->table('tenant_operations')->where('kind', 'payment.photo')->whereIn('result_id', $photos->pluck('id'))->pluck('id', 'result_id');
        $all = $events->map(fn (object $event): array => ['order' => (int) $event->operation_id, 'event' => $event->event, 'actor' => $event->actor_id, 'at' => $event->created_at])
            ->concat($photos->values()->map(fn (object $photo, int $index): array => ['order' => (int) ($uploads[$photo->id] ?? 0), 'event' => $index ? 'photo_replaced' : 'photo_added', 'actor' => $photo->actor_id, 'at' => $photo->created_at]))
            ->sortBy('order')->values();
        $names = $this->ledger->table('users')->whereIn('id', $all->pluck('actor'))->pluck('name', 'id');

        return $all->map(fn (array $entry): array => ['event' => $entry['event'], 'by' => $names[$entry['actor']] ?? '', 'time' => Sale::localTime($entry['at'])])->all();
    }

    /** Tenant-scoped, so another shop's sale is simply not found. */
    private function sale(int $id): Sale
    {
        return Sale::query()->whereNotNull('policy_version')->findOrFail($id);
    }

    /**
     * Payments as the check screens show them: what was sold, for how much and by whom. No costs.
     *
     * @return list<array<string, mixed>>
     */
    private function list(int $actorId, callable $filter, int $limit = 100): array
    {
        $rows = $filter($this->ledger->table('sale_payments')->where(fn ($query) => $query->where('method', '!=', 'cash')->orWhereNotNull('outcome')))
            ->latest('sale_id')->limit($limit)->get(['sale_id', 'method', 'amount_minor', 'phone', 'status', 'outcome']);
        $sales = Sale::query()->whereIn('id', $rows->pluck('sale_id'))->get()->keyBy('id');
        $names = $this->ledger->table('users')->whereIn('id', $sales->pluck('user_id'))->pluck('name', 'id');
        $lines = $this->ledger->table('sale_lines')->whereIn('sale_id', $rows->pluck('sale_id'))->orderBy('id')->get(['sale_id', 'description'])->groupBy('sale_id');
        $photos = $this->ledger->table('payment_photos')->whereIn('sale_id', $rows->pluck('sale_id'))->pluck('sale_id')->flip();

        return $rows->map(function (object $row) use ($sales, $names, $lines, $photos, $actorId): array {
            $sale = $sales[$row->sale_id];
            $soldAt = $sale->getRawOriginal('sold_at');

            return ['id' => (int) $row->sale_id, 'number' => Sale::shortNumber($sale->receipt_no, $soldAt) ?? $sale->reference_no, 'method' => $row->method, 'amount_minor' => (int) $row->amount_minor,
                'phone' => $row->phone, 'status' => $row->status, 'outcome' => $row->outcome, 'time' => Sale::localTime($soldAt), 'seller' => $names[$sale->getAttribute('user_id')] ?? '',
                'mine' => (int) $sale->getAttribute('user_id') === $actorId, 'items' => ($lines[$row->sale_id] ?? collect())->pluck('description')->take(3)->implode(', '), 'has_photo' => isset($photos[$row->sale_id])];
        })->values()->all();
    }
}
