<?php

use App\Models\Supplier;
use App\Models\Tenant;
use App\Models\User;
use App\Services\CatalogService;
use App\Services\InventoryService;
use App\Support\TenantContext;
use Illuminate\Contracts\Console\Kernel;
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

$shop = Tenant::factory()->create(['name' => 'Z Sell screen counter', 'slug' => 'sell-screen-fixture', 'is_public_in_directory' => false]);
$owner = User::factory()->owner()->create(['tenant_id' => $shop->id, 'email' => 'sell-owner@example.test', 'password' => 'Sell-Owner-123']);
$cashier = User::factory()->create(['tenant_id' => $shop->id, 'role' => 'cashier', 'email' => 'sell-cashier@example.test', 'password' => 'Sell-Cashier-123']);
$info = $app->make(TenantContext::class)->runForUser($owner, function () use ($owner, $app, $shop): array {
    $ids = [];
    $inventory = $app->make(InventoryService::class);
    $supplier = Supplier::factory()->create()->id;
    foreach ([['Sell coffee', '420', '300', '40'], ['Sell soap', '45', '30', '40'], ['Sell tea', '60', '40', '40'], ['Sell pasta', '78', '60', '2'], ['Sell candle', '15', '40', '20'], ['Sell sugar', '95', '70', '40'], ['Sell generator', '1250000', '1000000', '2']] as $index => [$name, $price, $cost, $quantity]) {
        $product = $app->make(CatalogService::class)->product($owner, ['name' => $name, 'sku' => 'SELL-'.$index, 'unit' => $name === 'Sell sugar' ? 'kg' : 'pcs', 'selling_price' => $price]);
        $draft = $inventory->draft($owner, ['operation_key' => (string) Str::uuid(), 'supplier_id' => $supplier, 'received_date' => '2026-12-01', 'transport_total' => '0', 'labor_total' => '0',
            'lines' => [['product_id' => $product->id, 'unit' => $product->unit, 'quantity' => $quantity, 'unit_purchase_cost' => $cost, 'stock_status' => 'saleable']]]);
        $inventory->post($owner, $draft->id, 1, (string) Str::uuid());
        $ids[$name] = $product->id;
    }

    // A product that has never had stock, to scan as sold out.
    $app->make(CatalogService::class)->product($owner, ['name' => 'Sell empty', 'sku' => 'SELL-EMPTY', 'unit' => 'pcs', 'selling_price' => '10']);

    return ['tenant' => $shop->id, 'products' => $ids];
});
file_put_contents(dirname($database).'/sell-info.json', json_encode($info, JSON_THROW_ON_ERROR));
echo "Sell screen browser fixture ready.\n";
