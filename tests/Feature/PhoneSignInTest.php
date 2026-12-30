<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\AccountPhone;
use App\Support\PhoneNumber;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\Concerns\BuildsPayments;
use Tests\TestCase;

class PhoneSignInTest extends TestCase
{
    use BuildsPayments, LazilyRefreshDatabase;

    private function withPhone(string $phone, array $more = []): User
    {
        $user = User::factory()->owner()->create($more);
        app(AccountPhone::class)->set($user, $phone);
        $user->save();

        return $user;
    }

    private function signIn(string $identifier, string $password = 'password', bool $ownPhone = false): TestResponse
    {
        return $this->post('/login', ['email' => $identifier, 'password' => $password] + ($ownPhone ? ['own_phone' => true] : []));
    }

    /** What the phone does later: the usual session has ended, only the cookie it was given is left. */
    private function comeBackWith(TestResponse $signedIn): TestResponse
    {
        $name = Auth::guard('web')->getRecallerName();
        $cookie = $signedIn->getCookie($name)->getValue();
        $this->flushSession();
        $this->app['auth']->forgetGuards();

        return $this->withCookie($name, $cookie)->get('/shop');
    }

    #[TestWith(['0911234567', '+251911234567'])]
    #[TestWith(['07 12 34 56 78', '+251712345678'])]
    #[TestWith(['+251 911-234-567', '+251911234567'])]
    #[TestWith(['251712345678', '+251712345678'])]
    #[TestWith(['(0911) 234 567', '+251911234567'])]
    public function test_the_ways_people_write_a_number_save_the_same_one(string $typed, string $saved): void
    {
        $this->assertSame($saved, PhoneNumber::normalize($typed));
    }

    #[TestWith(['0111234567'])]
    #[TestWith(['091123456'])]
    #[TestWith(['+1 911 234 567'])]
    #[TestWith(['my phone'])]
    public function test_other_numbers_are_not_mobile_numbers(string $typed): void
    {
        $this->assertNull(PhoneNumber::normalize($typed));
    }

    public function test_a_person_signs_in_with_the_phone_in_any_form_or_the_email(): void
    {
        $owner = $this->withPhone('0911234567');

        foreach (['0911234567', '+251911234567', '0911 234 567', $owner->email] as $identifier) {
            $this->signIn($identifier)->assertRedirect('/shop');
            $this->post('/logout');
        }
        $this->signIn('0911234567', 'wrong')->assertSessionHasErrors(['email' => 'authui.invalid_credentials']);
        $this->signIn('0922222222')->assertSessionHasErrors(['email' => 'authui.invalid_credentials']);
    }

    public function test_one_number_belongs_to_one_account(): void
    {
        $this->withPhone('0911234567');
        $other = User::factory()->owner()->create();
        $this->loginAs($other);

        $this->post('/account/phone', ['phone' => '+251911234567', 'current_password' => 'password'])->assertSessionHasErrors(['phone' => 'adminui.phone_taken']);
        $this->post('/account/phone', ['phone' => '0933333333', 'current_password' => 'wrong'])->assertSessionHasErrors(['current_password' => 'adminui.password_required']);
        $this->post('/account/phone', ['phone' => '12345', 'current_password' => 'password'])->assertSessionHasErrors(['phone' => 'adminui.phone_invalid']);
        $this->assertNull($other->fresh()->login_phone);
        $this->post('/account/phone', ['phone' => '0933 333 333', 'current_password' => 'password'])->assertSessionHasNoErrors();
        $this->assertSame(['+251933333333', '+251933333333'], [$other->fresh()->phone, $other->fresh()->login_phone]);
        $this->get('/account')->assertInertia(fn (Assert $page) => $page->where('signInPhone', '+251933333333')->has('account', 3));
    }

    public function test_a_number_two_older_accounts_share_signs_in_neither_and_cannot_be_taken(): void
    {
        User::factory()->owner()->create(['phone' => '0944444444']);
        User::factory()->owner()->create(['phone' => '+251944444444']);
        $this->loginAs($new = User::factory()->owner()->create());

        $this->post('/account/phone', ['phone' => '0944444444', 'current_password' => 'password'])->assertSessionHasErrors(['phone' => 'adminui.phone_taken']);
        $this->post('/logout');
        $this->signIn('0944444444')->assertSessionHasErrors('email');
    }

    public function test_phone_and_email_share_one_limit_and_unknown_accounts_look_the_same(): void
    {
        $owner = $this->withPhone('0911234567');

        foreach ([$owner->email, '0911234567', $owner->email, '+251911234567', $owner->email] as $identifier) {
            $this->signIn($identifier, 'wrong')->assertSessionHasErrors(['email' => 'authui.invalid_credentials']);
        }
        $this->signIn('0911234567')->assertSessionHasErrors(['email' => 'authui.throttled']);
        $this->signIn($owner->email)->assertSessionHasErrors(['email' => 'authui.throttled']);

        foreach (range(1, 5) as $attempt) {
            $this->signIn('0955555555', 'wrong')->assertSessionHasErrors(['email' => 'authui.invalid_credentials']);
        }
        $this->signIn('+251955555555')->assertSessionHasErrors(['email' => 'authui.throttled']);
    }

    public function test_their_own_phone_stays_signed_in_for_thirty_days_and_no_other(): void
    {
        $owner = User::factory()->owner()->create();
        $name = Auth::guard('web')->getRecallerName();

        $this->signIn($owner->email)->assertRedirect('/shop')->assertCookieMissing($name);
        $this->post('/logout');

        $signedIn = $this->signIn($owner->email, ownPhone: true)->assertRedirect('/shop')->assertCookie($name);
        $days = ($signedIn->getCookie($name)->getExpiresTime() - now()->getTimestamp()) / 86400;
        $this->assertEqualsWithDelta(30, $days, 0.01);

        $this->comeBackWith($signedIn)->assertOk();
    }

    #[TestWith(['password'])]
    #[TestWith(['turned off'])]
    #[TestWith(['rights changed'])]
    public function test_a_security_change_ends_their_own_phone(string $change): void
    {
        $owner = User::factory()->owner()->create();
        $cashier = $this->staff($owner);
        $signedIn = $this->signIn($cashier->email, ownPhone: true)->assertRedirect('/shop');

        $cashier = $cashier->fresh();
        match ($change) {
            'password' => $cashier->forceFill(['password' => 'Another-Password-1'])->save(),
            'turned off' => $cashier->forceFill(['is_active' => false])->save(),
            'rights changed' => $cashier->forceFill(['permissions_json' => ['schema_version' => 2, 'added' => [], 'removed' => ['sales.create']]])->save(),
        };

        $this->comeBackWith($signedIn)->assertRedirect('/login');
    }

    public function test_signing_out_other_phones_ends_them_and_keeps_this_one(): void
    {
        $owner = User::factory()->owner()->create();
        $elsewhere = $this->signIn($owner->email, ownPhone: true);
        $version = $owner->fresh()->session_version;

        $this->post('/account/sign-out-others')->assertRedirect('/account');

        $this->assertSame($version + 1, $owner->fresh()->session_version);
        $this->get('/account')->assertOk();
        $this->comeBackWith($elsewhere)->assertRedirect('/login');
    }

    public function test_signing_out_on_one_phone_leaves_the_others_signed_in(): void
    {
        $owner = User::factory()->owner()->create();
        $first = $this->signIn($owner->email, ownPhone: true);
        $token = $owner->fresh()->remember_token;

        $this->post('/logout')->assertRedirect('/');

        $this->assertSame($token, $owner->fresh()->remember_token);
        $this->comeBackWith($first)->assertOk();
    }

    public function test_the_password_link_goes_to_the_accounts_own_email(): void
    {
        $owner = User::factory()->owner()->create();
        $this->loginAs($owner);

        $this->post('/account/password-link')->assertRedirect('/account');

        $this->assertSame($owner->email, DB::table('account_links')->where('user_id', $owner->id)->where('purpose', 'reset')->value('email'));
    }
}
