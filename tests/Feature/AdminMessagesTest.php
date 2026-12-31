<?php

namespace Tests\Feature;

use App\Mail\AccountRecoveryMail;
use App\Mail\AdminMessageMail;
use App\Mail\EmailChangedMail;
use App\Models\User;
use App\Services\PushSender;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Testing\TestResponse;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class AdminMessagesTest extends TestCase
{
    use LazilyRefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        Mail::fake();
        $this->withoutMiddleware(ThrottleRequests::class);
        $this->admin = User::factory()->superAdmin()->create(['is_platform_admin' => true]);
    }

    private function signIn(User $user): void
    {
        $this->actingAs($user)->withSession(['auth_version' => $user->session_version]);
    }

    /** @param array<string, mixed> $more */
    private function write(array $more = []): TestResponse
    {
        $this->signIn($this->admin);

        return $this->post('/platform/write', $more + ['audience' => 'all', 'title' => 'News', 'body' => 'Hello there', 'by_email' => true, 'by_phone' => false, 'current_password' => 'password']);
    }

    public function test_each_owner_gets_their_own_email_and_the_admin_sees_what_did_not_arrive(): void
    {
        $this->app->instance(PushSender::class, new class extends PushSender
        {
            public function send(array $phone, string $payload): string
            {
                return 'sent';
            }
        });
        [$first, $second] = [User::factory()->owner()->create(), User::factory()->owner()->create()];
        User::factory()->create(['tenant_id' => $first->tenant_id]);
        DB::table('push_subscriptions')->insert(['user_id' => $first->id, 'endpoint_hash' => str_repeat('a', 64), 'endpoint' => 'https://fcm.googleapis.com/a', 'p256dh' => 'k', 'auth' => 'a', 'language' => 'en', 'calendar' => 'ethiopian', 'created_at' => now()]);

        $response = $this->write(['by_phone' => true])->assertSessionHasNoErrors();

        Mail::assertSent(AdminMessageMail::class, 2);
        foreach ([$first, $second] as $owner) {
            Mail::assertSent(AdminMessageMail::class, fn (AdminMessageMail $mail): bool => $mail->hasTo($owner->email) && $mail->person === $owner->name && count($mail->to) === 1);
        }
        // The second owner never turned phone messages on.
        $this->get($response->headers->get('Location'))->assertInertia(fn (Assert $page) => $page->component('Platform/Sent')->where('totals.sent', 3)->where('totals.waiting', 0)
            ->has('missed', 1)->where('missed.0.owner', $second->name)->where('missed.0.status', 'no_phone'));
    }

    public function test_emails_go_out_a_few_at_a_time_and_failures_can_be_sent_again(): void
    {
        config(['ethionext.mail_per_minute' => 1]);
        User::factory()->owner()->count(2)->create();
        config(['mail.default' => 'log']);

        $location = $this->write()->headers->get('Location');

        $this->assertSame(['failed', 'waiting'], DB::table('admin_message_deliveries')->orderBy('id')->pluck('status')->all());
        config(['mail.default' => 'array']);
        $this->post($location.'/again')->assertRedirect($location);
        $this->artisan('shop:tasks');
        $this->assertSame(['sent', 'sent'], DB::table('admin_message_deliveries')->orderBy('id')->pluck('status')->all());
    }

    public function test_one_shop_or_those_ending_soon_and_only_the_site_admin_may_write(): void
    {
        [$soon, $later] = [User::factory()->owner()->create(), User::factory()->owner()->create()];
        DB::table('tenants')->where('id', $soon->tenant_id)->update(['assignment_ends_at' => now()->addDays(3)]);

        $this->write(['audience' => 'ending'])->assertSessionHasNoErrors();
        $this->write(['audience' => 'one', 'tenant_id' => $later->tenant_id])->assertSessionHasNoErrors();
        $this->write(['by_email' => false])->assertSessionHasErrors('by_email');
        $this->write(['current_password' => 'wrong'])->assertSessionHasErrors('current_password');

        Mail::assertSent(AdminMessageMail::class, 2);
        $this->signIn($soon);
        $this->get('/platform/write')->assertForbidden();
        $this->post('/platform/write', [])->assertForbidden();
    }

    public function test_shops_with_a_problem_come_first(): void
    {
        $fine = User::factory()->owner()->create();
        $soon = User::factory()->owner()->create();
        $ended = User::factory()->owner()->create();
        DB::table('tenants')->where('id', $fine->tenant_id)->update(['name' => 'A fine']);
        DB::table('tenants')->where('id', $soon->tenant_id)->update(['name' => 'B ending', 'assignment_ends_at' => now()->addDays(3)]);
        DB::table('tenants')->where('id', $ended->tenant_id)->update(['name' => 'C ended', 'assignment_ends_at' => now()->subDay()]);
        $this->signIn($this->admin);

        $names = fn (string $query): array => array_column($this->get('/platform/shops'.$query)->viewData('page')['props']['shops']['data'], 'name');

        $this->assertSame(['C ended', 'B ending', 'A fine'], $names(''));
        $this->assertSame(['C ended', 'B ending'], $names('?readiness=needs_help'));
    }

    public function test_the_admin_changes_an_owners_email_after_checking_who_asks(): void
    {
        $owner = User::factory()->owner()->create(['email' => 'lost@example.test']);
        $path = '/platform/shops/'.$owner->tenant_id.'/owner-email';
        $data = ['owner_id' => $owner->id, 'email' => 'new@example.test', 'identity_checked' => true, 'current_password' => 'password'];
        $this->signIn($this->admin);

        $this->post($path, ['identity_checked' => false] + $data)->assertSessionHasErrors('identity_checked');
        $this->post($path, ['email' => $this->admin->email] + $data)->assertSessionHasErrors('email');
        $this->assertSame('lost@example.test', $owner->fresh()->email);
        $this->post($path, $data)->assertSessionHasNoErrors();

        $fresh = $owner->fresh();
        $this->assertSame(['new@example.test', null], [$fresh->email, $fresh->email_verified_at]);
        $this->assertGreaterThan($owner->session_version, $fresh->session_version);
        $this->assertDatabaseHas('administration_events', ['event' => 'owner.email_changed', 'actor_id' => $this->admin->id, 'subject_user_id' => $owner->id]);
        Mail::assertSent(EmailChangedMail::class, fn (EmailChangedMail $mail): bool => $mail->hasTo('lost@example.test'));
        $link = null;
        Mail::assertSent(AccountRecoveryMail::class, function (AccountRecoveryMail $mail) use (&$link): bool {
            parse_str((string) parse_url($mail->resetUrl, PHP_URL_FRAGMENT), $link);

            return $mail->hasTo('new@example.test');
        });

        // Using the link sets a password and confirms the new address.
        $this->post('/logout');
        $this->post('/reset-password', ['email' => $link['email'], 'token' => $link['token'], 'password' => 'Owner-Password-123', 'password_confirmation' => 'Owner-Password-123'])->assertRedirect('/login');
        $this->assertTrue($owner->fresh()->hasVerifiedEmail());

        $other = User::factory()->owner()->create();
        $this->signIn($this->admin);
        $this->post($path, ['owner_id' => $other->id] + $data)->assertNotFound();
    }
}
