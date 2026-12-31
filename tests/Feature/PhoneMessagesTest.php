<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\PhoneMessages;
use App\Services\PushSender;
use GuzzleHttp\Client;
use GuzzleHttp\Handler\MockHandler;
use GuzzleHttp\HandlerStack;
use GuzzleHttp\Psr7\Response;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Minishlink\WebPush\VAPID;
use Tests\Concerns\BuildsPayments;
use Tests\TestCase;

class PhoneMessagesTest extends TestCase
{
    use BuildsPayments, LazilyRefreshDatabase;

    private MockHandler $pushService;

    protected function setUp(): void
    {
        parent::setUp();
        $keys = VAPID::createVapidKeys();
        config(['ethionext.push' => ['public_key' => $keys['publicKey'], 'private_key' => $keys['privateKey'], 'subject' => 'mailto:shop@example.test']]);
        $this->pushService = new MockHandler;
        $this->app->instance(PushSender::class, new PushSender(new Client(['handler' => HandlerStack::create($this->pushService)])));
    }

    /** What a phone hands over when messages are turned on: a real key pair, so the encryption really runs. */
    private function phone(string $name = 'one'): array
    {
        return ['endpoint' => 'https://fcm.googleapis.com/fcm/send/'.$name, 'p256dh' => VAPID::createVapidKeys()['publicKey'], 'auth' => rtrim(strtr(base64_encode(random_bytes(16)), '+/', '-_'), '=')];
    }

    private function subscribe(User $user, string $name = 'one'): void
    {
        app(PhoneMessages::class)->subscribe($user, $this->phone($name), 'en', 'ethiopian');
    }

    public function test_a_message_is_encrypted_for_the_phone_and_handed_to_its_push_service(): void
    {
        $owner = User::factory()->owner()->create();
        $this->subscribe($owner);
        $this->pushService->append(new Response(201));

        app(PhoneMessages::class)->queue([$owner->id], 'low', ['name' => 'Pasta', 'left' => '4'], '/shop/alerts');
        app(PhoneMessages::class)->sendWaiting();

        $request = $this->pushService->getLastRequest();
        $this->assertSame('fcm.googleapis.com', $request->getUri()->getHost());
        $this->assertStringStartsWith('vapid ', $request->getHeaderLine('Authorization'));
        $this->assertSame('aes128gcm', $request->getHeaderLine('Content-Encoding'));
        $this->assertStringNotContainsString('Pasta', (string) $request->getBody());
        $this->assertDatabaseHas('phone_messages', ['user_id' => $owner->id, 'status' => 'sent']);
    }

    public function test_a_phone_that_no_longer_wants_messages_is_forgotten_and_failures_are_tried_again(): void
    {
        $owner = User::factory()->owner()->create();
        $this->subscribe($owner);
        $this->pushService->append(new Response(500), new Response(500), new Response(500));
        app(PhoneMessages::class)->queue([$owner->id], 'low', ['name' => 'Pasta', 'left' => '4'], '/shop/alerts');
        foreach (range(1, 3) as $try) {
            app(PhoneMessages::class)->sendWaiting();
        }
        $this->assertDatabaseHas('phone_messages', ['status' => 'failed']);

        $this->pushService->append(new Response(410));
        app(PhoneMessages::class)->queue([$owner->id], 'low', ['name' => 'Rice', 'left' => '1'], '/shop/alerts');
        app(PhoneMessages::class)->sendWaiting();

        $this->assertDatabaseCount('push_subscriptions', 0);
    }

    public function test_messages_are_turned_on_for_ones_own_phone_at_a_real_push_service(): void
    {
        $owner = User::factory()->owner()->create();
        $this->loginAs($owner);

        $this->postJson('/shop/alerts/phone', $this->phone())->assertNoContent();
        $this->assertDatabaseHas('push_subscriptions', ['user_id' => $owner->id, 'calendar' => 'ethiopian', 'language' => 'en']);
        foreach (['http://fcm.googleapis.com/x', 'https://127.0.0.1/x', 'https://fcm.googleapis.com.evil.test/x', 'https://evil.test/fcm.googleapis.com'] as $address) {
            $this->postJson('/shop/alerts/phone', ['endpoint' => $address] + $this->phone())->assertUnprocessable();
        }
        $this->assertDatabaseCount('push_subscriptions', 1);
        $this->deleteJson('/shop/alerts/phone', ['endpoint' => 'https://fcm.googleapis.com/fcm/send/one'])->assertNoContent();
        $this->assertDatabaseCount('push_subscriptions', 0);
    }

    public function test_a_broken_message_list_never_stops_a_sale(): void
    {
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $cashier = $this->staff($owner);
        $this->subscribe($owner);
        $session = $this->open($owner, $cashier);
        DB::listen(function ($query): void {
            if (str_contains($query->sql, 'phone_messages')) {
                throw new \RuntimeException('The message list is broken.');
            }
        });

        $sale = $this->pay($session, $item, 'telebirr');
        $this->loginAs($owner);
        $this->act('payments/'.$sale.'/check', ['answer' => 'problem'])->assertOk();

        $this->assertDatabaseHas('sale_payments', ['sale_id' => $sale, 'status' => 'problem']);
    }

    public function test_the_owner_hears_about_a_payment_problem_and_a_kept_item_and_staff_only_what_is_theirs(): void
    {
        $owner = User::factory()->owner()->create();
        $owner->tenant->forceFill(['is_public_in_directory' => true])->save();
        $item = $this->stock($owner);
        DB::table('products')->update(['is_published_publicly' => true]);
        $cashier = $this->staff($owner);
        $keeper = $this->staff($owner, 'storekeeper');
        foreach ([$owner, $cashier, $keeper] as $person) {
            $this->subscribe($person, 'phone'.$person->id);
        }
        $this->pushService->append(...array_fill(0, 10, new Response(201)));
        $sale = $this->pay($this->open($owner, $cashier), $item, 'telebirr');
        $this->loginAs($owner);
        $this->act('payments/'.$sale.'/check', ['answer' => 'problem'])->assertOk();
        $this->post('/logout');
        $this->post('/shops/'.$owner->tenant_id.'/products/'.$item->id.'/keep', ['name' => 'Hanna', 'phone' => '0911000001', 'quantity' => '1'])->assertSessionHasNoErrors();

        $heard = fn (User $user): array => DB::table('phone_messages')->where('user_id', $user->id)->orderBy('id')->pluck('kind')->all();
        $this->assertSame(['problem', 'kept'], $heard($owner));
        $this->assertSame(['kept'], $heard($cashier));
        $this->assertSame([], $heard($keeper));
    }
}
