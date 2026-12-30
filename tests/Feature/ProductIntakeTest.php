<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\User;
use App\Services\InventoryQuery;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Concerns\BuildsPayments;
use Tests\TestCase;

class ProductIntakeTest extends TestCase
{
    use BuildsPayments, LazilyRefreshDatabase;

    private function owner(): User
    {
        Storage::fake('local');
        $owner = User::factory()->owner()->create();
        $this->loginAs($owner);

        return $owner;
    }

    private function photo(): UploadedFile
    {
        return UploadedFile::fake()->createWithContent('pixel.png', base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAD0lEQVR4nGNgaHAAIQgFABQOAwFgC3rWAAAAAElFTkSuQmCC'));
    }

    /** @param array<string, mixed> $overrides @return array<string, mixed> */
    private function product(array $overrides = []): array
    {
        return $overrides + ['operation_key' => (string) Str::uuid(), 'name' => 'Honey 1 kg', 'selling_price' => '650', 'image' => $this->photo()];
    }

    private function saleable(User $owner, int $product): int
    {
        return $this->withinTenant($owner->tenant, fn (): int => app(InventoryQuery::class)->balance(Product::findOrFail($product))['saleable_milli']);
    }

    public function test_a_name_a_price_and_a_photo_are_enough_and_the_code_is_made_automatically(): void
    {
        $owner = $this->owner();
        $this->withinTenant($owner->tenant, fn () => Product::factory()->create(['sku' => 'P0002']));

        $this->post('/shop/products/add', $this->product())->assertSessionHasNoErrors()->assertRedirect();

        $added = DB::table('products')->where('name', 'Honey 1 kg')->sole();
        $this->assertSame('P0003', $added->sku, 'a code already in use is skipped');
        $this->assertSame('pcs', $added->unit);
        $this->assertSame(65000, (int) $added->selling_price_minor);
        $this->assertFalse((bool) $added->is_published_publicly);
        $this->assertNotNull($added->image_path);
        Storage::disk('local')->assertExists($added->image_path);
        $this->assertSame('P0002', DB::table('products')->where('id', '!=', $added->id)->value('sku'));
        $this->assertDatabaseCount('inventory_batch_items', 0);
    }

    public function test_the_photo_is_required_and_nothing_is_saved_without_it(): void
    {
        $this->owner();

        $this->post('/shop/products/add', $this->product(['image' => null]))->assertRedirect('/shop/products/create')->assertSessionHasErrors(['image' => 'catalogui.photo_needed']);

        $this->assertDatabaseCount('products', 0);
    }

    public function test_a_quantity_needs_what_was_paid_and_becomes_opening_stock(): void
    {
        $owner = $this->owner();

        $this->post('/shop/products/add', $this->product(['quantity' => '24', 'unit_cost' => '']))->assertSessionHasErrors(['unit_cost' => 'retail.cost_needed']);
        $this->post('/shop/products/add', $this->product(['quantity' => '2.5', 'unit_cost' => '10']))->assertSessionHasErrors('quantity');
        $this->assertDatabaseCount('products', 0);
        $this->assertSame([], Storage::disk('local')->allFiles());

        $this->post('/shop/products/add', $this->product(['quantity' => '24', 'unit_cost' => '520', 'warn_below' => '5', 'is_published_publicly' => '1']))->assertSessionHasNoErrors();

        $product = DB::table('products')->sole();
        $this->assertSame(24000, $this->saleable($owner, $product->id));
        $this->assertSame(5000, (int) $product->low_stock_threshold_milli);
        $this->assertTrue((bool) $product->is_published_publicly);
        $this->assertDatabaseHas('inventory_batches', ['source_kind' => 'opening_stock', 'supplier_id' => null]);
        $this->assertDatabaseHas('stock_movements', ['reason' => 'opening_stock', 'quantity_delta_milli' => 24000, 'purchase_delta_cost4' => 124800000, 'actor_id' => $owner->id]);
    }

    public function test_the_same_tap_adds_one_product_once(): void
    {
        $owner = $this->owner();
        $input = $this->product(['quantity' => '3', 'unit_cost' => '5']);

        $this->post('/shop/products/add', $input)->assertRedirect();
        $this->post('/shop/products/add', ['image' => $this->photo()] + $input)->assertRedirect();

        $this->assertDatabaseCount('products', 1);
        $this->assertDatabaseCount('inventory_batch_items', 1);
        $this->assertCount(1, Storage::disk('local')->allFiles());
        $this->post('/shop/products/add', ['name' => 'Another', 'image' => $this->photo()] + $input)->assertSessionHasErrors(['operation' => 'inventory.key_conflict']);
        $this->assertDatabaseCount('products', 1);
    }

    public function test_the_plans_product_limit_still_applies(): void
    {
        $owner = $this->owner();
        $snapshot = $owner->tenant->plan_snapshot_json;
        $snapshot['max_products'] = 0;
        $owner->tenant->forceFill(['plan_snapshot_json' => $snapshot])->save();

        $this->post('/shop/products/add', $this->product())->assertSessionHasErrors(['operation' => 'catalogui.capacity']);

        $this->assertDatabaseCount('products', 0);
    }

    public function test_adding_follows_the_same_permissions_as_the_long_forms(): void
    {
        $owner = $this->owner();
        $this->loginAs($this->staff($owner, 'cashier'));
        $this->post('/shop/products/add', $this->product())->assertForbidden();

        $manager = $this->staff($owner, 'manager');
        $manager->forceFill(['permissions_json' => ['schema_version' => 1, 'denied' => ['inventory.receive', 'catalog.publish']]])->save();
        $this->loginAs($manager->fresh());
        $this->get('/shop/products/create')->assertInertia(fn (Assert $page) => $page->where('canStock', false)->where('permissions.publish', false));
        $this->post('/shop/products/add', $this->product(['quantity' => '2', 'unit_cost' => '1']))->assertForbidden();
        $this->post('/shop/products/add', $this->product(['is_published_publicly' => '1']))->assertForbidden();
        $this->assertDatabaseCount('products', 0);
        $this->post('/shop/products/add', $this->product())->assertSessionHasNoErrors()->assertRedirect();
        $this->assertDatabaseCount('products', 1);
    }

    public function test_new_stock_needs_no_supplier_and_shares_transport_over_what_arrived(): void
    {
        $owner = $this->owner();
        $item = $this->stock($owner);
        $path = '/shop/products/'.$item->id.'/stock';
        $this->loginAs($owner);
        $this->get($path)->assertInertia(fn (Assert $page) => $page->component('Shop/Products/Stock')->where('current', '5'));
        $input = ['operation_key' => (string) Str::uuid(), 'quantity' => '20', 'unit_cost' => '60', 'transport' => '100'];

        $this->post($path, $input)->assertSessionHasNoErrors()->assertRedirect('/shop/products/'.$item->id);
        $this->post($path, $input)->assertRedirect('/shop/products/'.$item->id);

        $this->assertSame(25000, $this->saleable($owner, $item->id));
        $receipt = DB::table('inventory_receipts')->whereNull('supplier_id')->sole();
        $this->assertSame('posted', $receipt->status);
        $this->assertDatabaseHas('inventory_batch_items', ['batch_id' => $receipt->batch_id, 'qty_remaining_milli' => 20000, 'purchase_remaining_cost4' => 12000000, 'transport_remaining_cost4' => 1000000, 'labor_remaining_cost4' => 0, 'landed_unit_cost4' => 650000]);
        $this->assertDatabaseHas('stock_movements', ['reason' => 'supplier_receipt', 'quantity_delta_milli' => 20000, 'actor_id' => $owner->id]);
        $this->get('/shop/receipts')->assertInertia(fn (Assert $page) => $page->where('receipts.data.0.supplier', null));
        $this->get('/shop/receipts/'.$receipt->id)->assertOk();
    }

    public function test_the_supplier_name_is_linked_added_or_kept_as_a_note(): void
    {
        $owner = $this->owner();
        $item = $this->stock($owner);
        $path = '/shop/products/'.$item->id.'/stock';
        $this->loginAs($owner);
        $send = fn (string $name) => $this->post($path, ['operation_key' => (string) Str::uuid(), 'quantity' => '1', 'unit_cost' => '1', 'supplier_name' => $name])->assertSessionHasNoErrors();
        $suppliers = DB::table('suppliers')->count();

        $send('Merkato wholesaler');
        $send('  merkato WHOLESALER ');
        $this->assertSame($suppliers + 1, DB::table('suppliers')->count());
        $this->assertSame(2, DB::table('inventory_receipts')->where('supplier_id', DB::table('suppliers')->where('name', 'Merkato wholesaler')->value('id'))->count());

        $keeper = $this->staff($owner, 'storekeeper');
        $keeper->forceFill(['permissions_json' => ['schema_version' => 1, 'denied' => ['suppliers.manage']]])->save();
        $this->loginAs($keeper->fresh());
        $send('Roadside seller');
        $this->assertSame($suppliers + 1, DB::table('suppliers')->count());
        $this->assertSame('Roadside seller', DB::table('inventory_batches')->orderByDesc('id')->value('notes'));
    }

    public function test_new_stock_is_refused_without_the_right_or_for_another_shops_product(): void
    {
        $owner = $this->owner();
        $item = $this->stock($owner);
        $path = '/shop/products/'.$item->id.'/stock';
        $input = ['operation_key' => (string) Str::uuid(), 'quantity' => '1', 'unit_cost' => '1'];

        $this->loginAs($this->staff($owner, 'cashier'));
        $this->get($path)->assertForbidden();
        $this->postJson($path, $input)->assertForbidden();

        $this->loginAs(User::factory()->owner()->create());
        $this->get($path)->assertNotFound();
        $this->postJson($path, $input)->assertNotFound();

        $this->loginAs($owner);
        $this->postJson($path, ['quantity' => '1', 'unit_cost' => '0'] + $input)->assertUnprocessable()->assertJsonValidationErrors('unit_cost');
        DB::table('products')->where('id', $item->id)->update(['archived_at' => now()]);
        $this->postJson($path, $input)->assertStatus(422);
        $this->assertSame(5000, (int) DB::table('inventory_batch_items')->sum('qty_remaining_milli'));
    }
}
