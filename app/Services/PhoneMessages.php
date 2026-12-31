<?php

namespace App\Services;

use App\Models\User;
use App\Support\Capabilities;
use App\Support\MessageWords;
use App\Support\TenantContext;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use Throwable;

use function Illuminate\Support\defer;

/**
 * Messages to people's phones. News is written to a list first and sent afterwards, so nothing here can slow a sale
 * down or make it fail: queueing swallows its own errors, and sending happens after the answer or on the timed job.
 */
class PhoneMessages
{
    /** The push services of the phone and browser makers. A phone cannot point us anywhere else. */
    private const SERVICES = ['fcm.googleapis.com', '.push.services.mozilla.com', '.notify.windows.com', '.push.apple.com'];

    private const TRIES = 3;

    public function __construct(private PushSender $sender) {}

    public static function language(?string $value): string
    {
        return in_array($value, ['en', 'am', 'om'], true) ? $value : 'en';
    }

    /** @param array{endpoint: string, p256dh: string, auth: string} $phone */
    public function subscribe(User $user, array $phone, string $language, string $calendar): void
    {
        $url = parse_url($phone['endpoint']);
        $host = strtolower((string) ($url['host'] ?? ''));
        $known = collect(self::SERVICES)->contains(fn (string $service): bool => str_starts_with($service, '.') ? str_ends_with($host, $service) : $host === $service);
        if (($url['scheme'] ?? null) !== 'https' || ! $known || isset($url['user']) || isset($url['pass']) || isset($url['port'])) {
            throw ValidationException::withMessages(['endpoint' => 'msg.not_possible']);
        }
        // One phone belongs to whoever turned messages on there last.
        DB::table('push_subscriptions')->updateOrInsert(['endpoint_hash' => hash('sha256', $phone['endpoint'])], ['user_id' => $user->id, 'endpoint' => $phone['endpoint'],
            'p256dh' => $phone['p256dh'], 'auth' => $phone['auth'], 'language' => self::language($language), 'calendar' => $calendar === 'gregorian' ? 'gregorian' : 'ethiopian', 'created_at' => now()]);
    }

    public function unsubscribe(User $user, string $endpoint): void
    {
        DB::table('push_subscriptions')->where('user_id', $user->id)->where('endpoint_hash', hash('sha256', $endpoint))->delete();
    }

    public function forget(int $user): void
    {
        DB::table('push_subscriptions')->where('user_id', $user)->delete();
    }

    /**
     * The people of a shop who may hear about something: the owner, and those whose rights include it.
     *
     * @return list<int>
     */
    public function people(int $tenant, ?string $capability = null): array
    {
        $access = app(Capabilities::class);
        $context = app(TenantContext::class);

        return User::query()->where('tenant_id', $tenant)->where('is_active', true)->whereIn('id', DB::table('push_subscriptions')->select('user_id'))->get()
            ->filter(fn (User $user): bool => $user->role === 'owner' || ($capability !== null && $context->runForUser($user, fn (): bool => $access->allows($user, $capability))))
            ->pluck('id')->map(fn (mixed $id): int => (int) $id)->values()->all();
    }

    /**
     * @param  list<int>  $users
     * @param  array<string, mixed>  $words
     * @param  ?string  $once  news that must reach each person only once
     */
    public function queue(array $users, string $kind, array $words, string $url, ?string $once = null, ?int $delivery = null): void
    {
        try {
            foreach ($users as $user) {
                DB::table('phone_messages')->insertOrIgnore(['user_id' => $user, 'kind' => $kind, 'words' => json_encode($words, JSON_THROW_ON_ERROR), 'url' => $url,
                    'once' => $once === null ? null : $once.':'.$user, 'delivery_id' => $delivery, 'status' => 'waiting', 'created_at' => now()]);
            }
        } catch (Throwable $exception) {
            Log::warning('Phone message not queued.', ['exception_class' => $exception::class]);
        }
    }

    /**
     * News from something a person just did. Whatever goes wrong here is logged and forgotten.
     *
     * @param  array<string, mixed>  $words
     */
    public function tell(int $tenant, ?string $capability, string $kind, array $words, string $url): void
    {
        try {
            $this->queue($this->people($tenant, $capability), $kind, $words, $url);
            $this->soon();
        } catch (Throwable $exception) {
            Log::warning('Phone message not queued.', ['exception_class' => $exception::class]);
        }
    }

    /** Sends soon, after the person has had their answer. */
    public function soon(): void
    {
        defer(fn () => $this->sendWaiting(20));
    }

    public function sendWaiting(int $limit = 100): void
    {
        // News older than a day is not worth waking a phone for.
        $this->close(DB::table('phone_messages')->where('status', 'waiting')->where('created_at', '<', now()->subDay())->pluck('id')->all(), 'failed');
        foreach (DB::table('phone_messages')->where('status', 'waiting')->orderBy('id')->limit($limit)->get() as $message) {
            // Claimed first, so the request that queued it and the timed job never both send it.
            if (! DB::table('phone_messages')->where('id', $message->id)->where('status', 'waiting')->update(['status' => 'sending', 'tried_at' => now()])) {
                continue;
            }
            $this->send($message);
        }
        // A send cut off by the server leaves its message claimed; it is tried again.
        DB::table('phone_messages')->where('status', 'sending')->where('tried_at', '<', now()->subMinutes(10))->update(['status' => 'waiting']);
    }

    private function send(object $message): void
    {
        $user = User::query()->find($message->user_id);
        $phones = $user?->is_active ? DB::table('push_subscriptions')->where('user_id', $user->id)->get() : collect();
        $results = [];
        foreach ($phones as $phone) {
            $text = MessageWords::text($message->kind, json_decode($message->words, true), $phone->language, $phone->calendar);
            $results[] = $result = $this->sender->send(['endpoint' => $phone->endpoint, 'p256dh' => $phone->p256dh, 'auth' => $phone->auth], json_encode($text + ['url' => $message->url], JSON_THROW_ON_ERROR));
            if ($result === 'gone') {
                DB::table('push_subscriptions')->where('id', $phone->id)->delete();
            }
        }
        if (in_array('sent', $results, true)) {
            $this->close([$message->id], 'sent');
        } elseif (! in_array('failed', $results, true) || $message->attempts + 1 >= self::TRIES) {
            $this->close([$message->id], 'failed');
        } else {
            DB::table('phone_messages')->where('id', $message->id)->update(['status' => 'waiting', 'attempts' => $message->attempts + 1]);
        }
    }

    /** @param list<int> $ids */
    private function close(array $ids, string $status): void
    {
        if ($ids === []) {
            return;
        }
        DB::table('phone_messages')->whereIn('id', $ids)->update(['status' => $status, 'tried_at' => now()]);
        // The site admin's own messages show what did not arrive.
        DB::table('admin_message_deliveries')->whereIn('id', DB::table('phone_messages')->whereIn('id', $ids)->whereNotNull('delivery_id')->select('delivery_id'))
            ->update(['status' => $status, 'tried_at' => now()]);
    }
}
