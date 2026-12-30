<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Concerns\BuildsPayments;
use Tests\TestCase;

class SharingTest extends TestCase
{
    use BuildsPayments, LazilyRefreshDatabase;

    /** A published product with a large photo, in a shop buyers can see. */
    private function shown(string $price = '41000'): array
    {
        config(['app.url' => 'https://shop.example.test']);
        Storage::fake('local');
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $path = 'tenants/'.$owner->tenant_id.'/products/11111111-2222-3333-4444-555555555555.png';
        Storage::disk('local')->put($path, Process::run([config('catalog.image_binary'), '-size', '1600x1200', 'gradient:red-yellow', 'png:-'])->throw()->output());
        DB::table('products')->where('id', $item->id)->update(['name' => 'ቡና "Buna" <500 g>', 'image_path' => $path, 'is_published_publicly' => true, 'selling_price' => $price, 'selling_price_minor' => (int) $price * 100]);

        return [$owner, Product::withoutGlobalScopes()->findOrFail($item->id), '/shops/'.$owner->tenant_id.'/products/'.$item->id];
    }

    private function shared(string $url): ?array
    {
        $share = null;
        $this->get($url)->assertOk()->assertInertia(function (Assert $page) use (&$share): void {
            $share = $page->toArray()['props']['share'];
        });

        return $share;
    }

    private function html(TestResponse $response): string
    {
        return $response->getContent();
    }

    public function test_the_page_itself_carries_the_title_price_and_a_small_jpeg(): void
    {
        [$owner, $item, $public] = $this->shown();
        $picture = '/media/products/'.$item->id.'/share.jpg';

        $html = $this->html($this->get($public)->assertOk());

        $this->assertStringContainsString('<meta property="og:title" content="ቡና &quot;Buna&quot; &lt;500 g&gt; · 41,000 ETB">', $html);
        $this->assertStringContainsString('<meta property="og:image" content="https://shop.example.test'.$picture.'">', $html);
        $this->assertStringContainsString('<meta property="og:url" content="https://shop.example.test'.$public.'">', $html);
        $this->assertStringContainsString('<meta property="product:price:amount" content="41000.00">', $html);

        $copy = $this->get($picture)->assertOk()->assertHeader('Content-Type', 'image/jpeg')->streamedContent();
        $size = getimagesizefromstring($copy);
        $this->assertSame([IMAGETYPE_JPEG, 1080, 810], [$size[2], $size[0], $size[1]]);
        $this->assertLessThan(300000, strlen($copy));
    }

    public function test_a_product_hidden_from_buyers_reveals_nothing(): void
    {
        [$owner, $item, $public] = $this->shown();
        $this->get($public)->assertOk();

        foreach (['unpublished' => fn () => DB::table('products')->update(['is_published_publicly' => false]),
            'stopped' => fn () => DB::table('products')->update(['is_published_publicly' => true, 'archived_at' => now()]),
            'hidden shop' => fn () => DB::table('products')->update(['archived_at' => null]) && $owner->tenant->forceFill(['is_public_in_directory' => false])->save()] as $case => $hide) {
            $hide();
            $html = $this->html($this->get($public)->assertNotFound());
            $this->assertStringNotContainsString('og:', $html, $case);
            $this->assertStringNotContainsString('Buna', $html, $case);
            $this->assertStringNotContainsString('41,000', $html, $case);
            $this->get('/media/products/'.$item->id.'/share.jpg')->assertNotFound();
            $this->loginAs($owner->fresh());
            $this->assertNull($this->shared('/shop/products/'.$item->id), $case);
            auth()->logout();
        }
    }

    public function test_every_job_can_share_and_none_of_them_gets_cost_from_it(): void
    {
        [$owner, $item, $public] = $this->shown();
        $owner->tenant->forceFill(['phone' => '0911 000 000'])->save();

        foreach (['owner', 'manager', 'cashier', 'storekeeper', 'accountant'] as $role) {
            $this->loginAs($role === 'owner' ? $owner->fresh() : $this->staff($owner, $role));
            $share = $this->shared('/shop/products/'.$item->id);
            $this->assertSame('https://shop.example.test'.$public, $share['sharing']['link'], $role);
            $this->assertSame(['/media/products/'.$item->id.'/share.jpg', '/media/products/'.$item->id], $share['sharing']['pictures'], $role);
            $this->assertSame('41000.00', $share['product']['price']);
            $this->assertStringNotContainsStringIgnoringCase('cost', json_encode($share));
        }
    }

    public function test_a_buyer_who_is_not_signed_in_can_share_only_what_the_page_shows(): void
    {
        [, , $public] = $this->shown();

        $this->get($public)->assertInertia(fn (Assert $page) => $page->component('Directory/Catalog')->where('sharing.link', 'https://shop.example.test'.$public)
            ->missing('product.image_path')->missing('product.sku')->missing('shop.email'));
    }

    public function test_only_people_who_publish_are_offered_the_switch_on_a_hidden_product(): void
    {
        [$owner, $item] = $this->shown();
        DB::table('products')->update(['is_published_publicly' => false]);

        $this->loginAs($this->staff($owner, 'cashier'));
        $this->get('/shop/products/'.$item->id)->assertInertia(fn (Assert $page) => $page->where('listing.action', null));
        $this->patchJson('/shop/products/'.$item->id.'/publication', ['published' => true, 'lock_version' => 1])->assertForbidden();
        $this->loginAs($this->staff($owner, 'manager'));
        $this->get('/shop/products/'.$item->id)->assertInertia(fn (Assert $page) => $page->where('listing.action', fn (?string $url) => $url !== null));
    }
}
