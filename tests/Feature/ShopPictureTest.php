<?php

namespace Tests\Feature;

use App\Models\Tenant;
use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class ShopPictureTest extends TestCase
{
    use LazilyRefreshDatabase;

    private function photo(string $size): UploadedFile
    {
        return UploadedFile::fake()->createWithContent('photo.jpg', Process::run([config('catalog.image_binary'), '-size', $size, 'xc:red', 'jpg:-'])->throw()->output());
    }

    private function signIn(User $user): static
    {
        return $this->withSession(['auth_version' => $user->session_version])->actingAs($user);
    }

    public function test_an_owner_adds_changes_and_removes_the_shop_picture_and_buyers_see_it(): void
    {
        Storage::fake('local');
        $owner = User::factory()->owner()->create();
        $shop = Tenant::query()->findOrFail($owner->tenant_id);
        $shop->update(['is_public_in_directory' => true]);

        $this->signIn($owner)->post('/shop/page/picture', ['image' => $this->photo('1600x900')])->assertRedirect('/shop/page')->assertSessionHasNoErrors();
        $wide = $shop->fresh()->logo;
        $this->assertMatchesRegularExpression('~\Atenants/'.$shop->id.'/shop/[a-f0-9-]{36}-w\.jpg\z~', $wide);
        $this->assertSame([1200, 675], array_slice(getimagesizefromstring(Storage::disk('local')->get($wide)), 0, 2));
        $this->get('/shop/page/picture')->assertOk()->assertHeader('Content-Type', 'image/jpeg');
        $this->get('/media/shops/'.$shop->id.'/picture.jpg')->assertOk();
        $this->get('/shops/'.$shop->id)->assertInertia(fn (Assert $page) => $page->where('shop.picture_wide', true)->whereContains('shop.picture', fn ($url) => str_starts_with($url, '/media/shops/'.$shop->id)));

        $this->post('/shop/page/picture', ['image' => $this->photo('400x400')])->assertSessionHasNoErrors();
        $square = $shop->fresh()->logo;
        $this->assertStringEndsWith('-s.jpg', $square);
        Storage::disk('local')->assertMissing($wide);

        // A shop that buyers cannot see does not give its picture to them either.
        $shop->fresh()->update(['is_public_in_directory' => false]);
        $this->get('/media/shops/'.$shop->id.'/picture.jpg')->assertNotFound();

        $this->delete('/shop/page/picture')->assertRedirect('/shop/page');
        $this->assertNull($shop->fresh()->logo);
        Storage::disk('local')->assertMissing($square);
        $this->get('/shop/page/picture')->assertNotFound();
    }

    public function test_only_someone_who_may_change_the_shop_page_can_change_the_picture(): void
    {
        Storage::fake('local');
        $owner = User::factory()->owner()->create();
        $cashier = User::factory()->create(['tenant_id' => $owner->tenant_id]);

        $this->signIn($cashier)->post('/shop/page/picture', ['image' => $this->photo('400x400')])->assertForbidden();
        $this->signIn($cashier)->delete('/shop/page/picture')->assertForbidden();
        $this->signIn($owner)->postJson('/shop/page/picture', ['image' => UploadedFile::fake()->createWithContent('a.png', '<svg xmlns="http://www.w3.org/2000/svg"/>')])->assertUnprocessable();
        $this->assertNull(DB::table('tenants')->where('id', $owner->tenant_id)->value('logo'));
        $this->assertSame([], Storage::disk('local')->allFiles());
    }
}
