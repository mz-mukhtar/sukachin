<?php

namespace App\Services;

use App\Mail\AdminMessageMail;
use App\Models\Tenant;
use App\Models\User;
use App\Support\Capabilities;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\ValidationException;
use Throwable;

use function Illuminate\Support\defer;

/** The site admin writing to shop owners. Every owner gets their own email, so nobody sees who else got it. */
class AdminMessages
{
    public const AUDIENCES = ['all', 'free', 'ending', 'one'];

    public function __construct(private Capabilities $access, private PhoneMessages $phones, private ShopBilling $billing) {}

    /** @return list<int> the shops an audience means today */
    public function shops(string $audience, ?int $one = null): array
    {
        $shops = Tenant::query()->orderBy('id');

        return match ($audience) {
            'one' => $shops->whereKey($one)->pluck('id')->all(),
            'ending' => $shops->where('assignment_ends_at', '>', now())->where('assignment_ends_at', '<=', now()->addDays(7))->pluck('id')->all(),
            'free' => $shops->where('assignment_ends_at', '>', now())->get()->filter(fn (Tenant $shop): bool => $this->billing->inFreeMonth($shop))->pluck('id')->values()->all(),
            default => $shops->pluck('id')->all(),
        };
    }

    /** @return Collection<int, User> */
    public function owners(array $shops): Collection
    {
        return User::query()->where('role', 'owner')->whereIn('tenant_id', $shops)->whereNotNull('email')
            // Owners who can sign in, and new ones still to set up their account.
            ->where(fn ($query) => $query->where('is_active', true)->orWhereIn('id', DB::table('staff_invitations')->where('status', 'pending')->select('user_id')))
            ->orderBy('tenant_id')->orderBy('id')->get(['id', 'name', 'email', 'tenant_id']);
    }

    /** @param array{audience: string, tenant_id: ?int, title: string, body: string, by_email: bool, by_phone: bool} $data */
    public function send(User $actor, array $data): int
    {
        abort_unless($this->access->allows($actor, 'platform.tenants.manage'), 403);
        if (! $data['by_email'] && ! $data['by_phone']) {
            throw ValidationException::withMessages(['by_email' => 'msg.choose_how']);
        }
        $owners = $this->owners($this->shops($data['audience'], $data['tenant_id']));
        if ($owners->isEmpty()) {
            throw ValidationException::withMessages(['audience' => 'msg.nobody']);
        }

        $id = DB::transaction(function () use ($actor, $data, $owners): int {
            $id = DB::table('admin_messages')->insertGetId(['actor_id' => $actor->id, 'audience' => $data['audience'], 'title' => $data['title'], 'body' => $data['body'],
                'by_email' => $data['by_email'], 'by_phone' => $data['by_phone'], 'created_at' => now()]);
            $listening = DB::table('push_subscriptions')->whereIn('user_id', $owners->pluck('id'))->pluck('user_id')->unique()->flip();
            foreach ($owners as $owner) {
                $row = ['message_id' => $id, 'tenant_id' => $owner->tenant_id, 'user_id' => $owner->id];
                if ($data['by_email']) {
                    DB::table('admin_message_deliveries')->insert($row + ['channel' => 'email', 'status' => 'waiting']);
                }
                if ($data['by_phone']) {
                    // An owner who never turned messages on is shown as not reached, not as waiting for ever.
                    $delivery = DB::table('admin_message_deliveries')->insertGetId($row + ['channel' => 'phone', 'status' => $listening->has($owner->id) ? 'waiting' : 'no_phone']);
                    if ($listening->has($owner->id)) {
                        $this->phones->queue([$owner->id], 'admin', ['title' => $data['title'], 'body' => $data['body']], '/shop', null, $delivery);
                    }
                }
            }

            return $id;
        });
        defer(function (): void {
            $this->sendWaiting();
            $this->phones->sendWaiting(20);
        });

        return $id;
    }

    /** Emails a few at a time: hosts refuse a flood. The timed job sends the rest. */
    public function sendWaiting(): void
    {
        $waiting = DB::table('admin_message_deliveries')->where('channel', 'email')->where('status', 'waiting')->orderBy('id')->limit(max(1, (int) config('ethionext.mail_per_minute')))->get();
        foreach ($waiting as $delivery) {
            if (! DB::table('admin_message_deliveries')->where('id', $delivery->id)->where('status', 'waiting')->update(['status' => 'sending', 'tried_at' => now()])) {
                continue;
            }
            $owner = User::query()->find($delivery->user_id);
            $message = DB::table('admin_messages')->find($delivery->message_id);
            $status = 'failed';
            try {
                // Only a transport that really sends counts: mail that goes to the log reaches nobody.
                if ($owner && in_array(config('mail.mailers.'.config('mail.default').'.transport'), ['smtp', 'sendmail', 'ses', 'postmark', 'resend', ...(app()->environment('testing') ? ['array'] : [])], true)) {
                    Mail::to($owner->email)->send(new AdminMessageMail($owner->name, $message->title, $message->body));
                    $status = 'sent';
                }
            } catch (Throwable $exception) {
                Log::warning('Message to owner failed.', ['exception_class' => $exception::class]);
            }
            DB::table('admin_message_deliveries')->where('id', $delivery->id)->update(['status' => $status]);
        }
    }

    /** Tries again everything of one message that did not arrive. */
    public function again(User $actor, int $id): void
    {
        abort_unless($this->access->allows($actor, 'platform.tenants.manage'), 403);
        DB::table('admin_message_deliveries')->where('message_id', $id)->where('channel', 'email')->where('status', 'failed')->update(['status' => 'waiting']);
        defer(fn () => $this->sendWaiting());
    }
}
