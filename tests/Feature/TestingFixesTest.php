<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Concerns\BuildsPayments;
use Tests\TestCase;

class TestingFixesTest extends TestCase
{
    use BuildsPayments, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config(['ethionext.offline_selling' => true]);
    }

    /** @return array<string, mixed> */
    private function saved(Product $item, string $total = '100.00', array $more = []): array
    {
        $list = $this->getJson('/shop/offline/pack')->assertOk()->json('id');

        return $more + ['operation_key' => (string) Str::uuid(), 'reference' => 'P-'.strtoupper(Str::random(5)), 'price_list' => $list, 'sold_at' => now()->toIso8601String(),
            'method' => 'cash', 'total' => $total, 'tender' => $total, 'lines' => [['product_id' => $item->id, 'quantity' => '1']]];
    }

    private function send(array $sale): TestResponse
    {
        return $this->postJson('/shop/offline/sales', $sale)->assertOk();
    }

    private function boxTotal(int $session): int
    {
        return (int) DB::table('cash_entries')->where('session_id', $session)->sum('amount_minor');
    }

    public function test_cash_never_goes_into_another_persons_box_without_the_owner_choosing_it(): void
    {
        $owner = User::factory()->owner()->create(['name' => 'Hana']);
        $item = $this->stock($owner);
        $mine = $this->open($owner, $owner);
        $late = $this->saved($item);
        $telebirr = $this->pay($mine, $item, 'telebirr');
        $this->act('sales/drawer/cash.close', ['session' => $mine, 'amount' => '100'])->assertOk();
        $this->send($late);
        $this->act('payments/'.$telebirr.'/check', ['answer' => 'problem'])->assertOk();
        // The only box open now is a seller's.
        $seller = User::factory()->create(['tenant_id' => $owner->tenant_id, 'role' => 'cashier', 'name' => 'Abel']);
        $till = DB::table('cash_tills')->insertGetId(['tenant_id' => $owner->tenant_id, 'name' => 'Back']);
        $this->loginAs($seller);
        $theirs = $this->act('sales/drawer/cash.open', ['till' => $till, 'amount' => '0'])->assertOk()->json('id');
        $this->loginAs($owner);
        $record = (int) DB::table('offline_sales')->value('id');

        $this->act('offline/'.$record.'/accept')->assertConflict()->assertJsonPath('message', 'pay.choose_box');
        $this->act('payments/'.$telebirr.'/resolve', ['outcome' => 'paid', 'method' => 'cash'])->assertConflict()->assertJsonPath('message', 'pay.choose_box');
        $this->assertSame(0, $this->boxTotal($theirs));

        $expected = [['id' => $theirs, 'name' => 'Back', 'seller' => 'Abel', 'mine' => false]];
        $this->get('/shop/offline')->assertInertia(fn (Assert $page) => $page->where('boxes', $expected));
        $this->get('/shop/payments/'.$telebirr)->assertInertia(fn (Assert $page) => $page->where('boxes', $expected));
        $this->act('offline/'.$record.'/accept', ['session' => $theirs])->assertOk();
        $this->act('payments/'.$telebirr.'/resolve', ['outcome' => 'paid', 'method' => 'cash', 'session' => $theirs])->assertOk();
        $this->assertSame(20000, $this->boxTotal($theirs));
    }

    public function test_a_phone_clock_before_the_box_opened_is_moved_to_the_opening_time(): void
    {
        $this->travelTo('2026-12-28 09:00:00');
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $this->open($owner, $owner);
        $this->travelTo('2026-12-28 11:00:00');

        $id = $this->send($this->saved($item, '100.00', ['sold_at' => '2019-01-01T00:00:00Z']))->json('id');

        $this->assertDatabaseHas('sales', ['id' => $id, 'sold_at' => '2026-12-28 09:00:00']);
        $this->assertContains('clock', json_decode(DB::table('offline_sales')->value('flags'), true));
        $this->get('/shop/reports')->assertInertia(fn (Assert $page) => $page->where('totals.gross', 10000));
    }

    public function test_the_owners_home_counts_late_sales_that_still_need_a_look(): void
    {
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $session = $this->open($owner, $owner);
        $count = function (int $expected): void {
            $this->get('/shop')->assertInertia(fn (Assert $page) => $page->where('lateToSee', $expected));
        };

        // Nothing unusual: nothing to look at.
        $this->send($this->saved($item));
        $count(0);
        $flagged = $this->saved($item, '90.00');
        $held = $this->saved($item);
        $this->send($flagged);
        $count(1);
        $this->act('sales/drawer/cash.close', ['session' => $session, 'amount' => '290'])->assertOk();
        $this->send($held);
        $count(2);
        foreach (DB::table('offline_sales')->pluck('id') as $record) {
            $this->act('offline/'.$record.'/seen')->assertOk();
        }
        // Seen, but the late cash is still in no box.
        $count(1);
        $next = $this->act('sales/drawer/cash.open', ['amount' => '0'])->assertOk()->json('id');
        $this->act('offline/'.DB::table('offline_sales')->whereNotNull('cash_held_minor')->value('id').'/accept')->assertOk();
        $count(0);
    }

    public function test_a_named_checker_follows_the_sellers_photo_rule_on_their_own_sale(): void
    {
        Storage::fake('local');
        $owner = User::factory()->owner()->create(['name' => 'Hana']);
        $item = $this->stock($owner);
        $checker = User::factory()->create(['tenant_id' => $owner->tenant_id, 'role' => 'cashier', 'name' => 'Abel']);
        $sale = $this->pay($this->open($owner, $checker), $item, 'telebirr');
        $this->loginAs($owner);
        $this->act('payments/checkers', ['staff' => [$checker->id]])->assertOk();
        $upload = fn (string $colour) => $this->post('/shop/payments/'.$sale.'/photo', ['photo' => $this->screenshot($colour), 'operation_key' => (string) Str::uuid()], ['Accept' => 'application/json']);

        $this->loginAs($checker->refresh());
        $upload('red')->assertOk();
        $upload('blue')->assertOk();
        $this->loginAs($owner);
        $this->act('payments/'.$sale.'/check', ['answer' => 'arrived'])->assertOk();
        $this->loginAs($checker->refresh());
        $upload('green')->assertForbidden();
        $this->get('/shop/sales/'.$sale)->assertInertia(fn (Assert $page) => $page->where('canAddPhoto', false));
        $this->loginAs($owner);
        $upload('green')->assertOk();

        $this->get('/shop/payments/'.$sale)->assertInertia(fn (Assert $page) => $page->where('history', fn ($history) => collect($history)->map(fn ($entry) => $entry['event'].' '.$entry['by'])->all()
            === ['photo_added Abel', 'photo_replaced Abel', 'arrived Hana', 'photo_replaced Hana']));
    }

    public function test_goods_that_came_back_are_a_cancelled_sale_in_reports_not_a_refund(): void
    {
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $sale = $this->pay($this->open($owner, $owner), $item, 'telebirr');
        $this->act('payments/'.$sale.'/check', ['answer' => 'problem'])->assertOk();
        $this->act('payments/'.$sale.'/resolve', ['outcome' => 'returned'])->assertOk();

        $this->get('/shop/reports')->assertInertia(fn (Assert $page) => $page->where('totals.refunds', 0)->where('totals.cancelled', 10000)->where('totals.after_refunds', 0)->where('totals.net_sales', 0)
            ->where('records.data', fn ($records) => collect($records)->where('kind', 'cancel')->count() === 1 && collect($records)->where('kind', 'refund')->isEmpty()));
    }
}
