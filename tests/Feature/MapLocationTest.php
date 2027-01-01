<?php

namespace Tests\Feature;

use App\Models\Tenant;
use App\Models\User;
use App\Support\MapLocation;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class MapLocationTest extends TestCase
{
    use LazilyRefreshDatabase;

    /** @return array<string, array{string, ?string}> */
    public static function given(): array
    {
        return [
            'two numbers' => ['9.0108, 38.7612', '9.0108,38.7612'],
            'numbers in brackets' => ['(9.0108,38.7612)', '9.0108,38.7612'],
            'a place link gives its pin, not the middle of the screen' => ['https://www.google.com/maps/place/Shop/@9.1,38.1,17z/data=!3d9.0108!4d38.7612', '9.0108,38.7612'],
            'a search link' => ['https://maps.google.com/?q=9.0108,38.7612', '9.0108,38.7612'],
            'a short link is kept' => ["Abdi Pump\nhttps://maps.app.goo.gl/AbC123", 'https://maps.app.goo.gl/AbC123'],
            'a link to somewhere else' => ['https://evil.example/maps?q=9.0108,38.7612', null],
            'a look-alike' => ['https://www.google.com.evil.example/maps', null],
            'another google page' => ['https://www.google.com/url?q=https://evil.example', null],
            'not secure' => ['http://maps.app.goo.gl/AbC123', null],
            'a script' => ['javascript:alert(1)', null],
            'off the earth' => ['95.0, 38.7', null],
            'words' => ['behind the bus station', null],
        ];
    }

    #[DataProvider('given')]
    public function test_what_an_owner_gives_is_read(string $text, ?string $expected): void
    {
        $this->assertSame($expected, MapLocation::read($text));
    }

    public function test_a_saved_spot_is_what_show_the_way_opens(): void
    {
        $owner = User::factory()->owner()->create();
        $shop = Tenant::query()->findOrFail($owner->tenant_id);
        $shop->update(['is_public_in_directory' => true, 'address' => 'Merkato']);
        $save = fn (array $data) => $this->withSession(['auth_version' => $owner->session_version])->actingAs($owner)->patch('/shop/settings', ['from' => 'page', 'name' => $shop->name] + $data);
        $public = fn () => $this->get('/shops/'.$shop->id);

        $public()->assertInertia(fn (Assert $page) => $page->where('shop.map_exact', false)->whereContains('shop.map', fn ($url) => str_contains($url, '/maps/search/')));
        $save(['map_location' => 'behind the station'])->assertSessionHasErrors(['map_location' => 'buy.map_invalid']);
        $save(['map_location' => '9.0108, 38.7612'])->assertSessionHasNoErrors();
        $this->assertSame('9.0108,38.7612', $shop->fresh()->map_location);
        $public()->assertInertia(fn (Assert $page) => $page->where('shop.map_exact', true)->where('shop.map', 'https://www.google.com/maps/dir/?api=1&destination=9.0108,38.7612'));

        // A form that does not show the spot leaves it alone; emptying the box removes it.
        $save([])->assertSessionHasNoErrors();
        $this->assertSame('9.0108,38.7612', $shop->fresh()->map_location);
        $save(['map_location' => ''])->assertSessionHasNoErrors();
        $this->assertNull($shop->fresh()->map_location);
    }
}
