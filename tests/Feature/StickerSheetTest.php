<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Concerns\BuildsPayments;
use Tests\TestCase;

class StickerSheetTest extends TestCase
{
    use BuildsPayments, LazilyRefreshDatabase;

    public function test_each_sticker_holds_the_address_the_scanner_reads_and_only_this_shops_products(): void
    {
        config(['app.url' => 'https://shop.example.test']);
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $stopped = $this->stock($owner);
        DB::table('products')->where('id', $stopped->id)->update(['archived_at' => now()]);
        $this->stock(User::factory()->owner()->create());
        $this->loginAs($owner);
        $url = 'https://shop.example.test/shops/'.$owner->tenant_id.'/products/'.$item->id;

        $this->get('/shop/products/stickers?product='.$item->id)->assertInertia(fn (Assert $page) => $page->component('Shop/Products/Stickers')
            ->where('products', [['id' => $item->id, 'name' => $item->name, 'url' => $url]])->where('chosen', $item->id)->where('needsOrigin', false));
        $this->open($owner, $owner);
        $this->getJson('/shop/sales/scan?code='.urlencode($url))->assertOk()->assertJsonPath('item.id', $item->id);
    }

    public function test_no_sticker_is_offered_without_a_secure_shop_address(): void
    {
        config(['app.url' => 'http://localhost:8000']);
        $owner = User::factory()->owner()->create();
        $this->stock($owner);
        $this->loginAs($owner);

        $this->get('/shop/products/stickers')->assertInertia(fn (Assert $page) => $page->where('products', [])->where('needsOrigin', true));
    }

    public function test_only_people_who_publish_products_print_stickers(): void
    {
        $owner = User::factory()->owner()->create();
        foreach (['cashier', 'storekeeper', 'accountant'] as $role) {
            $this->loginAs($this->staff($owner, $role));
            $this->get('/shop/products/stickers')->assertForbidden();
        }
        $this->loginAs($this->staff($owner, 'manager'));
        $this->get('/shop/products/stickers')->assertOk();
    }
}
