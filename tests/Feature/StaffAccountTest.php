<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\Auth\AccountLinks;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Concerns\BuildsPayments;
use Tests\TestCase;

class StaffAccountTest extends TestCase
{
    use BuildsPayments, RefreshDatabase;

    /** @param array<string, mixed> $more @return array<string, mixed> */
    private function form(User $person, array $more = []): array
    {
        return $more + ['name' => $person->name, 'role' => $person->role, 'is_active' => true, 'current_password' => 'password'];
    }

    public function test_an_account_with_an_open_cash_box_cannot_be_turned_off_until_it_is_counted(): void
    {
        $owner = User::factory()->owner()->create();
        $cashier = $this->staff($owner);
        $session = $this->open($owner, $cashier);
        $this->loginAs($owner);
        $this->get('/shop/staff/'.$cashier->id)->assertInertia(fn (Assert $page) => $page->where('openBox', 'Counter'));

        $this->patchJson('/shop/staff/'.$cashier->id, $this->form($cashier, ['is_active' => false]))->assertUnprocessable()->assertJsonValidationErrors(['is_active' => 'adminui.close_box_first']);
        $this->assertTrue($cashier->fresh()->is_active);

        $this->act('sales/drawer/cash.close', ['session' => $session, 'amount' => '100'])->assertOk();
        $this->patch('/shop/staff/'.$cashier->id, $this->form($cashier, ['is_active' => false]))->assertSessionHasNoErrors();
        $this->assertFalse($cashier->fresh()->is_active);
        $this->assertDatabaseHas('cash_sessions', ['id' => $session, 'user_id' => $cashier->id, 'counted_minor' => 10000]);
    }

    public function test_the_owner_corrects_a_staff_email_and_it_is_recorded(): void
    {
        $owner = User::factory()->owner()->create();
        $cashier = $this->staff($owner);
        $second = User::factory()->owner()->create(['tenant_id' => $owner->tenant_id]);
        $this->loginAs($owner);
        $old = $cashier->email;

        $this->patch('/shop/staff/'.$cashier->id, $this->form($cashier, ['email' => $second->email]))->assertSessionHasErrors(['email' => 'adminui.email_taken']);
        $this->patchJson('/shop/staff/'.$second->id, $this->form($second, ['email' => 'mine@example.test']))->assertForbidden();
        $this->patch('/shop/staff/'.$cashier->id, $this->form($cashier, ['email' => 'right@example.test']))->assertSessionHasNoErrors();

        $cashier = $cashier->fresh();
        $this->assertSame('right@example.test', $cashier->email);
        $this->assertNull($cashier->email_verified_at, 'the new address is not proven yet');
        $details = json_decode(DB::table('shop_activity')->where('event', 'staff.email_changed')->value('details'), true);
        $this->assertSame([$old, 'right@example.test'], [$details['old'], $details['new']]);
        $this->assertSame($second->email, $second->fresh()->email);
    }

    public function test_a_waiting_invitation_moves_to_the_corrected_address(): void
    {
        Mail::fake();
        $owner = User::factory()->owner()->create();
        $this->loginAs($owner);
        $this->post('/shop/staff', ['name' => 'Abel', 'email' => 'wrong@example.test', 'role' => 'cashier'])->assertSessionHasNoErrors();
        $invited = User::query()->where('email', 'wrong@example.test')->sole();
        $link = DB::table('account_links')->where('user_id', $invited->id)->value('token_hash');

        $this->patch('/shop/staff/'.$invited->id, $this->form($invited, ['email' => 'abel@example.test', 'is_active' => false]))->assertSessionHasNoErrors();

        $this->assertSame('abel@example.test', DB::table('staff_invitations')->where('user_id', $invited->id)->value('email'));
        $new = DB::table('account_links')->where('user_id', $invited->id)->sole();
        $this->assertSame('abel@example.test', $new->email);
        $this->assertNotSame($link, $new->token_hash);
        $this->assertFalse(app(AccountLinks::class)->consumeInvitation('wrong@example.test', Str::random(64), 'Staff-Password-123'));
    }
}
