<?php

namespace App\Http\Controllers\Shop;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\Sale;
use App\Models\User;
use App\Services\InventoryQuery;
use App\Services\OfflineSales;
use App\Services\RetailLedger;
use App\Services\SellScreenQuery;
use App\Services\StockShortages;
use App\Support\Exact;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

/** Selling without internet, and what the owner looks at afterwards. */
class OfflineController extends Controller
{
    public function __construct(private RetailLedger $ledger, private OfflineSales $offline, private StockShortages $shortages) {}

    public function priceList(Request $request, SellScreenQuery $screen): JsonResponse
    {
        return response()->json($this->offline->priceList($request->user(), $screen));
    }

    public function receive(Request $request): JsonResponse
    {
        $result = $this->offline->receive($request->user(), $request->all());
        $sale = Sale::query()->findOrFail($result['id']);

        return response()->json($result + ['receipt' => route('shop.sales.receipt', $sale->id), 'number' => Sale::shortNumber($sale->receipt_no, $sale->getRawOriginal('sold_at'))]);
    }

    public function index(Request $request, InventoryQuery $stock): Response
    {
        $actor = $request->user();
        $owner = $actor->role === 'owner';
        abort_unless($owner || $this->shortages->canFix($actor), 403);

        $records = $owner ? $this->ledger->table('offline_sales')->orderByRaw('reviewed_at IS NOT NULL')->latest('id')->limit(100)->get() : collect();
        $sales = Sale::query()->whereIn('id', $records->pluck('sale_id'))->get()->keyBy('id');
        $names = $this->ledger->table('users')->whereIn('id', $records->pluck('user_id'))->pluck('name', 'id');
        $open = $this->ledger->table('stock_shortages')->where('status', 'open')->orderBy('id')->limit(100)->get();
        $products = Product::query()->whereIn('id', $open->pluck('product_id'))->get()->keyBy('id');

        return Inertia::render('Shop/Offline', [
            'isOwner' => $owner, 'boxes' => $owner ? $this->ledger->openBoxes($actor) : [],
            'sales' => $records->map(function (object $record) use ($sales, $names): array {
                $sale = $sales[$record->sale_id];

                return ['id' => (int) $record->id, 'sale' => (int) $record->sale_id, 'reference' => $record->reference, 'number' => Sale::shortNumber($sale->receipt_no, $sale->getRawOriginal('sold_at')),
                    'seller' => $names[$record->user_id] ?? '', 'sold' => Sale::localTime($record->sold_at), 'sent' => Sale::localTime($record->received_at),
                    'total_minor' => (int) $sale->getAttribute('total_minor'), 'expected_minor' => (int) $record->expected_total_minor, 'flags' => json_decode($record->flags, true),
                    'held_minor' => $record->cash_held_minor === null ? null : (int) $record->cash_held_minor, 'seen' => $record->reviewed_at !== null];
            })->all(),
            'shortages' => $open->map(function (object $shortage) use ($products, $stock, $actor): array {
                $product = $products[$shortage->product_id];
                $available = (int) $stock->eligible($product->id)->sum('qty_remaining_milli');
                $missing = $this->shortages->outstanding($shortage);

                return ['id' => (int) $shortage->id, 'name' => $product->name, 'unit' => $product->unit, 'quantity' => Exact::quantityText($missing, $product->unit),
                    'sold' => Sale::localTime($shortage->created_at), 'canTake' => $available >= $missing,
                    'countUrl' => Gate::forUser($actor)->allows('view', $product) && ! $product->archived_at ? route('shop.inventory.correct', $product) : null];
            })->all(),
            'fixers' => $owner ? ['selected' => $this->shortages->fixers(), 'people' => User::query()->where('tenant_id', $actor->tenant_id)->where('is_active', true)->whereNotNull('email_verified_at')
                ->whereIn('role', StockShortages::FIXER_ROLES)->orderBy('name')->get(['id', 'name', 'role'])] : null,
        ]);
    }

    public function accept(Request $request, int $record): JsonResponse
    {
        $data = $request->validate(['operation_key' => 'required|uuid', 'session' => 'nullable|integer|min:1']);

        return response()->json($this->offline->acceptCash($request->user(), $record, $data['operation_key'], isset($data['session']) ? (int) $data['session'] : null));
    }

    public function seen(Request $request, int $record): JsonResponse
    {
        $data = $request->validate(['operation_key' => 'required|uuid']);

        return response()->json($this->offline->markSeen($request->user(), $record, $data['operation_key']));
    }

    public function fixers(Request $request): JsonResponse
    {
        $data = $request->validate(['staff' => 'present|array|list|max:500', 'staff.*' => 'required|integer|min:1', 'operation_key' => 'required|uuid']);

        return response()->json($this->shortages->saveFixers($request->user(), $data['operation_key'], $data['staff']));
    }

    public function take(Request $request, int $shortage): JsonResponse
    {
        $data = $request->validate(['operation_key' => 'required|uuid']);

        return response()->json($this->shortages->takeFromStock($request->user(), $shortage, $data['operation_key']));
    }
}
