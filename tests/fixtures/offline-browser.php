<?php

use App\Models\Product;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Models\User;
use App\Services\CatalogService;
use App\Services\InventoryService;
use App\Services\RetailLedger;
use App\Support\TenantContext;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

$database = (string) getenv('DB_DATABASE');
if (getenv('ETHIONEXT_BROWSER_FIXTURE') !== '1' || getenv('DB_CONNECTION') !== 'sqlite' || ! preg_match('~\A/tmp/ethionext-phase3-[a-zA-Z0-9_]+/browser\.sqlite\z~', $database) || ! is_file($database)) {
    throw new RuntimeException('Use only the existing disposable browser fixture.');
}
require __DIR__.'/../../vendor/autoload.php';
$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
if (config('database.default') !== 'sqlite' || config('database.connections.sqlite.database') !== $database || ! str_starts_with(storage_path(), dirname($database).'/')) {
    throw new RuntimeException('Browser fixture is not isolated.');
}

$shop = Tenant::factory()->create(['name' => 'Z Offline counter', 'slug' => 'offline-fixture', 'is_public_in_directory' => false]);
$owner = User::factory()->owner()->create(['tenant_id' => $shop->id, 'name' => 'Hana', 'username' => 'offline-owner', 'email' => 'offline-owner@example.test', 'password' => 'Offline-Owner-123']);
User::factory()->create(['tenant_id' => $shop->id, 'role' => 'cashier', 'name' => 'Abel', 'username' => 'offline-cashier', 'email' => 'offline-cashier@example.test', 'password' => 'Offline-Cashier-123']);
$info = $app->make(TenantContext::class)->runForUser($owner, function () use ($owner, $app, $shop): array {
    $inventory = $app->make(InventoryService::class);
    $supplier = Supplier::factory()->create()->id;
    foreach (['Counter', 'Back'] as $till) {
        $app->make(RetailLedger::class)->drawer($owner, 'till.create', ['operation_key' => (string) Str::uuid(), 'name' => $till]);
    }
    $ids = [];
    foreach ([['Off coffee', '420', '300', '10'], ['Off soap', '45', '30', '10'], ['Off last', '100', '60', '1'], ['Off sugar', '95.35', '70', '40']] as $index => [$name, $price, $cost, $quantity]) {
        $product = $app->make(CatalogService::class)->product($owner, ['name' => $name, 'sku' => 'OFF-'.$index, 'unit' => $name === 'Off sugar' ? 'kg' : 'pcs', 'selling_price' => $price]);
        $draft = $inventory->draft($owner, ['operation_key' => (string) Str::uuid(), 'supplier_id' => $supplier, 'received_date' => '2026-12-01', 'transport_total' => '0', 'labor_total' => '0',
            'lines' => [['product_id' => $product->id, 'unit' => $product->unit, 'quantity' => $quantity, 'unit_purchase_cost' => $cost, 'stock_status' => 'saleable']]]);
        $inventory->post($owner, $draft->id, 1, (string) Str::uuid());
        $ids[$name] = $product->id;
        if ($name === 'Off coffee') {
            $file = dirname((string) getenv('DB_DATABASE')).'/offline-product.png';
            exec(escapeshellarg(config('catalog.image_binary')).' -size 800x600 gradient:#6b3f22-#f3e4d7 '.escapeshellarg($file));
            $path = "tenants/{$shop->id}/products/".Str::uuid().'.png';
            Storage::disk('local')->put($path, file_get_contents($file));
            Product::query()->whereKey($product->id)->update(['image_path' => $path]);
        }
    }

    return ['tenant' => $shop->id, 'products' => $ids];
});
file_put_contents(dirname($database).'/offline-info.json', json_encode($info, JSON_THROW_ON_ERROR));
echo "Offline browser fixture ready.\n";
