<?php

namespace App\Services;

use App\Models\Product;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Models\User;
use App\Support\Exact;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use InvalidArgumentException;
use OverflowException;

/**
 * The two one-screen jobs a shop does with products: adding one (with its photo and what is already on the shelf),
 * and taking in new stock. Both go through the same services, and the same exact money and stock rules, as the long forms.
 */
class ProductIntake
{
    public function __construct(private RetailLedger $ledger, private CatalogService $catalog, private InventoryService $inventory, private ProductMedia $media) {}

    /** Who may type a stock quantity and what was paid for it. */
    public function mayReceive(User $actor): bool
    {
        return $this->ledger->access->allows($actor, 'inventory.receive') && $this->ledger->access->allows($actor, 'costs.view');
    }

    /**
     * Saves the product, its opening stock and its photo together or not at all. The same key adds one product once.
     *
     * @param  array<string, mixed>  $data
     * @return array{id: int, replay: bool}
     */
    public function add(User $actor, array $data, ?UploadedFile $photo, string $key): array
    {
        $unit = $data['unit'] ?? 'pcs';
        $stock = $this->amounts($data['quantity'] ?? null, $data['unit_cost'] ?? null, $unit);
        $meaning = [$data, $photo ? hash_file('sha256', $photo->getRealPath()) : null];

        return $this->ledger->run($actor, 'product.add', $key, $meaning, function (User $user) use ($stock): void {
            abort_unless($this->ledger->access->allows($user, 'catalog.manage') && (! $stock || $this->mayReceive($user)), 403);
        }, function (User $user, Tenant $tenant) use ($data, $unit, $stock, $photo): int {
            $code = trim((string) ($data['sku'] ?? ''));
            $product = $this->catalog->product($user, [
                'name' => $data['name'], 'selling_price' => $data['selling_price'], 'unit' => $unit, 'sku' => $code !== '' ? $code : $this->nextCode(),
                'barcode' => $data['barcode'] ?? null, 'category_id' => $data['category_id'] ?? null, 'category_key' => $data['category_key'] ?? null, 'category_name' => $data['category_name'] ?? null, 'description' => $data['description'] ?? null,
                'is_published_publicly' => (bool) ($data['is_published_publicly'] ?? false), 'specifications' => $data['specifications'] ?? [],
            ] + (array_key_exists('warn_below', $data) ? ['warn_below' => $data['warn_below']] : []));
            if ($stock) {
                $this->inventory->receiveNow($user, ['product_id' => $product->id, 'unit' => $unit, 'transport' => '0', 'supplier_id' => null, 'note' => null] + $stock, (string) Str::uuid(), true);
            }
            if ($photo) {
                $this->media->replace($user, $product, $photo, (int) $product->lock_version);
            }

            return $product->id;
        });
    }

    /**
     * New stock for a product already in the shop.
     *
     * @param  array{quantity: string, unit_cost: string, transport?: ?string, supplier_name?: ?string}  $data
     */
    public function restock(User $actor, Product $product, array $data, string $key): void
    {
        $stock = $this->amounts($data['quantity'], $data['unit_cost'], $product->unit) ?? throw ValidationException::withMessages(['quantity' => 'inventory.positive_quantity']);
        try {
            $transport = Exact::format(Exact::parse((string) ($data['transport'] ?? '') ?: '0', 2, Exact::MONEY_MAX), 2);
        } catch (InvalidArgumentException|OverflowException $exception) {
            throw ValidationException::withMessages(['transport' => $exception->getMessage()]);
        }
        $name = trim((string) ($data['supplier_name'] ?? ''));

        $this->inventory->coordinated($actor, 'inventory.receive', function () use ($actor, $product, $stock, $transport, $name, $key): void {
            [$supplier, $note] = $this->supplier($actor, $name);
            $this->inventory->receiveNow($actor, ['product_id' => $product->id, 'unit' => $product->unit, 'transport' => $transport, 'supplier_id' => $supplier, 'note' => $note] + $stock, $key);
        });
    }

    /** @return array{quantity: string, unit_cost: string}|null null when no stock was given */
    private function amounts(?string $quantity, ?string $cost, string $unit): ?array
    {
        if ($quantity === null || trim($quantity) === '') {
            return null;
        }
        try {
            $milli = Exact::quantity(trim($quantity), $unit, true);
        } catch (InvalidArgumentException|OverflowException $exception) {
            throw ValidationException::withMessages(['quantity' => $exception->getMessage()]);
        }
        if ($milli === 0) {
            return null;
        }
        try {
            $paid = Exact::parse(trim((string) $cost), 4, Exact::COST_MAX);
        } catch (InvalidArgumentException|OverflowException) {
            $paid = 0;
        }
        if ($paid === 0) {
            throw ValidationException::withMessages(['unit_cost' => 'retail.cost_needed']);
        }

        return ['quantity' => Exact::quantityText($milli, $unit), 'unit_cost' => Exact::format($paid, 4)];
    }

    /**
     * A name already on the supplier list is linked. A new one is added when the person may add suppliers,
     * and otherwise kept as a note on the delivery.
     *
     * @return array{?int, ?string}
     */
    private function supplier(User $actor, string $name): array
    {
        if ($name === '') {
            return [null, null];
        }
        $known = Supplier::query()->whereNull('archived_at')->whereRaw('LOWER(name) = ?', [mb_strtolower($name)])->value('id');
        if ($known === null && ! $this->ledger->access->allows($actor, 'suppliers.manage')) {
            return [null, $name];
        }

        return [(int) ($known ?? $this->catalog->directory($actor, 'supplier', ['name' => $name])->getKey()), null];
    }

    /** The next free item code of this shop: P0001, P0002 and so on. Call under the shop lock. */
    private function nextCode(): string
    {
        $number = Product::query()->count();
        do {
            $code = 'P'.str_pad((string) ++$number, 4, '0', STR_PAD_LEFT);
        } while (Product::query()->where(fn ($query) => $query->whereRaw('UPPER(TRIM(sku)) = ?', [$code])->orWhereRaw('UPPER(TRIM(barcode)) = ?', [$code]))->exists());

        return $code;
    }
}
