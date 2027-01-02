<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\Tenant;
use App\Models\User;
use App\Services\ShopTasks;
use App\Support\OptionalTools;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Concerns\BuildsPayments;
use Tests\TestCase;

class OptionalToolsTest extends TestCase
{
    use BuildsPayments, RefreshDatabase;

    /** @return array{owner: User, tenant: Tenant} */
    private function shop(): array
    {
        $owner = User::factory()->owner()->create();
        $this->stock($owner);

        return ['owner' => $owner, 'tenant' => $owner->tenant];
    }

    private function switchOff(Tenant $tenant, string ...$tools): void
    {
        $tenant->forceFill(['tools_off' => $tools])->save();
    }

    public function test_the_owner_turns_a_tool_on_and_off_and_nothing_is_deleted(): void
    {
        $shop = $this->shop();
        $this->switchOff($shop['tenant'], ...OptionalTools::KEYS);
        DB::table('customers')->insert(['tenant_id' => $shop['tenant']->id, 'name' => 'Abebe', 'created_at' => now(), 'updated_at' => now()]);
        $this->loginAs($shop['owner']);

        $this->get('/shop')->assertInertia(fn (Assert $page) => $page->where('tools.customers', false)
            ->where('navigation', fn ($links) => ! collect($links)->contains('label', 'retail.customers')));
        $this->patch('/shop/settings/tools', ['tool' => 'customers', 'on' => true])->assertSessionHasNoErrors()->assertRedirect();
        $this->assertNotContains('customers', $shop['tenant']->fresh()->tools_off);
        $this->patch('/shop/settings/tools', ['tool' => 'customers', 'on' => false])->assertRedirect();
        $this->assertContains('customers', $shop['tenant']->fresh()->tools_off);
        $this->assertDatabaseHas('customers', ['tenant_id' => $shop['tenant']->id, 'name' => 'Abebe']);
        $this->patch('/shop/settings/tools', ['tool' => 'profit', 'on' => true])->assertSessionHasErrors('tool');
    }

    public function test_only_the_owner_can_switch_a_tool(): void
    {
        $shop = $this->shop();
        $manager = $this->staff($shop['owner'], 'manager');
        $this->loginAs($manager);

        $this->get('/shop/settings/tools')->assertForbidden();
        $this->patch('/shop/settings/tools', ['tool' => 'cash', 'on' => false])->assertForbidden();
        $this->assertTrue(OptionalTools::on($shop['tenant']->fresh(), 'cash'));
    }

    public function test_without_cash_counting_a_sale_needs_no_opening_and_money_can_go_out(): void
    {
        $shop = $this->shop();
        $this->switchOff($shop['tenant'], 'cash');
        $this->loginAs($shop['owner']);

        $this->get('/shop/sales')->assertOk();
        $session = DB::table('cash_sessions')->where('tenant_id', $shop['tenant']->id)->sole();
        $this->assertSame(0, (int) $session->opening_minor);
        $this->assertNull($session->closed_at);
        $this->get('/shop/sales/cash')->assertRedirect('/shop/sales');

        // Nothing was put in the box, so a shop that counts it would refuse this.
        $this->act('expenses', ['title' => 'Transport', 'reason' => 'Taxi', 'amount' => '250', 'date' => now('Africa/Addis_Ababa')->toDateString(), 'source' => 'box'])->assertOk();
        $this->assertSame(-25000, (int) DB::table('cash_entries')->sum('amount_minor'));
    }

    public function test_turning_counting_on_closes_the_quiet_box_without_a_missing_figure(): void
    {
        $shop = $this->shop();
        $this->switchOff($shop['tenant'], 'cash');
        $this->loginAs($shop['owner']);
        $this->get('/shop/sales')->assertOk();

        $this->patch('/shop/settings/tools', ['tool' => 'cash', 'on' => true])->assertSessionHasNoErrors();

        $session = DB::table('cash_sessions')->where('tenant_id', $shop['tenant']->id)->sole();
        $this->assertNotNull($session->closed_at);
        $this->assertNull($session->counted_minor);
        $this->assertNull($session->variance_minor);
        $this->get('/shop/sales/cash')->assertOk();
    }

    public function test_switching_counting_on_in_the_morning_does_not_send_the_evening_summary_early(): void
    {
        $this->travelTo('2027-01-07 06:00:00');
        $shop = $this->shop();
        $this->switchOff($shop['tenant'], 'cash');
        DB::table('push_subscriptions')->insert(['user_id' => $shop['owner']->id, 'endpoint_hash' => str_repeat('a', 64), 'endpoint' => 'https://fcm.googleapis.com/a',
            'p256dh' => 'k', 'auth' => 'a', 'language' => 'en', 'calendar' => 'ethiopian', 'created_at' => now()]);
        $this->loginAs($shop['owner']);
        $this->get('/shop/sales')->assertOk();
        $this->patch('/shop/settings/tools', ['tool' => 'cash', 'on' => true])->assertRedirect();
        $heard = fn (): int => DB::table('phone_messages')->where('kind', 'summary')->count();

        $this->travel(16)->minutes();
        app(ShopTasks::class)->run();
        $this->assertSame(0, $heard());

        $this->travelTo('2027-01-07 18:00:00');
        app(ShopTasks::class)->run();
        $this->assertSame(1, $heard());
    }

    public function test_a_delivery_needs_no_supplier_when_suppliers_are_off(): void
    {
        $shop = $this->shop();
        $this->loginAs($shop['owner']);
        $this->postJson('/shop/receipts', [])->assertJsonValidationErrors('supplier_id');

        $this->switchOff($shop['tenant'], 'suppliers');
        $this->loginAs($shop['owner']->fresh());
        $item = DB::table('products')->where('tenant_id', $shop['tenant']->id)->value('id');
        $this->post('/shop/receipts', ['operation_key' => (string) Str::uuid(), 'supplier_id' => '', 'received_date' => now('Africa/Addis_Ababa')->toDateString(),
            'transport_total' => '0', 'labor_total' => '0', 'lines' => [['product_id' => $item, 'unit' => 'pcs', 'quantity' => '1', 'unit_purchase_cost' => '20', 'stock_status' => 'saleable']]])
            ->assertSessionHasNoErrors()->assertRedirect();
        $this->assertDatabaseHas('inventory_receipts', ['tenant_id' => $shop['tenant']->id, 'supplier_id' => null]);
    }

    /** @return array{owner: User, tenant: Tenant, sale: int, data: array<string, mixed>} a shop that has sold three of something */
    private function soldShop(): array
    {
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $session = $this->open($owner, $owner);
        $sale = $this->pay($session, $item, 'cash', '3');
        $data = ['reason' => 'Sold by mistake', 'session' => $session,
            'items' => [['line' => (int) DB::table('sale_lines')->value('id'), 'quantity' => '1', 'disposition' => 'resellable']]];

        return ['owner' => $owner, 'tenant' => $owner->tenant, 'sale' => $sale, 'data' => $data];
    }

    public function test_without_returns_only_the_owner_can_put_a_wrong_sale_right(): void
    {
        $shop = $this->soldShop();
        $manager = $this->staff($shop['owner'], 'manager');
        $this->loginAs($shop['owner']);
        $this->act('settings/returns', ['mode' => 'two'])->assertOk();
        $this->switchOff($shop['tenant'], 'returns');

        $this->loginAs($manager);
        $this->get('/shop')->assertInertia(fn (Assert $page) => $page->where('navigation', fn ($links) => ! collect($links)->contains('label', 'retail.returns')));
        $this->get('/shop/returns')->assertForbidden();
        $this->get('/shop/sales/'.$shop['sale'])->assertInertia(fn (Assert $page) => $page->where('canReturn', false));
        $this->act('returns/quote/'.$shop['sale'], ['items' => $shop['data']['items']])->assertForbidden();
        $this->act('returns/refund/'.$shop['sale'], $shop['data'])->assertForbidden();

        $this->loginAs($shop['owner']->fresh());
        $this->get('/shop')->assertInertia(fn (Assert $page) => $page->where('tools.returns', false)
            ->where('navigation', fn ($links) => ! collect($links)->contains('label', 'retail.returns')));
        $this->get('/shop/settings/returns')->assertRedirect('/shop/settings/tools');
        $this->act('settings/returns', ['mode' => 'one'])->assertForbidden();
        $this->get('/shop/sales/'.$shop['sale'])->assertInertia(fn (Assert $page) => $page->where('canReturn', true));
        // The two-person rule does not apply: nobody else is allowed to be the second person.
        $this->act('returns/refund/'.$shop['sale'], $shop['data'])->assertOk();
        $this->assertDatabaseHas('customer_returns', ['sale_id' => $shop['sale'], 'status' => 'posted']);
    }

    public function test_the_owner_can_finish_what_staff_asked_for_before_returns_were_switched_off(): void
    {
        $shop = $this->soldShop();
        $manager = $this->staff($shop['owner'], 'manager');
        $this->loginAs($manager);
        $id = $this->act('returns/request/'.$shop['sale'], $shop['data'])->assertOk()->json('id');
        $this->switchOff($shop['tenant'], 'returns');

        $this->loginAs($shop['owner']->fresh());
        $this->get('/shop/settings/tools')->assertInertia(fn (Assert $page) => $page->where('unfinishedReturns', 1));
        $this->get('/shop/returns?return='.$id)->assertOk();
        $this->act('returns/finish/'.$id, ['version' => 1])->assertOk();
        $this->assertDatabaseHas('customer_returns', ['id' => $id, 'status' => 'posted']);

        // Switched on again, staff have what they had.
        $this->patch('/shop/settings/tools', ['tool' => 'returns', 'on' => true])->assertRedirect();
        $this->loginAs($manager->fresh());
        $this->get('/shop/returns')->assertOk();
    }

    public function test_money_that_never_arrived_can_still_be_undone_without_returns(): void
    {
        $shop = $this->soldShop();
        $this->switchOff($shop['tenant'], 'returns');
        $this->loginAs($shop['owner']->fresh());
        $sale = $this->pay((int) $shop['data']['session'], Product::query()->withoutGlobalScopes()->where('tenant_id', $shop['tenant']->id)->firstOrFail(), 'telebirr');

        $this->act('payments/'.$sale.'/check', ['answer' => 'problem'])->assertOk();

        $this->act('payments/'.$sale.'/resolve', ['outcome' => 'returned'])->assertOk();
        $this->assertDatabaseHas('customer_returns', ['sale_id' => $sale, 'status' => 'posted']);
    }

    public function test_the_returns_update_leaves_the_other_choices_alone(): void
    {
        $shop = $this->shop();
        $this->switchOff($shop['tenant'], 'cash');
        (require database_path('migrations/2027_01_02_150000_switch_returns_off.php'))->up();

        $this->assertEqualsCanonicalizing(['cash', 'returns'], $shop['tenant']->fresh()->tools_off);
    }

    public function test_the_update_switches_every_shop_off(): void
    {
        $shop = $this->shop();
        (require database_path('migrations/2027_01_02_140000_switch_extra_tools_off.php'))->up();

        $this->assertSame(array_fill_keys(OptionalTools::KEYS, false), OptionalTools::all($shop['tenant']->fresh()));
        $this->assertDatabaseHas('suppliers', ['tenant_id' => $shop['tenant']->id]);
    }

    public function test_the_first_update_keeps_what_a_shop_already_uses(): void
    {
        $shop = $this->shop();
        DB::table('customers')->insert(['tenant_id' => $shop['tenant']->id, 'name' => 'Abebe', 'created_at' => now(), 'updated_at' => now()]);
        $migration = require database_path('migrations/2027_01_02_130000_add_tools_off_to_tenants.php');
        $migration->down();
        $migration->up();

        $tenant = $shop['tenant']->fresh();
        $this->assertTrue(OptionalTools::on($tenant, 'customers'));
        $this->assertTrue(OptionalTools::on($tenant, 'suppliers'));
        $this->assertFalse(OptionalTools::on($tenant, 'counts'));
        $this->assertFalse(OptionalTools::on($tenant, 'cash'));
        $this->assertFalse(OptionalTools::on($tenant, 'history'));
    }
}
