<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\Tenant;
use App\Models\User;
use App\Support\OpeningHours;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Concerns\BuildsPayments;
use Tests\TestCase;

/** "Keep it for me": two hours, a name and a phone number, and nobody else can buy what is held. */
class KeepTest extends TestCase
{
    use BuildsPayments, LazilyRefreshDatabase;

    private User $owner;

    private Product $item;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutMiddleware(ThrottleRequests::class);
    }

    /** A public shop with five of one product at 100 ETB. */
    private function shop(): void
    {
        $this->owner = User::factory()->owner()->create();
        $this->owner->tenant->forceFill(['is_public_in_directory' => true])->save();
        $this->item = $this->stock($this->owner);
        DB::table('products')->where('id', $this->item->id)->update(['is_published_publicly' => true]);
    }

    private function path(string $end = ''): string
    {
        return '/shops/'.$this->owner->tenant_id.'/products/'.$this->item->id.$end;
    }

    private function keep(string $quantity = '1', string $phone = '0911000001', string $device = 'one'): TestResponse
    {
        return $this->withCookie('keep_device', $device)->post($this->path('/keep'), ['name' => 'Hanna', 'phone' => $phone, 'quantity' => $quantity]);
    }

    private function availability(): string
    {
        return $this->get($this->path())->assertOk()->viewData('page')['props']['product']['availability'];
    }

    /** @param array<string, mixed> $more @return array<string, mixed> */
    private function cart(int $session, string $quantity, array $more = []): array
    {
        return $more + ['session' => $session, 'lines' => [['product_id' => $this->item->id, 'quantity' => $quantity, 'unit' => 'pcs']]];
    }

    public function test_a_buyer_keeps_an_item_and_their_page_says_when_and_how_much(): void
    {
        $this->shop();
        $this->travelTo('2027-01-07 09:00:00');

        $response = $this->keep('2')->assertSessionHasNoErrors()->assertRedirect();
        $keep = DB::table('keeps')->sole();
        $this->assertSame(['Hanna', '+251911000001', 2000, 10000, 'kept'], [$keep->name, $keep->phone, (int) $keep->quantity_milli, (int) $keep->price_minor, $keep->status]);
        $page = $this->get($response->headers->get('Location'))->assertOk();
        $page->assertInertia(fn (Assert $props) => $props->component('Public/Kept')->where('keep.code', 'K-1')->where('keep.total_minor', 20000)->where('keep.status', 'kept')
            ->where('keep.expires', '2027-01-07T11:00:00+00:00'));
        // The page carries what the buyer asked for, and nothing about what the shop paid.
        $this->assertStringNotContainsString('cost', json_encode($page->viewData('page')['props']['keep']));
        $this->get('/kept/'.str_repeat('x', 40))->assertNotFound();
    }

    public function test_many_buyers_behind_one_address_are_not_stopped_at_sixty_a_day(): void
    {
        $this->withMiddleware(ThrottleRequests::class);

        // Three minutes of thirty requests: an unknown code is counted like any other.
        foreach (range(1, 90) as $request) {
            $this->post('/kept/'.str_repeat('a', 40).'/cancel')->assertRedirect();
            if ($request % 30 === 0) {
                $this->travel(61)->seconds();
            }
        }
    }

    public function test_one_address_is_stopped_after_thirty_requests_in_a_minute(): void
    {
        $this->withMiddleware(ThrottleRequests::class);
        $cancel = fn () => $this->postJson('/kept/'.str_repeat('a', 40).'/cancel');

        foreach (range(1, 30) as $request) {
            $this->assertNotSame(429, $cancel()->status(), "Request {$request} was stopped.");
        }
        $cancel()->assertTooManyRequests();
    }

    public function test_when_the_rest_is_kept_others_see_it_and_cannot_keep_it(): void
    {
        $this->shop();
        $this->keep('3')->assertSessionHasNoErrors();
        $this->keep('3', '0911000002', 'two')->assertSessionHasErrors(['quantity' => 'keep.taken']);
        $this->keep('2', '0911000002', 'two')->assertSessionHasNoErrors();

        $this->assertSame('kept', $this->availability());
        $this->assertSame('kept', $this->get('/')->viewData('page')['props']['items']['data'][0]['availability']);
        $this->keep('1', '0911000003', 'three')->assertSessionHasErrors('quantity');
    }

    public function test_it_goes_back_on_the_shelf_after_two_hours_with_nothing_running(): void
    {
        $this->shop();
        $this->keep('3');
        $this->keep('2', '0911000002', 'two');

        $this->travel(2)->hours();

        $this->assertSame('in_stock', $this->availability());
        $this->keep('3', '0911000003', 'three')->assertSessionHasNoErrors();
    }

    public function test_a_seller_cannot_sell_what_is_kept_but_can_sell_it_to_that_buyer(): void
    {
        $this->shop();
        $cashier = $this->staff($this->owner);
        $session = $this->open($this->owner, $cashier);
        $this->keep('3');
        $keep = (int) DB::table('keeps')->value('id');
        $this->loginAs($cashier);

        $this->postJson('/shop/sales/quote', $this->cart($session, '3'))->assertStatus(422)->assertJsonPath('problems.0.problem', 'keep.held')->assertJsonPath('problems.0.available', '2');
        $this->postJson('/shop/sales/quote', $this->cart($session, '2'))->assertOk();
        // Sellers see who it is for.
        $this->get('/shop/sales')->assertInertia(fn (Assert $page) => $page->where('catalog.products.0.kept.0.name', 'Hanna'));
        $this->get('/shop/sales?keep='.$keep)->assertInertia(fn (Assert $page) => $page->where('keep.product_id', $this->item->id)->where('keep.quantity', '3'));
        $this->get('/shop/kept')->assertInertia(fn (Assert $page) => $page->component('Shop/Kept')->has('items', 1)->where('items.0.name', 'Hanna')->where('items.0.phone', '+251911000001'));

        $cart = $this->cart($session, '3', ['keep' => $keep]);
        $quote = $this->postJson('/shop/sales/quote', $cart)->assertOk();
        $sale = $this->postJson('/shop/sales/checkout', $cart + ['token' => $quote->json('token'), 'operation_key' => (string) str()->uuid(), 'tender' => '300'])->assertOk()->json('id');

        $this->assertDatabaseHas('keeps', ['id' => $keep, 'status' => 'sold', 'sale_id' => $sale, 'ended_by' => $cashier->id]);
        $this->postJson('/shop/sales/quote', $cart)->assertStatus(409)->assertJsonPath('message', 'keep.gone');
    }

    public function test_the_buyer_and_the_shop_can_both_cancel(): void
    {
        $this->shop();
        $location = $this->keep('3')->headers->get('Location');
        $this->post($location.'/cancel')->assertRedirect($location);
        $this->assertDatabaseHas('keeps', ['status' => 'cancelled']);

        $this->keep('3', '0911000002', 'two');
        $second = (int) DB::table('keeps')->latest('id')->value('id');
        $this->loginAs($this->staff($this->owner, 'storekeeper'));
        $this->post('/shop/kept/'.$second.'/back')->assertForbidden();
        $this->loginAs($this->staff($this->owner));
        $this->post('/shop/kept/'.$second.'/back')->assertRedirect();

        $this->assertDatabaseHas('keeps', ['id' => $second, 'status' => 'refused']);
        $this->assertDatabaseHas('shop_activity', ['event' => 'keep.refused', 'subject_id' => $second]);
        $this->assertSame('in_stock', $this->availability());
    }

    public function test_one_phone_and_one_device_can_only_ask_so_often(): void
    {
        $this->shop();
        $this->keep('1', '0911000001', 'one')->assertSessionHasNoErrors();
        $this->keep('1', '+251911000001', 'two')->assertSessionHasNoErrors();
        $this->keep('1', '0911000001', 'three')->assertSessionHasErrors(['phone' => 'keep.too_open']);
        $this->keep('1', '0911000009', 'one')->assertSessionHasNoErrors();
        $this->keep('1', '0911000008', 'one')->assertSessionHasErrors(['phone' => 'keep.too_open']);
        $this->keep('4', '0911000007', 'four')->assertSessionHasErrors(['quantity' => 'keep.too_many']);
        $this->keep('1', 'call me', 'four')->assertSessionHasErrors('phone');

        // Five in a day, even when each was cancelled at once.
        foreach (range(1, 5) as $time) {
            $location = $this->keep('1', '0922000001', 'often')->assertSessionHasNoErrors()->headers->get('Location');
            DB::table('keeps')->where('status', 'kept')->update(['status' => 'cancelled']);
        }
        $this->keep('1', '0922000001', 'often')->assertSessionHasErrors(['phone' => 'keep.too_often']);
    }

    public function test_keeping_follows_the_shops_hours_and_closed_days(): void
    {
        $this->shop();
        // Thursday 7 January 2027. Addis Ababa is three hours ahead of UTC.
        $times = array_fill_keys(OpeningHours::DAYS, ['from' => '08:00', 'to' => '20:00']);
        $times['Sun'] = null;
        $this->loginAs($this->owner);
        $this->patch('/shop/settings', ['from' => 'page', 'name' => 'Corner', 'open_times' => $times])->assertSessionHasNoErrors()->assertRedirect('/shop/page');
        $this->post('/logout');

        $this->travelTo('2027-01-07 04:00:00');
        $this->keep('1')->assertSessionHasErrors(['quantity' => 'keep.closed']);
        $this->travelTo('2027-01-07 06:00:00');
        $this->get($this->path())->assertInertia(fn (Assert $page) => $page->where('shop.open.open', true)->where('shop.open.until', '20:00')->where('shop.open.closed_days', ['Sun']));
        $this->keep('1')->assertSessionHasNoErrors();
        $this->travelTo('2027-01-10 09:00:00');
        $this->get($this->path())->assertInertia(fn (Assert $page) => $page->where('shop.open.open', false)->where('shop.open.next_day', 'Mon'));
        $this->keep('1', '0911000002', 'two')->assertSessionHasErrors(['quantity' => 'keep.closed']);
    }

    public function test_hours_that_run_past_midnight_stay_open_into_the_next_day(): void
    {
        $times = ['Fri' => ['from' => '18:00', 'to' => '02:00']] + array_fill_keys(OpeningHours::DAYS, null);
        $at = fn (string $utc): ?array => OpeningHours::state($times, CarbonImmutable::parse($utc, 'UTC'));

        $this->assertNull(OpeningHours::state(null));
        // Friday 22:00 and Saturday 01:30 in Addis Ababa.
        $this->assertTrue($at('2027-01-01 19:00:00')['open']);
        $this->assertTrue($at('2027-01-01 22:30:00')['open']);
        $this->assertFalse($at('2027-01-01 23:30:00')['open']);
        $this->assertSame(['Fri', '18:00'], [$at('2027-01-01 23:30:00')['next_day'], $at('2027-01-01 23:30:00')['next_from']]);
    }

    public function test_one_shop_never_sees_or_touches_another_shops_keeps(): void
    {
        $this->shop();
        $this->keep('2');
        $keep = (int) DB::table('keeps')->value('id');
        $other = User::factory()->owner()->create(['tenant_id' => Tenant::factory()->create()->id]);
        $this->loginAs($other);

        $this->get('/shop/kept')->assertInertia(fn (Assert $page) => $page->has('items', 0));
        $this->post('/shop/kept/'.$keep.'/back')->assertNotFound();
        $this->assertDatabaseHas('keeps', ['id' => $keep, 'status' => 'kept']);
    }

    public function test_only_products_buyers_can_see_have_small_pictures_and_a_keep_button(): void
    {
        Storage::fake('local');
        $this->shop();
        $this->get('/media/products/'.$this->item->id.'/card.jpg')->assertNotFound();
        DB::table('products')->where('id', $this->item->id)->update(['is_published_publicly' => false]);
        $this->get($this->path('/keep'))->assertNotFound();
        $this->keep('1')->assertNotFound();
    }
}
