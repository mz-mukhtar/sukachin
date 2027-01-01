<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class AccountEditTest extends TestCase
{
    use RefreshDatabase;

    private function signIn(User $user): static
    {
        return $this->withSession(['auth_version' => $user->fresh()->session_version])->actingAs($user->fresh());
    }

    public function test_a_person_changes_their_own_name_and_the_owner_can_read_it(): void
    {
        $owner = User::factory()->owner()->create();
        $cashier = User::factory()->create(['tenant_id' => $owner->tenant_id, 'name' => 'Sara']);

        $this->signIn($cashier)->post('/account/name', ['name' => '', 'role' => 'owner'])->assertSessionHasErrors('name');
        $this->signIn($cashier)->post('/account/name', ['name' => 'Sara Tesfaye', 'role' => 'owner'])->assertRedirect('/account');

        $this->assertSame(['Sara Tesfaye', 'cashier'], [$cashier->fresh()->name, $cashier->fresh()->role]);
        $this->assertSame('{"old":"Sara","new":"Sara Tesfaye"}', DB::table('shop_activity')->where('tenant_id', $owner->tenant_id)->where('event', 'account.name_changed')->value('details'));
        $this->signIn($owner)->get('/shop/activity')->assertOk();
    }

    public function test_the_password_is_changed_with_the_present_one_and_other_sign_ins_end(): void
    {
        $user = User::factory()->owner()->create();
        $version = $user->session_version;
        $new = ['password' => 'A-much-better-1', 'password_confirmation' => 'A-much-better-1'];

        $this->signIn($user)->post('/account/password', $new + ['current_password' => 'wrong'])->assertSessionHasErrors('current_password');
        $this->signIn($user)->post('/account/password', ['current_password' => 'password', 'password' => 'short', 'password_confirmation' => 'short'])->assertSessionHasErrors('password');
        $this->assertTrue(Hash::check('password', $user->fresh()->password));

        $this->signIn($user)->post('/account/password', $new + ['current_password' => 'password'])->assertRedirect('/account')->assertSessionHasNoErrors();
        $this->assertTrue(Hash::check('A-much-better-1', $user->fresh()->password));
        $this->assertGreaterThan($version, $user->fresh()->session_version);
        // This browser stays signed in; one that was signed in before does not.
        $this->get('/account')->assertOk();
        $this->withSession(['auth_version' => $version])->actingAs($user->fresh())->get('/account')->assertRedirect('/login');
    }
}
