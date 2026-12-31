<?php

namespace Tests\Feature;

use App\Mail\AccountRecoveryMail;
use App\Mail\NewShopRequestMail;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\User;
use App\Support\PlanEligibility;
use Database\Seeders\SubscriptionPlanSeeder;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/** Asking for a shop, opening it with a free month, and paying month by month. */
class NewShopTest extends TestCase
{
    use LazilyRefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        Mail::fake();
        $this->withoutMiddleware(ThrottleRequests::class);
        $this->seed(SubscriptionPlanSeeder::class);
        $this->admin = User::factory()->superAdmin()->create(['is_platform_admin' => true]);
    }

    private function signIn(User $user): void
    {
        $this->actingAs($user)->withSession(['auth_version' => $user->session_version]);
    }

    /** @param array<string, string> $more */
    private function ask(array $more = []): void
    {
        $this->post('/apply', $more + ['name' => 'Selam', 'phone' => '0911000001', 'shop_name' => 'Selam Market', 'place' => 'Bole', 'plan' => 'basic', 'email' => ''])
            ->assertSessionHasNoErrors()->assertRedirect('/apply');
    }

    private function openRequest(string $email = 'selam@example.test'): Tenant
    {
        $this->signIn($this->admin);
        $id = DB::table('shop_requests')->latest('id')->value('id');
        $this->post('/platform/requests/'.$id.'/open', ['operation_key' => (string) Str::uuid(), 'plan' => 'basic', 'owner_email' => $email, 'current_password' => 'password'])->assertSessionHasNoErrors();

        return Tenant::query()->findOrFail(DB::table('shop_requests')->where('id', $id)->value('tenant_id'));
    }

    /** @param array<string, mixed> $more */
    private function pay(Tenant $shop, array $more = []): TestResponse
    {
        $this->signIn($this->admin);

        return $this->post('/platform/shops/'.$shop->id.'/payments', $more + ['operation_key' => (string) Str::uuid(), 'plan_id' => SubscriptionPlan::where('slug', 'basic')->value('id'),
            'months' => 1, 'amount' => '300', 'method' => 'telebirr', 'current_password' => 'password']);
    }

    public function test_the_form_keeps_a_request_and_emails_the_site_admin(): void
    {
        $this->ask();

        $this->assertDatabaseHas('shop_requests', ['shop_name' => 'Selam Market', 'phone' => '+251911000001', 'status' => 'new']);
        Mail::assertSent(NewShopRequestMail::class, fn (NewShopRequestMail $mail): bool => $mail->hasTo($this->admin->email) && $mail->shop === 'Selam Market');
        Mail::assertSentCount(1);
    }

    public function test_made_up_requests_are_held_back(): void
    {
        $this->post('/apply', ['website' => 'http://spam.test', 'name' => 'x'])->assertRedirect('/apply');
        $this->assertDatabaseCount('shop_requests', 0);
        $this->post('/apply', ['name' => 'A', 'phone' => '12', 'shop_name' => 'B', 'place' => 'C', 'plan' => 'basic'])->assertSessionHasErrors('phone');
        foreach (range(1, 3) as $time) {
            $this->ask();
        }
        $this->post('/apply', ['name' => 'Selam', 'phone' => '+251911000001', 'shop_name' => 'Again', 'place' => 'Bole', 'plan' => 'basic'])->assertSessionHasErrors(['phone' => 'apply.asked_already']);
        $this->assertDatabaseCount('shop_requests', 3);
    }

    public function test_one_button_opens_the_shop_which_goes_live_when_the_owner_makes_a_password(): void
    {
        $this->travelTo('2027-01-07 09:00:00');
        $this->ask();
        $shop = $this->openRequest();

        $this->assertSame(['pending', true, '2027-02-06'], [$shop->status->value ?? $shop->status, $shop->opens_on_setup, $shop->assignment_ends_at->toDateString()]);
        $owner = User::query()->where('tenant_id', $shop->id)->sole();
        $this->assertSame(['Selam', '+251911000001', 'owner'], [$owner->name, $owner->login_phone, $owner->role]);
        $this->assertDatabaseHas('shop_payments', ['tenant_id' => $shop->id, 'kind' => 'free', 'free_phone' => '+251911000001']);
        $this->assertDatabaseHas('staff_invitations', ['user_id' => $owner->id, 'expires_at' => '2027-01-14 09:00:00']);
        $link = null;
        Mail::assertSent(AccountRecoveryMail::class, function (AccountRecoveryMail $mail) use (&$link): bool {
            parse_str((string) parse_url($mail->resetUrl, PHP_URL_FRAGMENT), $link);

            return true;
        });

        $this->post('/logout');
        // Three days later the link still works.
        $this->travel(3)->days();
        $this->post('/invitation', ['email' => $link['email'], 'token' => $link['token'], 'password' => 'Owner-Password-123', 'password_confirmation' => 'Owner-Password-123'])->assertRedirect('/login');

        $this->assertSame('active', DB::table('tenants')->where('id', $shop->id)->value('status'));
        $this->assertTrue($owner->fresh()->is_active);
    }

    public function test_the_admin_is_told_when_the_owners_email_was_not_sent(): void
    {
        $this->ask();
        config(['mail.default' => 'log']);
        $this->openRequest();

        $this->assertSame('adminui.shop_open_not_sent', session('status'));
    }

    public function test_the_first_month_is_free_once_for_a_phone_number(): void
    {
        $this->ask();
        $this->openRequest();
        $this->post('/logout');
        $this->ask(['shop_name' => 'Second shop']);
        $this->signIn($this->admin);
        $id = DB::table('shop_requests')->latest('id')->value('id');

        $this->get('/platform/requests/'.$id)->assertInertia(fn (Assert $page) => $page->where('freeUsed', true)->where('askedBefore', 1));
        $this->post('/platform/requests/'.$id.'/open', ['operation_key' => (string) Str::uuid(), 'plan' => 'basic', 'owner_email' => 'second@example.test', 'current_password' => 'password'])->assertSessionHasErrors('phone');
        $this->assertDatabaseCount('tenants', 1);
        $this->assertDatabaseMissing('users', ['email' => 'second@example.test']);
    }

    public function test_requests_are_listed_as_to_call_free_now_or_said_no(): void
    {
        $this->ask();
        $this->ask(['phone' => '0911000002', 'shop_name' => 'Not wanted']);
        $this->signIn($this->admin);
        $this->post('/platform/requests/'.DB::table('shop_requests')->latest('id')->value('id').'/decline')->assertRedirect();
        $this->get('/platform/requests')->assertInertia(fn (Assert $page) => $page->has('requests', 1)->where('requests.0.shop', 'Selam Market'));
        $this->get('/platform/requests?tab=declined')->assertInertia(fn (Assert $page) => $page->has('requests', 1)->where('requests.0.shop', 'Not wanted'));
        $this->post('/logout');
        $this->ask(['phone' => '0911000003', 'shop_name' => 'Third']);
        $shop = $this->openRequest('third@example.test');
        $this->get('/platform/requests?tab=opened')->assertInertia(fn (Assert $page) => $page->has('requests', 1)->where('requests.0.shop', 'Third'));
        $this->get('/platform/shops')->assertInertia(fn (Assert $page) => $page->where('waitingRequests', 1));
        $this->pay($shop);
        $this->get('/platform/requests?tab=opened')->assertInertia(fn (Assert $page) => $page->has('requests', 0));
    }

    public function test_only_the_site_admin_sees_requests_or_records_payments(): void
    {
        $this->ask();
        $shop = $this->openRequest();
        $owner = User::factory()->owner()->create();
        $this->signIn($owner);

        $this->get('/platform/requests')->assertForbidden();
        $this->post('/platform/requests/1/decline')->assertForbidden();
        $this->post('/platform/shops/'.$shop->id.'/payments', [])->assertForbidden();
    }

    public function test_a_payment_adds_to_the_time_left_and_is_recorded_once(): void
    {
        $this->travelTo('2027-01-07 09:00:00');
        $this->ask();
        $shop = $this->openRequest();
        $key = (string) Str::uuid();

        $this->pay($shop, ['operation_key' => $key])->assertSessionHasNoErrors();
        $this->pay($shop, ['operation_key' => $key])->assertSessionHasNoErrors();
        // Thirty free days, then thirty paid ones on top.
        $this->assertSame('2027-03-08', $shop->fresh()->assignment_ends_at->toDateString());
        $this->assertSame(1, DB::table('shop_payments')->where('kind', 'paid')->count());
        $this->assertDatabaseHas('shop_payments', ['kind' => 'paid', 'amount_minor' => 30000, 'method' => 'telebirr']);
        $this->pay($shop, ['months' => 12, 'amount' => '3600'])->assertSessionHasNoErrors();
        $this->assertSame('2028-03-07', $shop->fresh()->assignment_ends_at->toDateString());
        $this->pay($shop, ['current_password' => 'wrong'])->assertSessionHasErrors('current_password');

        // After it ran out, the days count from today.
        $this->travelTo('2028-06-01 09:00:00');
        $this->pay($shop)->assertSessionHasNoErrors();
        $this->assertSame('2028-07-01', $shop->fresh()->assignment_ends_at->toDateString());
    }

    public function test_a_shop_with_no_end_date_only_gets_one_when_the_admin_agrees(): void
    {
        $owner = User::factory()->owner()->create();
        $shop = $owner->tenant;
        $this->assertNull($shop->assignment_ends_at);

        $this->pay($shop)->assertSessionHasErrors('confirm_first_end');
        $this->assertNull($shop->fresh()->assignment_ends_at);
        $this->pay($shop, ['confirm_first_end' => true])->assertSessionHasNoErrors();
        $this->assertNotNull($shop->fresh()->assignment_ends_at);
    }

    public function test_an_unpaid_month_stops_selling_hides_the_shop_and_deletes_nothing(): void
    {
        config(['ethionext.pay_details' => 'telebirr 0900 000 000', 'ethionext.help_phone' => '0900111111']);
        $owner = User::factory()->owner()->create();
        $cashier = User::factory()->create(['tenant_id' => $owner->tenant_id]);
        $owner->tenant->forceFill(['is_public_in_directory' => true])->save();
        $this->get('/shops/'.$owner->tenant_id)->assertOk();
        $this->signIn($owner);
        $this->post('/shop/products', ['name' => 'Soap', 'sku' => 'SOAP', 'unit' => 'pcs', 'selling_price' => '10'])->assertSessionHasNoErrors();

        DB::table('tenants')->where('id', $owner->tenant_id)->update(['assignment_ends_at' => now()->subMinute()]);

        $this->signIn($owner);
        $this->get('/shop')->assertOk()->assertInertia(fn (Assert $page) => $page->where('planEnded.owner', true)->where('planEnded.pay', 'telebirr 0900 000 000')->where('planEnded.help', '0900111111'));
        $this->postJson('/shop/sales/drawer/till.create', ['operation_key' => (string) Str::uuid(), 'name' => 'Box'])->assertForbidden();
        $this->post('/shop/products', ['name' => 'More', 'sku' => 'MORE', 'unit' => 'pcs', 'selling_price' => '10'])->assertForbidden();
        $this->get('/shop/products')->assertOk();
        // Staff may still count their box, but not sell.
        $this->signIn($cashier);
        $this->postJson('/shop/sales/quote', ['session' => 1, 'lines' => [['product_id' => 1, 'quantity' => '1', 'unit' => 'pcs']]])->assertForbidden();
        $this->post('/logout');
        $this->get('/shops/'.$owner->tenant_id)->assertNotFound();
        $this->assertDatabaseHas('products', ['name' => 'Soap']);
    }

    public function test_adding_a_product_after_the_plan_ended_shows_how_to_pay(): void
    {
        config(['ethionext.pay_details' => 'telebirr 0900 000 000']);
        $owner = User::factory()->owner()->create();
        $cashier = User::factory()->create(['tenant_id' => $owner->tenant_id]);
        DB::table('tenants')->where('id', $owner->tenant_id)->update(['assignment_ends_at' => now()->subMinute()]);

        $this->signIn($owner);
        $this->get('/shop/products/create')->assertForbidden()->assertInertia(fn (Assert $page) => $page->component('Shop/PlanEnded')
            ->where('planEnded.owner', true)->where('planEnded.pay', 'telebirr 0900 000 000'));
        $this->withHeader('X-Inertia', 'true')->post('/shop/products/add', ['name' => 'Soap'])->assertStatus(303)->assertRedirect('/shop/products/create');
        $this->assertDatabaseCount('products', 0);

        $this->flushHeaders()->signIn($cashier);
        $this->get('/shop/products/create')->assertForbidden()->assertDontSee('Shop/PlanEnded', false)->assertDontSee('telebirr 0900 000 000');
    }

    public function test_the_shop_step_waits_until_the_owner_lets_buyers_call(): void
    {
        $owner = User::factory()->owner()->create();
        $owner->tenant->forceFill(['phone' => '0911000001'])->save();
        $this->signIn($owner);
        $step = fn (bool $done) => $this->get('/shop')->assertInertia(fn (Assert $page) => $page->where('steps.shop', $done));
        $step(false);

        $this->patch('/shop/settings', ['name' => 'Selam Market', 'phone' => '0911000001', 'confirm_public_contact' => true])->assertSessionHasNoErrors();

        $step(true);
    }

    public function test_new_shops_get_what_their_plan_says(): void
    {
        $this->ask();
        $shop = $this->openRequest();
        $may = fn (string $feature): bool => (bool) $shop->fresh()->plan_snapshot_json['features'][$feature];

        $this->assertSame([3, 500], [$shop->plan_snapshot_json['max_users'], $shop->plan_snapshot_json['max_products']]);
        $this->assertSame([false, false, false, false, true, true], array_map($may, ['long_reports', 'report_files', 'customer_list', 'bulk_import', 'expenses', 'role_permissions']));

        $this->pay($shop, ['plan_id' => SubscriptionPlan::where('slug', 'premium')->value('id'), 'amount' => '600'])->assertSessionHasNoErrors();
        $this->assertSame([15, 5000, true], [$shop->fresh()->plan_snapshot_json['max_users'], $shop->fresh()->plan_snapshot_json['max_products'], $may('customer_list')]);
    }

    public function test_basic_keeps_premium_pages_closed_for_a_new_shop(): void
    {
        $basic = SubscriptionPlan::where('slug', 'basic')->sole();
        $new = Tenant::factory()->create(['plan_id' => $basic->id]);
        $new->forceFill(['plan_snapshot_json' => app(PlanEligibility::class)->snapshot($basic)])->save();
        $owner = User::factory()->owner()->create(['tenant_id' => $new->id]);
        $this->signIn($owner);
        $today = now('Africa/Addis_Ababa')->toDateString();

        $this->get('/shop/customers')->assertForbidden();
        $this->get('/shop/reports/export')->assertForbidden();
        $this->get('/shop/catalog-imports')->assertForbidden();
        $this->get('/shop/reports?from='.$today)->assertOk();
        $this->get('/shop/reports?from=2026-01-01&to=2026-03-01')->assertStatus(422);
    }
}
