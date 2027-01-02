<?php

namespace App\Http\Controllers\Shop;

use App\Http\Controllers\Controller;
use App\Http\Requests\AddProductRequest;
use App\Http\Requests\CatalogRequest;
use App\Models\Category;
use App\Models\Product;
use App\Models\Tenant;
use App\Services\CashCheckout;
use App\Services\CatalogCsv;
use App\Services\CatalogPayload;
use App\Services\CatalogService;
use App\Services\InventoryQuery;
use App\Services\ProductHistory;
use App\Services\ProductIntake;
use App\Services\ProductMedia;
use App\Services\PublicDirectoryQuery;
use App\Support\Exact;
use App\Support\PlanEligibility;
use App\Support\StandardCategories;
use App\Support\TenantContext;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class CatalogController extends Controller
{
    public function index(Request $request, CatalogPayload $payload, TenantContext $context, PlanEligibility $plans, CatalogCsv $csv, ProductIntake $intake): Response
    {
        Gate::authorize('catalog.view');
        $filters = $request->validate(['search' => ['nullable', 'string', 'max:100'], 'category' => ['nullable', 'integer', 'min:1'], 'status' => ['nullable', Rule::in(['active', 'archived', 'published', 'unpublished'])], 'sort' => ['nullable', Rule::in(['name', 'sku', 'selling_price', 'created_at'])], 'direction' => ['nullable', Rule::in(['asc', 'desc'])], 'add' => ['nullable', Rule::in(['stock'])]]);
        $query = Product::query()->with('category:id,name')->when($filters['search'] ?? null, fn (Builder $q, string $term) => $q->where(fn (Builder $search) => $search->whereLike('name', '%'.$term.'%')->orWhereLike('sku', '%'.$term.'%')->orWhereLike('barcode', '%'.$term.'%')))
            ->when($filters['category'] ?? null, fn (Builder $q, int $id) => $q->where('category_id', $id));
        $status = $filters['status'] ?? 'active';
        $query->when($status === 'archived', fn (Builder $q) => $q->whereNotNull('archived_at'), fn (Builder $q) => $q->whereNull('archived_at'));
        if (in_array($status, ['published', 'unpublished'], true)) {
            $query->where('is_published_publicly', $status === 'published');
        }
        $tenant = Tenant::query()->findOrFail($context->requireId());

        $used = $plans->productCount($tenant);

        return Inertia::render('Shop/Products/Index', [
            'products' => $query->orderBy($filters['sort'] ?? 'name', $filters['direction'] ?? 'asc')->orderBy('id')->paginate(20)->withQueryString()->through(fn (Product $product) => $payload->product($product)),
            'categories' => Category::query()->orderBy('name')->limit(500)->get(['id', 'name'])->map->only(['id', 'name']),
            'atProductLimit' => $used >= $tenant->plan_snapshot_json['max_products'],
            'shopBlocker' => app(PublicDirectoryQuery::class)->shopBlocker($tenant),
            'adding' => isset($filters['add']) && $intake->mayReceive($request->user()),
            'filters' => $filters, 'permissions' => $this->permissions() + ['export' => $csv->canExport($request->user())], 'capacity' => Gate::allows('plans.view_assignment') ? ['used' => $used, 'limit' => $tenant->plan_snapshot_json['max_products']] : null,
            'routes' => ['index' => route('shop.products.index'), 'create' => route('shop.products.create'), 'import' => route('shop.imports.index'), 'export' => route('shop.imports.export'), 'receive' => route('shop.receipts.create')],
        ]);
    }

    public function create(ProductMedia $media): Response
    {
        Gate::authorize('catalog.manage');

        return $this->form(null, $media);
    }

    public function edit(Product $product, ProductMedia $media): Response
    {
        Gate::authorize('update', $product);

        return $this->form($product, $media);
    }

    public function show(Request $request, Product $product, CatalogPayload $payload, ProductMedia $media, InventoryQuery $inventory, ProductIntake $intake, ProductHistory $history): Response
    {
        Gate::authorize('view', $product);
        $product->load('category:id,name');
        $balance = Gate::allows('inventory.view', $product) ? $inventory->balance($product) : null;
        // Sharing uses only what a buyer can already see, so it never carries cost and every job may use it.
        $directory = app(PublicDirectoryQuery::class);
        $shown = $directory->profile((int) $product->tenant_id, (int) $product->id);

        return Inertia::render('Shop/Products/Show', ['product' => $payload->product($product, true), 'listing' => $this->listing($product), 'correctUrl' => Gate::allows('inventory.correct', $product) && ! $product->archived_at ? route('shop.inventory.correct', $product) : null,
            'stock' => $balance && ! $balance['legacy_pending'] ? Exact::quantityText($balance['saleable_milli'], $product->unit) : null,
            'stockUrl' => ! $product->archived_at && in_array($product->unit, ['pcs', 'kg'], true) && $intake->mayReceive($request->user()) ? route('shop.products.stock', $product) : null,
            'history' => $history->recent($request->user(), $product),
            'share' => $shown ? $shown + ['sharing' => $directory->sharing((int) $product->tenant_id, $shown['product'])] : null,
            'permissions' => $this->permissions(), 'mediaAvailable' => $media->available(), 'indexUrl' => route('shop.products.index')]);
    }

    public function label(Product $product, PublicDirectoryQuery $directory): Response
    {
        Gate::authorize('view', $product);
        Gate::authorize('update', $product);
        Gate::authorize('catalog.publish', $product);
        abort_if($product->archived_at, 404);
        $url = $directory->canonicalUrl($product);
        abort_unless($url, 409, 'directory.origin');
        // Staff scan these to sell, so a product buyers cannot see has a label too. Its address shows buyers nothing.
        $visible = $directory->visibleProduct($product->id)->where('tenant_id', $product->tenant_id)->exists();

        return Inertia::render('Shop/Products/Label', ['name' => $product->name, 'shop' => $product->tenant->name, 'url' => $url, 'visible' => $visible, 'back' => route('shop.products.show', $product),
            'stickersUrl' => route('shop.products.stickers', ['product' => $product->id])]);
    }

    /** Stickers for many products at once. The address inside each QR code is the one the scanner reads. */
    public function stickers(Request $request, PublicDirectoryQuery $directory, TenantContext $context): Response
    {
        Gate::authorize('catalog.manage');
        Gate::authorize('catalog.publish');
        $chosen = $request->validate(['product' => ['nullable', 'integer', 'min:1']])['product'] ?? null;
        $products = Product::query()->whereNull('archived_at')->orderBy('name')->orderBy('id')->get(['id', 'tenant_id', 'name'])
            ->map(fn (Product $product): array => ['id' => $product->id, 'name' => $product->name, 'url' => $directory->canonicalUrl($product)]);

        return Inertia::render('Shop/Products/Stickers', ['shop' => Tenant::query()->findOrFail($context->requireId())->name,
            'products' => $products->filter(fn (array $product): bool => $product['url'] !== null)->values(), 'needsOrigin' => $products->contains('url', null),
            'chosen' => $chosen === null ? null : (int) $chosen, 'back' => $chosen === null ? route('shop.products.index') : route('shop.products.show', $chosen)]);
    }

    public function preview(Product $product, CatalogPayload $payload): Response
    {
        Gate::authorize('view', $product);
        Gate::authorize('update', $product);

        return Inertia::render('Shop/Products/Preview', [
            'product' => [
                'name' => $product->name, 'description' => $product->description, 'unit' => $product->unit,
                'price' => $payload->price($product),
                'image_url' => $payload->imageUrl($product),
            ],
            'listing' => $this->listing($product),
        ]);
    }

    /** @return array<string, mixed> */
    private function listing(Product $product): array
    {
        $blocker = app(PublicDirectoryQuery::class)->shopBlocker($product->tenant);
        $canPreview = Gate::allows('update', $product) && Gate::allows('view', $product);

        $labelable = $canPreview && Gate::allows('catalog.publish', $product) && ! $product->archived_at;
        $canonical = $labelable ? app(PublicDirectoryQuery::class)->canonicalUrl($product) : null;
        $url = $product->is_published_publicly && ! $blocker ? $canonical : null;

        return [
            'publicUrl' => $url,
            'labelUrl' => $canonical ? route('shop.products.label', $product) : null,
            'needsOrigin' => $labelable && ! $canonical,
            'published' => (bool) $product->is_published_publicly,
            'archived' => $product->archived_at !== null,
            'blocker' => $blocker,
            'preview' => $canPreview ? route('shop.products.preview', $product) : null,
            'details' => route('shop.products.show', $product),
            'action' => $canPreview && ! $product->archived_at && Gate::allows('catalog.publish', $product) ? route('shop.products.publication', $product) : null,
            'version' => $product->lock_version,
            'settings' => $blocker === 'hidden_shop' && Gate::allows('shop.settings.update') && Gate::allows('shop.publish') ? route('shop.settings') : null,
        ];
    }

    public function publication(Request $request, Product $product, CatalogService $catalog): RedirectResponse
    {
        Gate::authorize('update', $product);
        Gate::authorize('catalog.publish', $product);
        $data = $request->validate(['published' => ['required', 'boolean'], 'lock_version' => ['required', 'integer', 'min:1', 'max:4294967294']]);
        $catalog->setPublication($request->user(), $product, (bool) $data['published'], (int) $data['lock_version']);

        return redirect()->route('shop.products.show', $product)->with('status', 'catalogui.publication_saved');
    }

    public function store(CatalogRequest $request, CatalogService $catalog): RedirectResponse
    {
        $product = $catalog->product($request->user(), $request->validated());

        return redirect()->route('shop.products.show', $product)->with('status', $this->savedStatus($product));
    }

    public function add(AddProductRequest $request, ProductIntake $intake): RedirectResponse
    {
        $result = $intake->add($request->user(), $request->safe()->except(['image', 'operation_key']), $request->file('image'), $request->validated('operation_key'));
        $product = Product::query()->findOrFail($result['id']);

        return redirect()->route('shop.products.show', $product)->with('status', $this->savedStatus($product));
    }

    public function update(CatalogRequest $request, Product $product, CatalogService $catalog): RedirectResponse
    {
        Gate::authorize('update', $product);
        $saved = $catalog->product($request->user(), $request->validated(), $product);

        return redirect()->route('shop.products.show', $saved)->with('status', $this->savedStatus($saved));
    }

    public function lifecycle(CatalogRequest $request, Product $product, CatalogService $catalog): RedirectResponse
    {
        Gate::authorize('update', $product);
        $catalog->lifecycle($request->user(), $product, $request->validated());

        return redirect()->route('shop.products.show', $product)->with('status', 'catalogui.saved');
    }

    private function savedStatus(Product $product): string
    {
        if (! Gate::allows('costs.view', $product)) {
            return 'catalogui.saved';
        }
        $cost = app(InventoryQuery::class)->latestUnitCost4($product->id);
        [$rate, $mode] = CashCheckout::taxTerms($product->tenant);
        $net = Exact::tax((int) $product->selling_price_minor, 1000, $rate, $mode)['net'];

        return $cost !== null && $cost > $net * 100 ? 'catalogui.saved_below_cost' : 'catalogui.saved';
    }

    private function form(?Product $product, ProductMedia $media): Response
    {
        $product?->load('category:id,name');

        return Inertia::render('Shop/Products/Form', ['product' => $product ? app(CatalogPayload::class)->product($product, true) : null,
            'categories' => Category::query()->whereNull('archived_at')->orderBy('name')->limit(500)->get(['id', 'name'])->map->only(['id', 'name']),
            'added' => Category::query()->get()->map(fn (Category $own) => StandardCategories::keyOf($own->standard_key, $own->name))->filter()->unique()->values(), 'shopKind' => request()->user()->tenant?->category,
            'permissions' => $this->permissions(), 'action' => $product ? route('shop.products.update', $product) : route('shop.products.add'), 'indexUrl' => route('shop.products.index'), 'mediaAvailable' => $media->available(),
            // Whether this person may also say how many are on the shelf and what was paid for them.
            'canStock' => ! $product && app(ProductIntake::class)->mayReceive(request()->user())]);
    }

    /** @return array<string,bool> */
    private function permissions(): array
    {
        return ['manage' => Gate::allows('catalog.manage'), 'publish' => Gate::allows('catalog.publish'), 'import' => Gate::allows('catalog.import')];
    }
}
