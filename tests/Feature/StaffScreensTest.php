<?php

namespace Tests\Feature;

use App\Models\Tenant;
use App\Models\User;
use App\Support\AccessSwitches;
use App\Support\Capabilities;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Concerns\BuildsPayments;
use Tests\TestCase;

class StaffScreensTest extends TestCase
{
    use BuildsPayments, LazilyRefreshDatabase;

    private function may(User $person, string $capability): bool
    {
        $person = $person->fresh();

        return $this->withinTenant($person->tenant, fn (): bool => app(Capabilities::class)->allows($person, $capability));
    }

    /** @param array<string, string> $switches */
    private function change(User $person, array $switches, array $more = []): void
    {
        $this->patch('/shop/staff/'.$person->id, $more + ['name' => $person->name, 'role' => $person->role, 'is_active' => true, 'switches' => $switches, 'current_password' => 'password'])
            ->assertSessionHasNoErrors()->assertRedirect();
    }

    public function test_every_job_starts_with_the_switches_the_owner_was_shown(): void
    {
        $this->assertSame([
            'manager' => ['sell' => 'on', 'past_sales' => 'on', 'products' => 'on', 'stock' => 'on', 'correct' => 'partly', 'refunds' => 'partly', 'check_money' => 'off', 'expenses' => 'on', 'reports' => 'partly'],
            'cashier' => ['sell' => 'on', 'past_sales' => 'on', 'products' => 'off', 'stock' => 'off', 'correct' => 'off', 'refunds' => 'off', 'check_money' => 'off', 'expenses' => 'off', 'reports' => 'off'],
            'storekeeper' => ['sell' => 'off', 'past_sales' => 'off', 'products' => 'off', 'stock' => 'on', 'correct' => 'off', 'refunds' => 'off', 'check_money' => 'off', 'expenses' => 'off', 'reports' => 'partly'],
            'accountant' => ['sell' => 'off', 'past_sales' => 'on', 'products' => 'off', 'stock' => 'off', 'correct' => 'off', 'refunds' => 'off', 'check_money' => 'on', 'expenses' => 'on', 'reports' => 'on'],
        ], AccessSwitches::jobs());
    }

    public function test_adding_a_person_needs_only_a_name_an_email_and_a_job(): void
    {
        $owner = User::factory()->owner()->create();
        $this->loginAs($owner);
        $this->get('/shop/staff/add')->assertInertia(fn (Assert $page) => $page->component('Shop/Staff/Add')->where('jobs.cashier.sell', 'on'));

        $this->post('/shop/staff', ['name' => 'Abel', 'email' => 'abel@example.test', 'role' => 'cashier'])->assertSessionHasNoErrors();
        $this->post('/shop/staff', ['name' => 'Sara', 'email' => 'sara@example.test', 'role' => 'accountant'])->assertSessionHasNoErrors();
        $this->post('/shop/staff', ['name' => 'Mimi', 'email' => 'mimi@example.test', 'role' => 'cashier', 'switches' => ['past_sales' => 'off', 'stock' => 'on']])->assertSessionHasNoErrors();

        $rights = fn (string $email): ?array => User::query()->where('email', $email)->sole()->permissions_json;
        $this->assertNull($rights('abel@example.test'), 'an untouched person is exactly their job');
        $this->assertSame(['payments.check'], $rights('sara@example.test')['added']);
        $this->assertContains('costs.view', $rights('mimi@example.test')['added']);
        $this->assertContains('sales.history', $rights('mimi@example.test')['removed']);
        $this->post('/shop/staff', ['name' => 'Boss', 'email' => 'boss@example.test', 'role' => 'owner'])->assertSessionHasErrors();
        $this->post('/shop/staff', ['name' => 'Bad', 'email' => 'bad@example.test', 'role' => 'cashier', 'switches' => ['owner_money' => 'on']])->assertSessionHasErrors('switches');
    }

    /** The list and the person's page both read this. */
    private function notSent(User $person): bool
    {
        $seen = [];
        foreach (['/shop/staff', '/shop/staff/'.$person->id] as $page) {
            $props = $this->get($page)->assertOk()->viewData('page')['props'];
            $seen[] = $props['person']['not_sent'] ?? collect($props['staff']['data'])->firstWhere('id', $person->id)['not_sent'];
        }
        $this->assertSame($seen[0], $seen[1]);

        return $seen[0];
    }

    public function test_the_owner_is_told_when_the_invitation_email_was_not_sent(): void
    {
        $owner = User::factory()->owner()->create();
        $this->loginAs($owner);
        $resend = fn (User $person) => $this->post('/shop/staff/'.$person->id.'/invitation', ['action' => 'resend', 'current_password' => 'password']);

        // Mail that only goes to the log reaches nobody.
        config(['mail.default' => 'log']);
        $this->post('/shop/staff', ['name' => 'Abel', 'email' => 'abel@example.test', 'role' => 'cashier'])->assertSessionHas('status', 'staff.saved_not_sent');
        $abel = User::query()->where('email', 'abel@example.test')->sole();
        $this->assertTrue($this->notSent($abel));

        config(['mail.default' => 'array']);
        $this->travel(61)->seconds();
        $resend($abel)->assertSessionHas('status', 'adminui.saved');
        $this->assertFalse($this->notSent($abel));

        // Asked for again at once, nothing new goes out, and the earlier email still counts.
        $resend($abel)->assertSessionHas('status', 'staff.saved_not_sent');
        $this->assertFalse($this->notSent($abel));

        config(['mail.default' => 'log']);
        $this->patch('/shop/staff/'.$abel->id, ['name' => 'Abel', 'email' => 'abel.new@example.test', 'role' => 'cashier', 'is_active' => false, 'current_password' => 'password'])
            ->assertSessionHasNoErrors()->assertSessionHas('status', 'staff.saved_not_sent');
        $this->assertTrue($this->notSent($abel));
    }

    public function test_switches_give_and_take_away_on_the_server_and_are_recorded(): void
    {
        $owner = User::factory()->owner()->create();
        $cashier = $this->staff($owner);
        $this->loginAs($owner);
        $version = $cashier->session_version;

        $this->change($cashier, ['reports' => 'on', 'past_sales' => 'off']);

        $this->assertSame([true, true, true, false, false], [$this->may($cashier, 'reports.financial'), $this->may($cashier, 'costs.view'), $this->may($cashier, 'sales.create'), $this->may($cashier, 'sales.history'), $this->may($cashier, 'customers.view')]);
        $this->assertFalse($this->may($cashier, 'shop.settings.update'));
        $this->assertGreaterThan($version, $cashier->fresh()->session_version, 'they sign in again');
        $event = json_decode(DB::table('shop_activity')->where('event', 'staff.permissions_changed')->value('details'), true);
        $this->assertSame(['past_sales' => 'off', 'reports' => 'on'], $event['switches']);

        $this->change($cashier->fresh(), ['reports' => 'off', 'past_sales' => 'on']);
        $this->assertNull($cashier->fresh()->permissions_json, 'back to the job');
    }

    public function test_turning_off_new_stock_and_reports_hides_what_was_paid(): void
    {
        $owner = User::factory()->owner()->create();
        $keeper = $this->staff($owner, 'storekeeper');
        $this->loginAs($owner);

        $this->assertTrue($this->may($keeper, 'costs.view'));
        $this->change($keeper, ['stock' => 'off', 'reports' => 'partly']);
        $this->assertSame([false, false, true], [$this->may($keeper, 'costs.view'), $this->may($keeper, 'inventory.receive'), $this->may($keeper, 'reports.inventory')]);
        $this->change($keeper->fresh(), ['reports' => 'on']);
        $this->assertTrue($this->may($keeper, 'costs.view'));
    }

    public function test_a_switch_left_partly_keeps_what_the_person_had(): void
    {
        $owner = User::factory()->owner()->create();
        $manager = $this->staff($owner, 'manager');
        $this->loginAs($owner);

        $this->change($manager, ['correct' => 'partly', 'refunds' => 'partly', 'reports' => 'partly', 'stock' => 'on']);

        $this->assertNull($manager->fresh()->permissions_json);
        $this->change($manager, ['refunds' => 'on']);
        $this->assertSame([true, true, false], [$this->may($manager, 'sales.refund'), $this->may($manager, 'returns.finish'), $this->may($manager, 'inventory.correct')]);
    }

    public function test_a_new_job_starts_from_that_job_again(): void
    {
        $owner = User::factory()->owner()->create();
        $person = $this->staff($owner);
        $this->loginAs($owner);
        DB::table('staff_invitations')->insert(['tenant_id' => $owner->tenant_id, 'user_id' => $person->id, 'created_by' => $owner->id, 'email' => $person->email, 'role' => 'cashier', 'status' => 'accepted', 'expires_at' => now(), 'created_at' => now(), 'updated_at' => now()]);
        $this->change($person, ['reports' => 'on']);

        $this->change($person->fresh(), [], ['role' => 'storekeeper', 'switches' => AccessSwitches::jobs()['storekeeper']]);

        $this->assertSame([false, true, false], [$this->may($person, 'reports.financial'), $this->may($person, 'inventory.receive'), $this->may($person, 'sales.create')]);
        $this->assertNull($person->fresh()->permissions_json);
    }

    public function test_only_the_owner_opens_or_changes_what_a_person_can_do(): void
    {
        $owner = User::factory()->owner()->create();
        $manager = $this->staff($owner, 'manager');
        $cashier = $this->staff($owner);
        $other = User::factory()->owner()->create(['tenant_id' => Tenant::factory()]);

        $this->loginAs($manager);
        foreach (['/shop/staff/add', '/shop/staff/'.$cashier->id] as $page) {
            $this->get($page)->assertForbidden();
        }
        $this->patchJson('/shop/staff/'.$cashier->id, ['name' => 'X', 'role' => 'cashier', 'is_active' => true, 'switches' => ['reports' => 'on'], 'current_password' => 'password'])->assertForbidden();
        $this->loginAs($owner);
        $this->get('/shop/staff/'.$cashier->id)->assertInertia(fn (Assert $page) => $page->component('Shop/Staff/Access')->where('states.sell', 'on')->where('editable', true)->missing('person.password'));
        $this->get('/shop/staff/'.$owner->id)->assertInertia(fn (Assert $page) => $page->where('editable', false)->where('states', null));
        $this->patchJson('/shop/staff/'.$owner->id, ['name' => $owner->name, 'role' => 'owner', 'is_active' => true, 'switches' => ['sell' => 'off'], 'current_password' => 'password'])->assertForbidden();
        $this->get('/shop/staff/'.$other->id)->assertNotFound();
        $this->patchJson('/shop/staff/'.$other->id, ['name' => 'X', 'role' => 'cashier', 'is_active' => true, 'current_password' => 'password'])->assertNotFound();
    }
}
