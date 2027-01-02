<?php

namespace App\Http\Controllers\Shop;

use App\Http\Controllers\Controller;
use App\Models\InventoryBatchItem;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\Supplier;
use App\Services\InventoryQuery;
use App\Services\ProductIntake;
use App\Services\StockCorrectionService;
use App\Support\Exact;
use App\Support\OptionalTools;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class InventoryController extends Controller
{
    public function index(Request $request): Response
    {
        Gate::authorize('inventory.view');
        $filters = $request->validate(['low' => 'nullable|boolean', 'search' => ['nullable', 'string', 'max:100']]);
        $query = Product::query()->when($filters['search'] ?? null, fn (Builder $q, string $term) => $q->where(fn (Builder $search) => $search->whereLike('name', '%'.$term.'%')->orWhereLike('sku', '%'.$term.'%')));
        if ($request->boolean('low')) {
            $query->whereIn('id', app(InventoryQuery::class)->lowStockIds());
        }
        $posted = fn (Builder $q) => $q->whereHas('batch', fn (Builder $batch) => $batch->where('posting_status', 'posted')->whereNotNull('available_at'));
        $query->withSum(['batchItems as on_hand_milli' => $posted], 'qty_remaining_milli')
            ->withSum(['batchItems as available_milli' => fn (Builder $q) => $posted($q)->where('stock_status', 'saleable')], 'qty_remaining_milli')
            ->withExists(['batchItems as legacy_pending' => fn (Builder $q) => $q->where('stock_status', 'legacy')->where('qty_remaining', '>', 0)]);
        $costs = Gate::allows('costs.view');
        if ($costs) {
            foreach (['purchase', 'transport', 'labor'] as $component) {
                $query->withSum(['batchItems as '.$component.'_value' => $posted], $component.'_remaining_cost4');
            }
        }
        $products = $query->orderBy('name')->orderBy('id')->paginate(20)->withQueryString()->through(function (Product $product) use ($costs): array {
            $threshold = $product->low_stock_threshold_milli;
            $row = ['id' => $product->id, 'name' => $product->name, 'sku' => $product->sku, 'unit' => $product->unit,
                'on_hand' => Exact::quantityText((int) $product->on_hand_milli, $product->unit), 'available' => Exact::quantityText((int) $product->available_milli, $product->unit),
                'legacy_pending' => (bool) $product->legacy_pending, 'low_stock' => ! $product->legacy_pending && $threshold !== null && $product->available_milli <= $threshold,
                'url' => route('shop.inventory.show', $product)];
            if ($costs) {
                $row['value'] = Exact::format(Exact::add(Exact::add((int) $product->purchase_value, (int) $product->transport_value, Exact::COST_MAX), (int) $product->labor_value, Exact::COST_MAX), 4);
            }

            return $row;
        });

        return Inertia::render('Shop/Inventory/Index', ['products' => $products, 'filters' => $filters, 'indexUrl' => route('shop.inventory.index'), 'links' => $this->links(), 'costs' => $costs]);
    }

    public function show(Product $product, InventoryQuery $stock): Response
    {
        Gate::authorize('inventory.view', $product);
        $costs = Gate::allows('costs.view', $product);
        $balance = $stock->balance($product, $costs);
        $batches = InventoryBatchItem::query()->where('product_id', $product->id)->with('batch')->orderByDesc('id')->paginate(20)->through(function (InventoryBatchItem $item) use ($costs): array {
            $row = ['id' => $item->id, 'batch_code' => $item->batch->batch_code, 'status' => $item->stock_status,
                'remaining' => $item->stock_status === 'legacy' ? null : Exact::quantityText((int) $item->qty_remaining_milli, $item->unit_snapshot), 'available_at' => $item->batch->available_at?->toIso8601String()];
            if ($costs && $item->stock_status !== 'legacy') {
                foreach (['purchase', 'transport', 'labor'] as $component) {
                    $row[$component] = Exact::format((int) $item->{$component.'_remaining_cost4'}, 4);
                }
            }

            return $row;
        });

        return Inertia::render('Shop/Inventory/StockShow', ['product' => ['name' => $product->name, 'sku' => $product->sku, 'unit' => $product->unit],
            'balance' => ['on_hand' => Exact::quantityText($balance['quantity_milli'], $product->unit), 'available' => Exact::quantityText($balance['saleable_milli'], $product->unit), 'quarantined' => Exact::quantityText($balance['quarantined_milli'], $product->unit), 'legacy_pending' => $balance['legacy_pending']],
            'batches' => $batches, 'costs' => $costs, 'links' => $this->links(), 'correctUrl' => $this->correctUrl($product), 'movementUrl' => ! OptionalTools::on(request()->user()->tenant, 'history') ? null : route('shop.movements.index', ['product' => $product->id])]);
    }

    public function restock(Request $request, Product $product, ProductIntake $intake, InventoryQuery $stock): Response
    {
        abort_unless($intake->mayReceive($request->user()), 403);
        abort_unless(! $product->archived_at && in_array($product->unit, ['pcs', 'kg'], true), 409, 'inventory.invalid_product');
        $balance = $stock->balance($product);
        abort_if($balance['legacy_pending'], 409, 'inventory.legacy_pending');

        return Inertia::render('Shop/Products/Stock', ['product' => ['name' => $product->name, 'unit' => $product->unit, 'image_url' => $product->image_path ? route('shop.products.thumb', $product).'?v='.$product->lock_version : null],
            'history' => $stock->lastPurchases([$product->id], 3)[$product->id] ?? [], 'sells' => $product->selling_price_minor === null ? null : Exact::format((int) $product->selling_price_minor, 2),
            'current' => Exact::quantityText($balance['saleable_milli'], $product->unit), 'suppliers' => Gate::allows('suppliers.view') ? Supplier::query()->whereNull('archived_at')->orderBy('name')->limit(200)->pluck('name') : [],
            'action' => route('shop.products.stock.save', $product), 'backUrl' => route('shop.products.show', $product),
            'fullFormUrl' => route('shop.receipts.create')]);
    }

    public function saveRestock(Request $request, Product $product, ProductIntake $intake): RedirectResponse
    {
        abort_unless($intake->mayReceive($request->user()), 403);
        $data = $request->validate(['operation_key' => 'required|uuid', 'quantity' => 'required|string|max:20', 'unit_cost' => 'required|string|max:22',
            'transport' => 'nullable|string|max:20', 'supplier_name' => 'nullable|string|max:255'],
            ['quantity.*' => 'inventory.invalid_number', 'unit_cost.*' => 'retail.cost_needed']);
        $intake->restock($request->user(), $product, $data, $data['operation_key']);

        return redirect()->route('shop.products.show', $product)->with('status', 'catalogui.stock_saved');
    }

    public function correct(Request $request, Product $product, StockCorrectionService $corrections): Response
    {
        abort_unless($corrections->mayCorrect($request->user(), $product), 403);
        abort_unless(! $product->archived_at && in_array($product->unit, ['pcs', 'kg'], true), 409, 'inventory.invalid_product');

        return Inertia::render('Shop/Inventory/Correct', ['product' => ['name' => $product->name, 'unit' => $product->unit], 'stock' => $corrections->state($product, $request->user()),
            'action' => route('shop.inventory.correct', $product), 'backUrl' => route('shop.inventory.show', $product)]);
    }

    public function saveCorrection(Request $request, Product $product, StockCorrectionService $corrections): JsonResponse
    {
        abort_unless($corrections->mayCorrect($request->user(), $product), 403);

        return response()->json($corrections->correct($request->user(), $product, $request->all()));
    }

    private function correctUrl(Product $product): ?string
    {
        return Gate::allows('inventory.correct', $product) && ! $product->archived_at ? route('shop.inventory.correct', $product) : null;
    }

    public function movements(Request $request): Response
    {
        Gate::authorize('inventory.view');
        $filter = $request->validate(['product' => ['nullable', 'integer', 'min:1']]);
        if (isset($filter['product'])) {
            Product::query()->findOrFail($filter['product']);
        }
        $costs = Gate::allows('costs.view');
        $rows = StockMovement::query()->when($filter['product'] ?? null, fn (Builder $query, int $id) => $query->where('product_id', $id))->latest('id')->paginate(30)->withQueryString();
        $products = Product::query()->whereIn('id', $rows->pluck('product_id'))->get(['id', 'name', 'unit'])->keyBy('id');
        $rows->through(function (StockMovement $movement) use ($costs, $products): array {
            $product = $products[$movement->product_id];
            $row = ['id' => $movement->id, 'product' => $product->name, 'unit' => $product->unit, 'quantity' => Exact::quantityText($movement->quantity_delta_milli, $product->unit), 'reason' => $movement->reason, 'posted_at' => $movement->posted_at->toIso8601String()];
            if ($costs) {
                foreach (['purchase', 'transport', 'labor'] as $component) {
                    $row[$component] = Exact::format($movement->{$component.'_delta_cost4'}, 4);
                }
            }

            return $row;
        });

        return Inertia::render('Shop/Inventory/Movements', ['movements' => $rows, 'costs' => $costs, 'links' => $this->links()]);
    }

    private function links(): array
    {
        return ['stock' => route('shop.inventory.index'), 'receipts' => Gate::allows('costs.view') ? route('shop.receipts.index') : null,
            'receive' => Gate::allows('inventory.receive') && Gate::allows('costs.view') ? route('shop.receipts.create') : null,
            'movements' => OptionalTools::on(request()->user()->tenant, 'history') ? route('shop.movements.index') : null,
            'counts' => OptionalTools::on(request()->user()->tenant, 'counts') && Gate::allows('inventory.adjust.propose') ? route('shop.counts.index') : null];
    }
}
