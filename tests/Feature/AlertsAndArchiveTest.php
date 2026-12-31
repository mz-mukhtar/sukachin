<?php

namespace Tests\Feature;

use App\Mail\PlanEndingMail;
use App\Models\Product;
use App\Models\User;
use App\Services\ShopTasks;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Concerns\BuildsPayments;
use Tests\TestCase;

/** What the timed job does: running low, the evening summary, the warning before a plan ends and old photos. */
class AlertsAndArchiveTest extends TestCase
{
    use BuildsPayments, LazilyRefreshDatabase;

    private function listening(User $user): void
    {
        DB::table('push_subscriptions')->insert(['user_id' => $user->id, 'endpoint_hash' => hash('sha256', (string) $user->id), 'endpoint' => 'https://fcm.googleapis.com/'.$user->id,
            'p256dh' => 'key', 'auth' => 'auth', 'language' => 'en', 'calendar' => 'ethiopian', 'created_at' => now()]);
    }

    private function heard(string $kind): int
    {
        return DB::table('phone_messages')->where('kind', $kind)->count();
    }

    public function test_running_low_is_said_once_until_it_is_restocked_and_drops_again(): void
    {
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        DB::table('products')->where('id', $item->id)->update(['low_stock_threshold_milli' => 2000]);
        $this->withinTenant($owner->tenant, fn () => Product::factory()->create(['low_stock_threshold_milli' => 0]));
        $this->listening($owner);
        $session = $this->open($owner, $owner);
        $run = fn () => app(ShopTasks::class)->runningLow();

        $run();
        $this->assertSame(0, $this->heard('low'), 'five in stock, and a product that never had stock is not news');
        $this->pay($session, $item, 'cash', '3');
        $run();
        $run();
        $this->assertSame(1, $this->heard('low'));
        $this->assertStringContainsString('"left":"2"', DB::table('phone_messages')->value('words'));
        $this->get('/shop/alerts')->assertInertia(fn (Assert $page) => $page->component('Shop/Alerts')->has('low', 2));

        $this->post('/shop/products/'.$item->id.'/stock', ['operation_key' => (string) Str::uuid(), 'quantity' => '10', 'unit_cost' => '5'])->assertRedirect();
        $run();
        $this->pay($session, $item, 'cash', '11');
        $run();
        $this->assertSame(2, $this->heard('low'));
    }

    public function test_the_summary_comes_after_the_last_box_is_closed_or_at_closing_time_once(): void
    {
        $this->travelTo('2027-01-07 06:00:00');
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $this->listening($owner);
        $cashier = $this->staff($owner);
        $session = $this->open($owner, $cashier);
        $this->pay($session, $item, 'telebirr', '2');
        $run = fn () => app(ShopTasks::class)->run();

        $run();
        $this->assertSame(0, $this->heard('summary'), 'the box is open and it is morning');
        $this->act('sales/drawer/cash.close', ['session' => $session, 'amount' => '50'])->assertOk();
        $run();
        $this->assertSame(0, $this->heard('summary'), 'a hand-over opens the box again');
        $this->travel(16)->minutes();
        $run();
        $run();
        $this->assertSame(1, $this->heard('summary'));
        $words = json_decode(DB::table('phone_messages')->where('kind', 'summary')->value('words'), true);
        $this->assertSame([20000, 5000, 1, false], [$words['sold_minor'], $words['missing_minor'], $words['check'], $words['open']]);
        $this->loginAs($owner);
        $this->get('/shop/summary?date=2027-01-07')->assertInertia(fn (Assert $page) => $page->component('Shop/DaySummary')->where('figures.sold_minor', 20000)->where('figures.missing.0.name', $cashier->name)->where('figures.check', 1));

        // The next day nobody closes: it comes at closing time and says so.
        $this->travelTo('2027-01-08 06:00:00');
        $this->loginAs($this->staff($owner));
        $this->act('sales/drawer/cash.open', ['till' => DB::table('cash_tills')->value('id'), 'amount' => '100'])->assertOk();
        $this->travelTo('2027-01-08 17:59:00');
        $run();
        $this->assertSame(1, $this->heard('summary'));
        $this->travelTo('2027-01-08 18:00:00');
        $run();
        $this->assertSame(2, $this->heard('summary'));
        $this->assertTrue(json_decode(DB::table('phone_messages')->where('kind', 'summary')->latest('id')->value('words'), true)['open']);
    }

    public function test_the_owner_can_turn_the_summary_off(): void
    {
        $this->travelTo('2027-01-07 06:00:00');
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $this->listening($owner);
        $this->pay($this->open($owner, $owner), $item);
        $this->postJson('/shop/summary/setting', ['send' => false])->assertNoContent();

        $this->travelTo('2027-01-07 20:00:00');
        app(ShopTasks::class)->run();

        $this->assertSame(0, $this->heard('summary'));
    }

    public function test_seven_days_before_a_plan_ends_the_owner_hears_by_phone_and_email_once(): void
    {
        Mail::fake();
        // Ten in the morning in Addis Ababa.
        $this->travelTo('2027-01-07 07:00:00');
        $owner = User::factory()->owner()->create();
        $this->listening($owner);
        DB::table('tenants')->where('id', $owner->tenant_id)->update(['assignment_ends_at' => now()->addDays(8)]);
        app(ShopTasks::class)->warnBeforeTheEnd();
        $this->assertSame(0, $this->heard('ending'));

        $this->travel(2)->days();
        app(ShopTasks::class)->warnBeforeTheEnd();
        app(ShopTasks::class)->warnBeforeTheEnd();

        $this->assertSame(1, $this->heard('ending'));
        Mail::assertSent(PlanEndingMail::class, 1);
        Mail::assertSent(PlanEndingMail::class, fn (PlanEndingMail $mail): bool => $mail->hasTo($owner->email));
    }

    public function test_a_payment_photo_older_than_a_year_moves_to_the_archive_and_the_same_people_open_it(): void
    {
        Storage::fake('local');
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $cashier = $this->staff($owner);
        $sale = $this->pay($this->open($owner, $cashier), $item, 'telebirr');
        $this->loginAs($owner);
        $this->post('/shop/payments/'.$sale.'/photo', ['operation_key' => (string) Str::uuid(), 'photo' => $this->screenshot()])->assertOk();
        $before = DB::table('payment_photos')->sole();

        app(ShopTasks::class)->archiveOldPhotos();
        $this->assertNull(DB::table('payment_photos')->value('archived_at'));
        DB::table('payment_photos')->update(['created_at' => now()->subYear()->subDay()]);
        app(ShopTasks::class)->archiveOldPhotos();
        app(ShopTasks::class)->archiveOldPhotos();

        $photo = DB::table('payment_photos')->sole();
        $this->assertNotNull($photo->archived_at);
        $this->assertStringContainsString('/archive/payments/', $photo->path);
        Storage::disk('local')->assertExists($photo->path);
        Storage::disk('local')->assertMissing($before->path);
        $this->assertSame($before->sha256, hash('sha256', Storage::disk('local')->get($photo->path)));
        $this->get('/shop/payments/'.$sale.'/photo')->assertOk();
        $month = null;
        $this->get('/shop/payments/old')->assertInertia(function (Assert $page) use (&$month): void {
            $page->component('Shop/Payments/Old')->where('total', 1)->where('canCopy', true);
            $month = $page->toArray()['props']['months'][0]['month'];
        });
        $this->get('/shop/payments/old/'.$month.'/copies')->assertOk()->assertDownload('payment-photos-'.$month.'.zip');

        $this->loginAs($cashier);
        $this->get('/shop/payments/'.$sale.'/photo')->assertForbidden();
        $this->get('/shop/payments/old/'.$month.'/copies')->assertForbidden();
        $other = User::factory()->owner()->create();
        $this->loginAs($other);
        $this->get('/shop/payments/old')->assertInertia(fn (Assert $page) => $page->where('total', 0));
        $this->get('/shop/payments/old/'.$month.'/copies')->assertNotFound();
    }

    public function test_the_help_number_reaches_every_signed_in_shop_user(): void
    {
        config(['ethionext.help_phone' => '0900111111']);
        $owner = User::factory()->owner()->create();
        $this->loginAs($this->staff($owner));

        $this->get('/shop/alerts')->assertInertia(fn (Assert $page) => $page->where('help', '0900111111'));
    }

    public function test_a_buyers_name_and_number_are_removed_ninety_days_after_the_keep_ended(): void
    {
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        foreach ([91, 89] as $number => $days) {
            DB::table('keeps')->insert(['tenant_id' => $owner->tenant_id, 'product_id' => $item->id, 'number' => $number + 1, 'token_hash' => str_repeat((string) $number, 64), 'name' => 'Hanna', 'phone' => '+251911000000',
                'device_hash' => str_repeat('a', 64), 'quantity_milli' => 1000, 'unit' => 'pcs', 'price_minor' => 100, 'status' => 'kept', 'expires_at' => now()->subDays($days), 'created_at' => now()->subDays($days)]);
        }

        app(ShopTasks::class)->forgetOldBuyers();

        $this->assertSame([null, 'Hanna'], DB::table('keeps')->orderBy('number')->pluck('name')->all());
    }
}
