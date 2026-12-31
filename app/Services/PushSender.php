<?php

namespace App\Services;

use GuzzleHttp\Client;
use Illuminate\Support\Facades\Log;
use Minishlink\WebPush\Subscription;
use Minishlink\WebPush\WebPush;
use Psr\Http\Client\ClientInterface;
use Throwable;

/** Hands one message to the phone maker's push service. The content is encrypted for that phone alone. */
class PushSender
{
    /** @param ?ClientInterface $client replaced in tests, so nothing leaves the machine */
    public function __construct(private ?ClientInterface $client = null) {}

    /**
     * @param  array{endpoint: string, p256dh: string, auth: string}  $phone
     * @return string "sent" (taken by the push service), "gone" (the phone no longer wants messages) or "failed"
     */
    public function send(array $phone, string $payload): string
    {
        $keys = config('ethionext.push');
        if (! $keys['public_key'] || ! $keys['private_key']) {
            return 'failed';
        }
        try {
            $push = new WebPush(['VAPID' => ['subject' => $keys['subject'], 'publicKey' => $keys['public_key'], 'privateKey' => $keys['private_key']]], [], $this->client ?? new Client(['timeout' => 5, 'allow_redirects' => false]),
                // Its notes about faster maths extensions go to the log; without a logger they would be raised as errors.
                logger: Log::getLogger());
            $report = $push->sendOneNotification(Subscription::create(['endpoint' => $phone['endpoint'], 'publicKey' => $phone['p256dh'], 'authToken' => $phone['auth'], 'contentEncoding' => 'aes128gcm']), $payload, ['TTL' => 86400]);

            return $report->isSuccess() ? 'sent' : ($report->isSubscriptionExpired() ? 'gone' : 'failed');
        } catch (Throwable $exception) {
            Log::warning('Phone message not sent.', ['exception_class' => $exception::class]);

            return 'failed';
        }
    }
}
