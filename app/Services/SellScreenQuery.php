<?php

namespace App\Services;

use App\Models\Category;
use App\Models\InventoryBatchItem;
use App\Models\Product;
use App\Support\Exact;
use App\Support\TenantContext;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

/** What the Sell screen shows: the shop's sellable products with stock, ranked by how often they sold. No costs. */
class SellScreenQuery
{
    private const TOP = 10;

    public function __construct(private TenantContext $context, private PublicDirectoryQuery $directory, private Keeps $keeps) {}

    /** @return array{products: list<array<string, mixed>>, categories: list<array{id: int, name: string}>, top: list<int>, soldBefore: bool} */
    public function catalog(): array
    {
        $stock = InventoryBatchItem::query()->where('stock_status', 'saleable')
            ->whereHas('batch', fn (Builder $query) => $query->where('posting_status', 'posted')->whereNotNull('available_at'))
            ->groupBy('product_id')->selectRaw('product_id, SUM(qty_remaining_milli) AS saleable')->pluck('saleable', 'product_id');
        $records = Product::query()->whereNull('archived_at')->whereNotNull('selling_price_minor')->whereIn('unit', ['pcs', 'kg'])->orderBy('name')->orderBy('id')
            ->get(['id', 'name', 'sku', 'barcode', 'unit', 'selling_price_minor', 'category_id', 'image_path', 'image_url', 'lock_version', 'low_stock_threshold_milli', 'tenant_id']);
        $sellable = array_flip($records->modelKeys());

        $tenant = $this->context->requireId();
        $sold = DB::table('sale_lines')->join('sales', 'sales.id', '=', 'sale_lines.sale_id')
            ->where('sales.tenant_id', $tenant)->where('sale_lines.tenant_id', $tenant)->whereNotNull('sales.policy_version')
            ->where('sales.sold_at', '>=', now('UTC')->subDays(30))->groupBy('sale_lines.product_id')
            ->orderByRaw('COUNT(DISTINCT sales.id) DESC')->orderByRaw('SUM(sale_lines.qty_milli) DESC')->orderBy('sale_lines.product_id')
            ->pluck('sale_lines.product_id')->map(fn (mixed $id): int => (int) $id)->filter(fn (int $id): bool => isset($sellable[$id]));
        $top = $sold->take(self::TOP)->values()->all();

        // Sellers see who each kept item is for.
        $held = $this->keeps->held($tenant, $records->modelKeys());

        $products = $records->map(function (Product $product) use ($stock, $held): array {
            $saleable = (int) ($stock[$product->id] ?? 0);

            return ['id' => $product->id, 'name' => $product->name, 'sku' => $product->sku, 'barcode' => $product->barcode, 'unit' => $product->unit,
                'selling_price_minor' => (int) $product->selling_price_minor, 'category_id' => $product->category_id,
                'stock' => Exact::quantityText($saleable, $product->unit),
                'kept' => array_map(fn (array $keep): array => ['name' => $keep['name'], 'quantity' => Exact::quantityText($keep['milli'], $product->unit)], $held[$product->id] ?? []),
                'low' => $saleable <= (int) ($product->low_stock_threshold_milli ?? 0),
                'image' => $product->image_path ? route('shop.products.thumb', $product).'?v='.$product->lock_version : $this->directory->image($product->image_url)];
        });

        return [
            'products' => $products->values()->all(),
            'categories' => Category::query()->whereNull('archived_at')->whereIn('id', $records->pluck('category_id')->filter()->unique())->orderBy('name')
                ->get(['id', 'name'])->map(fn (Category $category): array => ['id' => $category->id, 'name' => $category->name])->all(),
            'top' => $top !== [] ? $top : $records->sortByDesc('id')->take(self::TOP)->pluck('id')->values()->all(),
            'soldBefore' => $top !== [],
        ];
    }
}
