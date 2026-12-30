<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Concerns\BuildsPayments;
use Tests\TestCase;

/** OFFLINE_SELLING is off for the launch. OfflineSalesTest covers it switched on. */
class OfflineSellingSwitchTest extends TestCase
{
    use BuildsPayments, RefreshDatabase;

    /** @return array<string, array{string, string}> */
    public static function offlineAddresses(): array
    {
        return [
            'the offline screen' => ['get', '/offline-sell'],
            'the server check' => ['get', '/ping'],
            'late sales' => ['get', '/shop/offline'],
            'the price list' => ['get', '/shop/offline/pack'],
            'sending a saved sale' => ['post', '/shop/offline/sales'],
            'naming who fixes stock' => ['post', '/shop/offline/fixers'],
            'taking late cash' => ['post', '/shop/offline/1/accept'],
            'marking a sale seen' => ['post', '/shop/offline/1/seen'],
            'settling missing stock' => ['post', '/shop/shortages/1/take'],
        ];
    }

    public function test_it_is_off_unless_the_server_is_told_otherwise(): void
    {
        $this->assertFalse(config('ethionext.offline_selling'));
        $this->assertStringContainsString("\nOFFLINE_SELLING=false\n", file_get_contents(base_path('.env.example')));
    }

    #[DataProvider('offlineAddresses')]
    public function test_every_offline_address_is_closed(string $method, string $address): void
    {
        config(['ethionext.offline_selling' => false]);
        $owner = User::factory()->owner()->create();
        $this->loginAs($owner);

        $this->{$method.'Json'}($address, $method === 'post' ? ['operation_key' => (string) Str::uuid()] : [])->assertNotFound();

        $this->assertDatabaseCount('tenant_operations', 0);
    }

    public function test_no_link_message_or_phone_identity_is_offered_and_selling_still_works(): void
    {
        config(['ethionext.offline_selling' => false]);
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $session = $this->open($owner, $owner);
        $sale = $this->pay($session, $item);
        // A flagged record left from a time when it was on.
        $list = DB::table('offline_price_lists')->insertGetId(['tenant_id' => $owner->tenant_id, 'user_id' => $owner->id, 'session_id' => $session, 'tax_rate_percent4' => 0,
            'tax_mode' => 'off', 'tax_label' => 'off', 'items' => '[]', 'hash' => str_repeat('a', 64), 'created_at' => now()]);
        DB::table('offline_sales')->insert(['tenant_id' => $owner->tenant_id, 'sale_id' => $sale, 'price_list_id' => $list, 'user_id' => $owner->id, 'reference' => 'P-OLD123',
            'sold_at' => now(), 'received_at' => now(), 'expected_total_minor' => 10000, 'flags' => '["clock"]']);

        $this->get('/shop')->assertOk()->assertInertia(fn (Assert $page) => $page->where('offlineSelling', false)->where('offlineOwner', null)->where('lateToSee', 0)
            ->where('navigation', fn ($links) => ! collect($links)->contains('label', 'pay.late_sales')));
        $this->assertSame(1, DB::table('sales')->count());
    }

    public function test_switching_it_on_brings_the_links_and_addresses_back(): void
    {
        config(['ethionext.offline_selling' => true]);
        $owner = User::factory()->owner()->create();
        $this->loginAs($owner);

        $this->get('/shop')->assertInertia(fn (Assert $page) => $page->where('offlineSelling', true)->where('offlineOwner', $owner->tenant_id.'-'.$owner->id)
            ->where('navigation', fn ($links) => collect($links)->contains('label', 'pay.late_sales')));
        $this->get('/offline-sell')->assertOk();
        $this->get('/ping')->assertNoContent();
        $this->get('/shop/offline')->assertOk();
    }
}
