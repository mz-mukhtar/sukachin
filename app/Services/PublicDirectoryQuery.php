<?php

namespace App\Services;

use App\Models\Category;
use App\Models\Product;
use App\Models\Tenant;
use App\Support\Cities;
use App\Support\Exact;
use App\Support\MapLocation;
use App\Support\OpeningHours;
use App\Support\PlanEligibility;
use App\Support\StandardCategories;
use App\TenantStatus;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Database\Query\JoinClause;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class PublicDirectoryQuery
{
    public const SHOPS_PER_PAGE = 9;

    public const PRODUCTS_PER_SHOP = 6;

    private const FILTERS = ['q' => '', 'category' => '', 'section' => '', 'city' => '', 'area' => '', 'min' => '', 'max' => '', 'stock' => '', 'sort' => ''];

    /** @param  array<string, string>  $filters  any of FILTERS; prices are decimal strings already checked */
    public function home(array $filters = []): array
    {
        $filters = [...self::FILTERS, ...$filters];
        ['q' => $search, 'category' => $category] = $filters;
        // False only while the database is still from before shops could say their area.
        $this->hasAreas = Schema::hasColumn('tenants', 'area');
        $tables = Schema::getTableListing(schemaQualified: false);
        $hasPlans = in_array('staff_invitations', $tables, true);
        $catalog = $hasPlans && in_array('catalog_imports', $tables, true);
        $inventory = in_array('stock_movements', $tables, true);
        $this->keeping = in_array('keeps', $tables, true);
        $shopsQuery = $hasPlans ? $this->shops() : Tenant::query()->whereRaw('1 = 0');
        $pattern = $this->pattern($search);
        if ($search !== '') {
            $shopsQuery->where(function (Builder $matches) use ($catalog, $pattern): void {
                $matches->whereRaw("name like ? escape '!'", [$pattern])
                    ->orWhereHas('products', fn (Builder $items) => $this->published($items, $catalog)->whereRaw("products.name like ? escape '!'", [$pattern]));
            });
        }
        if ($category !== '') {
            $shopsQuery->where('category', $category);
        }
        $this->inPlace($shopsQuery, $filters);
        // Only the categories with something in them, among the shops of that kind and place.
        $sections = $hasPlans ? $this->sections((clone $this->shops())->when($category !== '', fn (Builder $query) => $query->where('category', $category))
            ->tap(fn (Builder $query) => $this->inPlace($query, $filters)), $catalog) : [];
        $section = $sections[$filters['section']] ?? null;
        if ($filters['section'] !== '') {
            $shopsQuery->whereIn('id', $section['shops'] ?? []);
        }

        $count = ['products' => fn (Builder $items) => $this->published($items, $catalog)];
        $counts = (clone $shopsQuery)->select('id')->withCount($count);
        $totals = DB::query()->fromSub($counts, 'directory')->selectRaw('COUNT(*) AS shops, COALESCE(SUM(products_count), 0) AS products')->first();
        $shops = $shopsQuery->select(self::SHOP_FIELDS)
            ->when(in_array('public_shop_contacts', $tables, true), fn ($query) => $query->selectSub(Tenant::confirmedContactFingerprint(), 'confirmed_contact_hash'))
            ->with(['products' => function (Builder|HasMany $items) use ($catalog, $inventory, $search, $pattern): void {
                $this->productFields($items, $catalog, $inventory)
                    ->when($search !== '', fn ($query) => $query->orderByRaw("case when products.name like ? escape '!' then 0 else 1 end", [$pattern]))
                    ->orderBy('name')->orderBy('id')->limit(self::PRODUCTS_PER_SHOP);
            }])
            ->withCount($count)->orderBy('name')->orderBy('id')->paginate(self::SHOPS_PER_PAGE, total: (int) $totals->shops);
        abort_if($shops->currentPage() > $shops->lastPage(), 404);
        $shops->appends($this->given($filters));
        $shops->through(fn (Tenant $shop): array => [
            ...$this->shopData($shop),
            'product_count' => $shop->products_count,
            'products' => $shop->products->map($this->productData(...))->all(),
        ]);

        return ['filters' => $filters, 'shops' => $shops->toArray(), 'stats' => ['shops' => $shops->total(), 'products' => (int) $totals->products],
            'items' => $hasPlans && $inventory ? $this->items($catalog, $filters, $section['ids'] ?? []) : null,
            'sections' => array_values(array_map(fn (array $found): array => ['key' => $found['key'], 'name' => $found['name'], 'count' => $found['count']], $sections)),
            'kinds' => $hasPlans ? $this->shops()->whereNotNull('category')->where('category', '!=', '')->whereHas('products', fn (Builder $items) => $this->published($items, $catalog))
                ->distinct()->orderBy('category')->pluck('category')->all() : [],
            'areas' => $hasPlans && $this->hasAreas ? $this->shops()->whereNotNull('area')->where('area', '!=', '')
                ->when($filters['city'] !== '', fn (Builder $query) => $query->where('city', $filters['city']))
                ->distinct()->orderBy('area')->limit(50)->pluck('area')->all() : []];
    }

    /** The filters that say something, for the addresses of the next pages. */
    private function given(array $filters): array
    {
        return array_filter($filters, fn (string $value): bool => $value !== '');
    }

    /**
     * The town and neighbourhood a buyer asked for. A shop that has not chosen its town yet is still
     * found when its written address names it.
     */
    private function inPlace(Builder $shops, array $filters): void
    {
        if ($filters['city'] !== '') {
            $named = $this->pattern(Cities::NAMES[$filters['city']]);
            $shops->where(function (Builder $matches) use ($filters, $named): void {
                if (! $this->hasAreas) {
                    $matches->whereRaw("address like ? escape '!'", [$named]);

                    return;
                }
                $matches->where('city', $filters['city'])
                    ->orWhere(fn (Builder $unsaid) => $unsaid->whereNull('city')->whereRaw("address like ? escape '!'", [$named]));
            });
        }
        if ($filters['area'] !== '') {
            $pattern = $this->pattern($filters['area']);
            $shops->where(function (Builder $matches) use ($pattern): void {
                $matches->whereRaw("address like ? escape '!'", [$pattern])
                    ->when($this->hasAreas, fn (Builder $query) => $query->orWhereRaw("area like ? escape '!'", [$pattern]));
            });
        }
    }

    public const ITEMS_PER_PAGE = 24;

    /** False only while the database is still from before items could be kept. */
    private bool $keeping = true;

    private bool $hasAreas = false;

    /** Every shop's products on one page, what is in stock first. A buyer looks for things before shops. */
    private function items(bool $catalog, array $filters, array $inSection): array
    {
        $shops = $this->shops()->when($filters['category'] !== '', fn (Builder $query) => $query->where('category', $filters['category']))
            ->tap(fn (Builder $query) => $this->inPlace($query, $filters));
        // Prices are compared in cents, as whole numbers.
        $price = 'COALESCE(selling_price_minor, selling_price * 100)';
        $cents = fn (string $value): int => Exact::parse($value, 2, Exact::MONEY_MAX);

        $items = $this->productFields(Product::query(), $catalog)->whereIn('tenant_id', (clone $shops)->select('id'))
            ->selectSub(DB::table('tenants')->select('name')->whereColumn('tenants.id', 'products.tenant_id'), 'shop_name')
            ->selectSub(DB::table('tenants')->select('category')->whereColumn('tenants.id', 'products.tenant_id'), 'shop_category')
            ->when($filters['q'] !== '', fn ($query) => $query->whereRaw("products.name like ? escape '!'", [$this->pattern($filters['q'])]))
            ->when($filters['section'] !== '', fn ($query) => $query->whereIn('category_id', $inSection))
            ->when($filters['min'] !== '', fn ($query) => $query->whereRaw("$price >= ?", [$cents($filters['min'])]))
            ->when($filters['max'] !== '', fn ($query) => $query->whereRaw("$price <= ?", [$cents($filters['max'])]))
            ->when($filters['stock'] !== '', fn ($query) => $query->whereExists($this->stock(true, false)));
        match ($filters['sort']) {
            'price_asc' => $items->orderByRaw("$price asc"),
            'price_desc' => $items->orderByRaw("$price desc"),
            // What is in stock first, and among that what has a photo to look at.
            default => $items->orderByDesc('has_stock')->orderByRaw('case when image_url is null'.($catalog ? ' and image_path is null' : '').' then 1 else 0 end'),
        };

        return $items->orderByDesc('id')->simplePaginate(self::ITEMS_PER_PAGE, pageName: 'items')
            ->appends($this->given($filters))
            ->through(fn (Product $product): array => $this->productData($product) + ['shop_id' => (int) $product->tenant_id, 'shop' => (string) $product->shop_name, 'shop_category' => $product->shop_category])->toArray();
    }

    /**
     * The product categories buyers can choose, fullest first. The same ready name, or the same
     * written name, in several shops is one category.
     *
     * @return array<string, array{key: string, name: string, count: int, ids: list<int>, shops: list<int>}>
     */
    private function sections(Builder $shops, bool $catalog): array
    {
        $rows = Category::query()->withoutGlobalScope('tenant')->whereIn('tenant_id', $shops->select('id'))
            ->when($catalog, fn (Builder $query) => $query->whereNull('archived_at'))
            ->withCount(['products' => fn (Builder $items) => $this->published($items, $catalog)->whereColumn('products.tenant_id', 'categories.tenant_id')])
            ->get();
        $sections = [];
        foreach ($rows as $row) {
            if (! $row->products_count) {
                continue;
            }
            $key = StandardCategories::keyOf($row->standard_key, $row->name) ?? 'n:'.mb_strtolower(trim($row->name));
            $sections[$key] ??= ['key' => $key, 'name' => $row->name, 'count' => 0, 'ids' => [], 'shops' => []];
            $sections[$key]['count'] += (int) $row->products_count;
            $sections[$key]['ids'][] = (int) $row->id;
            $sections[$key]['shops'][] = (int) $row->tenant_id;
        }
        uasort($sections, fn (array $a, array $b): int => [$b['count'], $a['name']] <=> [$a['count'], $b['name']]);

        return $sections;
    }

    private const SHOP_FIELDS = ['id', 'name', 'slug', 'description', 'category', 'phone', 'email', 'address', 'logo'];

    /** Whether buyers can see this shop at all. */
    public function showsShop(int $id): bool
    {
        return $this->shops()->whereKey($id)->exists();
    }

    private function pattern(string $text): string
    {
        return '%'.strtr($text, ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
    }

    private function shops(): Builder
    {
        return $this->withDirectoryPlan(Tenant::query())->where('status', TenantStatus::Active->value)->where('is_public_in_directory', true);
    }

    private function published(Builder|HasMany $items, bool $catalog): Builder|HasMany
    {
        return $items->withoutGlobalScope('tenant')->where('is_published_publicly', true)
            ->when($catalog, fn ($query) => $query->whereNull('archived_at'));
    }

    private function productFields(Builder|HasMany $items, bool $catalog = true, bool $inventory = true): Builder|HasMany
    {
        return $this->published($items, $catalog)->select(['id', 'tenant_id', 'name', 'description', 'unit', 'selling_price', 'image_url'])
            ->when($catalog, fn ($query) => $query->addSelect('image_path'))
            ->when($inventory, fn ($query) => $query->addSelect('selling_price_minor'))
            ->selectSub($this->stock($inventory, true), 'unresolved_stock')
            ->when($inventory, fn ($q) => $q->selectSub($this->stock(true, false), 'has_stock'))
            // How much of it other buyers have asked the shop to keep, and how much there is.
            ->when($inventory && $this->keeping, fn ($q) => $q
                ->selectSub(DB::table('keeps')->whereColumn('keeps.product_id', 'products.id')->where('keeps.status', 'kept')->where('keeps.expires_at', '>', now())->selectRaw('SUM(keeps.quantity_milli)'), 'held_milli')
                ->selectSub($this->stock(true, false)->select(DB::raw('SUM(stock.qty_remaining_milli)'))->limit(1), 'saleable_milli'));
    }

    private function stock(bool $hasInventorySchema, bool $legacy): QueryBuilder
    {
        return DB::table('inventory_batch_items as stock')
            ->join('inventory_batches as batch', function (JoinClause $join): void {
                $join->on('batch.id', '=', 'stock.batch_id')->on('batch.tenant_id', '=', 'stock.tenant_id');
            })
            ->whereColumn('stock.product_id', 'products.id')->whereColumn('stock.tenant_id', 'products.tenant_id')
            ->when($hasInventorySchema && $legacy, fn ($query) => $query->where('stock.stock_status', 'legacy'))
            ->when($legacy, fn ($query) => $query->where('stock.qty_remaining', '>', 0),
                fn ($query) => $query->where('batch.posting_status', 'posted')->whereNotNull('batch.available_at')
                    ->where('stock.stock_status', 'saleable')->where('stock.qty_remaining_milli', '>', 0))
            ->selectRaw('1')->limit(1);
    }

    private function shopData(Tenant $shop): array
    {
        return [
            'id' => $shop->id,
            'name' => $shop->name,
            'slug' => $shop->slug,
            'description' => $shop->description,
            'category' => $shop->category,
            'phone' => $shop->hasConfirmedContact() ? $this->phone($shop->phone) : null,
            'address' => $shop->address,
            'picture' => ShopPicture::owned($shop->logo, (int) $shop->id) ? route('public.shop-picture', ['id' => $shop->id, 'v' => ShopPicture::version($shop->logo)], false) : null,
            'picture_wide' => str_ends_with((string) $shop->logo, '-w.jpg'),
        ];
    }

    private function productData(Product $product): array
    {
        $allKept = (int) $product->held_milli > 0 && (int) $product->saleable_milli <= (int) $product->held_milli;

        return [
            'id' => $product->id,
            'name' => $product->name,
            'description' => $product->description,
            'unit' => $product->unit,
            'price' => $product->selling_price_minor === null ? $product->selling_price : Exact::format((int) $product->selling_price_minor, 2),
            'image_url' => $product->image_path ? route('public.product-image', $product->id) : $this->image($product->image_url),
        ]
            // Small copies for slow connections; the address changes with the photo, so a phone may keep them.
            + ($product->image_path ? ['card' => route('public.product-card', ['id' => $product->id, 'v' => substr(md5($product->image_path), 0, 8)], false)] : [])
            + ['availability' => $product->unresolved_stock ? 'ask_shop' : (! $product->has_stock ? 'out_of_stock' : ($allKept ? 'kept' : 'in_stock'))];
    }

    public function visibleProduct(int $id): Builder
    {
        return $this->productFields(Product::query())->whereKey($id)
            ->whereIn('tenant_id', $this->shops()->select('id'));
    }

    public function profile(int $shopId, ?int $productId = null, string $search = ''): ?array
    {
        $shop = $this->shops()->whereKey($shopId)->select([...self::SHOP_FIELDS, 'map_location', 'working_hours', 'publish_working_hours', 'open_times'])
            ->selectSub(Tenant::confirmedContactFingerprint(), 'confirmed_contact_hash')->first();
        if (! $shop) {
            return null;
        }
        $days = array_flip(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Mon-Fri']);
        // Hours written as text before stay on show until the owner saves opening and closing times.
        $hours = $shop->publish_working_hours && ! $shop->open_times ? array_filter(array_intersect_key($shop->working_hours ?? [], $days), fn ($value) => is_string($value) && $value !== '') : [];
        $details = ['shop' => [...$this->shopData($shop), 'hours' => $hours, 'open' => OpeningHours::state($shop->open_times), 'times' => $shop->open_times,
            // The phone's own map app does the work; no key and nothing to pay. Without the shop's own spot it can only search the words.
            'map' => $shop->map_location ? MapLocation::directions($shop->map_location)
                : ($shop->address ? 'https://www.google.com/maps/search/?api=1&query='.rawurlencode($shop->name.', '.$shop->address) : null),
            'map_exact' => (bool) $shop->map_location]];
        if ($productId !== null) {
            $product = $this->visibleProduct($productId)->where('tenant_id', $shopId)->first();

            return $product ? [...$details, 'product' => $this->productData($product)] : null;
        }

        $products = $this->productFields($shop->products())
            ->when($search !== '', fn ($query) => $query->whereRaw("products.name like ? escape '!'", [$this->pattern($search)]))
            ->orderByDesc('has_stock')->orderBy('name')->orderBy('id')->paginate(12);
        if ($products->currentPage() > $products->lastPage()) {
            return null;
        }

        if ($search !== '') {
            $products->appends(['q' => $search]);
        }

        return [...$details, 'q' => $search, 'products' => $products->through($this->productData(...))->toArray()];
    }

    /**
     * The address to send, and where this phone can fetch the photo, for a product on its public page.
     * The paths are relative, so the picture is read from the same site the page came from.
     *
     * @param  array<string, mixed>  $shown  one product as `profile()` shows it
     * @return array{link: string, pictures: list<string>}
     */
    public function sharing(int $shopId, array $shown): array
    {
        $link = $this->canonicalUrl((new Product)->forceFill(['id' => $shown['id'], 'tenant_id' => $shopId])) ?? route('directory.product', [$shopId, $shown['id']]);
        $stored = $shown['image_url'] === route('public.product-image', $shown['id']);

        return ['link' => $link, 'pictures' => $stored
            ? [route('public.product-share-image', $shown['id'], false), route('public.product-image', $shown['id'], false)]
            : array_values(array_filter([$shown['image_url']]))];
    }

    public function canonicalUrl(Product $product): ?string
    {
        $origin = rtrim((string) config('app.url'), '/');
        $parts = parse_url($origin);
        if (! is_array($parts) || ($parts['scheme'] ?? null) !== 'https' || empty($parts['host'])
            || array_diff(array_keys($parts), ['scheme', 'host', 'port']) || ! filter_var($origin, FILTER_VALIDATE_URL)) {
            return null;
        }

        return $origin.route('directory.product', [$product->tenant_id, $product->id], false);
    }

    public function shopBlocker(Tenant $tenant): ?string
    {
        if ($tenant->status !== TenantStatus::Active->value) {
            return 'inactive_shop';
        }
        if (! $this->withDirectoryPlan(Tenant::query()->whereKey($tenant->id))->exists()) {
            return 'directory_plan';
        }

        return $tenant->is_public_in_directory ? null : 'hidden_shop';
    }

    private function withDirectoryPlan(Builder $shops): Builder
    {
        $sqlite = $shops->getConnection()->getDriverName() === 'sqlite';
        foreach (['schema_version', 'max_users', 'max_products'] as $key) {
            $type = $sqlite ? "json_type(plan_snapshot_json, '$.$key')" : "json_type(json_extract(plan_snapshot_json, '$.$key'))";
            $shops->whereRaw("lower($type) = 'integer'")->where("plan_snapshot_json->$key", '>=', 0);
        }
        $features = "json_extract(plan_snapshot_json, '$.features')";
        if ($sqlite) {
            $placeholders = implode(',', array_fill(0, count(PlanEligibility::FEATURES), '?'));
            $shops->whereRaw("not exists (select 1 from json_each(plan_snapshot_json, '$.features') where key not in ($placeholders) or type not in ('true','false'))", PlanEligibility::FEATURES);
        } else {
            $paths = [];
            foreach (PlanEligibility::FEATURES as $feature) {
                $paths[] = "'$.$feature'";
                $type = "json_type(json_extract($features, '$.$feature'))";
                $shops->whereRaw("($type is null or $type = 'BOOLEAN')");
            }
            $shops->whereRaw("json_length(json_remove($features, ".implode(',', $paths).')) = 0');
        }

        return $shops->whereNotNull('plan_id')->where('plan_snapshot_json->schema_version', 1)->where('plan_snapshot_json->features->live_showcase', true)
            ->where('assignment_starts_at', '<=', now())->where(fn (Builder $query) => $query->whereNull('assignment_ends_at')->orWhere('assignment_ends_at', '>', now()));
    }

    private function phone(?string $phone): ?string
    {
        return $phone !== null && preg_match('/\A\+?[0-9][0-9 ()-]{5,30}\z/', $phone)
            ? preg_replace('/[^+0-9]/', '', $phone) : null;
    }

    public function image(?string $url): ?string
    {
        if ($url === null || strlen($url) > 2048 || preg_match('/[\x00-\x20]/', $url)) {
            return null;
        }
        if (str_starts_with($url, '/') && ! str_starts_with($url, '//') && ! str_contains($url, '\\')) {
            return $url;
        }
        $parts = parse_url($url);

        return $parts !== false && ($parts['scheme'] ?? null) === 'https' && ! empty($parts['host'])
            && ! isset($parts['user']) && ! isset($parts['pass']) ? $url : null;
    }
}
