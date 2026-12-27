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

$shop = Tenant::factory()->create(['name' => 'Z Phase two counter', 'slug' => 'phase-two-fixture', 'is_public_in_directory' => false]);
$owner = User::factory()->owner()->create(['tenant_id' => $shop->id, 'email' => 'phase2-owner@example.test', 'password' => 'Phase2-Owner-123']);
$info = $app->make(TenantContext::class)->runForUser($owner, function () use ($owner, $app): array {
    $product = $app->make(CatalogService::class)->product($owner, ['name' => 'Phase two sugar', 'sku' => 'P2-SUGAR', 'barcode' => 'P2-SUGAR-CODE', 'unit' => 'pcs', 'selling_price' => '30.00']);
    $inventory = $app->make(InventoryService::class);
    $draft = $inventory->draft($owner, ['operation_key' => (string) Str::uuid(), 'supplier_id' => Supplier::factory()->create()->id, 'received_date' => '2026-12-01', 'transport_total' => '0', 'labor_total' => '0',
        'lines' => [['product_id' => $product->id, 'unit' => 'pcs', 'quantity' => '10', 'unit_purchase_cost' => '40', 'stock_status' => 'saleable']]]);
    $inventory->post($owner, $draft->id, 1, (string) Str::uuid());

    return ['product' => $product->id];
});
file_put_contents(dirname($database).'/phase2-info.json', json_encode($info, JSON_THROW_ON_ERROR));
echo "Phase 2 browser fixture ready.\n";
