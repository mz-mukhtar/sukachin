<?php

namespace App\Services;

use App\Mail\NewShopRequestMail;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\User;
use App\Support\Capabilities;
use App\Support\PhoneNumber;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\ValidationException;
use Throwable;

use function Illuminate\Support\defer;

/** An owner asks for a shop; the site admin calls them, then opens it with its first month free. */
class ShopRequests
{
    /** A number may ask this many times a day, so a mistake can be put right but nobody can fill the list. */
    public const PER_PHONE_A_DAY = 3;

    public function __construct(private ShopAdministration $admin, private ShopBilling $billing, private Capabilities $access) {}

    /** @param array{name: string, phone: string, shop_name: string, place: string, plan: string, email: ?string} $data */
    public function submit(array $data, string $ip): void
    {
        $phone = PhoneNumber::normalize($data['phone']) ?? throw ValidationException::withMessages(['phone' => 'adminui.phone_invalid']);
        if (DB::table('shop_requests')->where('phone', $phone)->where('created_at', '>', now()->subDay())->count() >= self::PER_PHONE_A_DAY) {
            throw ValidationException::withMessages(['phone' => 'apply.asked_already']);
        }
        DB::table('shop_requests')->insert(['name' => $data['name'], 'phone' => $phone, 'shop_name' => $data['shop_name'], 'place' => $data['place'], 'plan' => $data['plan'],
            'email' => $data['email'], 'status' => 'new', 'ip_hash' => hash_hmac('sha256', $ip, (string) config('app.key')), 'created_at' => now()]);
        // Sent after the answer, so the form is quick and a mail problem never reaches the person asking.
        defer(fn () => $this->tellAdmins($data['shop_name'], $data['name'], $phone, $data['place']));
    }

    private function tellAdmins(string $shop, string $name, string $phone, string $place): void
    {
        foreach (User::query()->where('role', 'super_admin')->where('is_platform_admin', true)->where('is_active', true)->pluck('email') as $email) {
            try {
                Mail::to($email)->send(new NewShopRequestMail($shop, $name, $phone, $place, route('platform.requests.index')));
            } catch (Throwable $exception) {
                Log::warning('New shop request email failed.', ['exception_class' => $exception::class]);
            }
        }
    }

    /** @param array{operation_key: string, plan: string, owner_email: string} $data */
    public function open(User $actor, int $id, array $data): Tenant
    {
        abort_unless($this->access->allows($actor, 'platform.tenants.manage'), 403);

        return DB::transaction(function () use ($actor, $id, $data): Tenant {
            $request = DB::table('shop_requests')->lockForUpdate()->find($id) ?? abort(404);
            // The same button pressed twice opens one shop.
            if ($request->status === 'opened') {
                return Tenant::query()->findOrFail($request->tenant_id);
            }
            $plan = SubscriptionPlan::offered()->firstWhere('slug', $data['plan']) ?? abort(409, 'adminui.plan_required');
            $tenant = $this->start($actor, $plan, ['operation_key' => $data['operation_key'], 'name' => $request->shop_name, 'address' => $request->place,
                'owner_name' => $request->name, 'owner_email' => $data['owner_email'], 'phone' => $request->phone]);
            DB::table('shop_requests')->where('id', $id)->update(['status' => 'opened', 'tenant_id' => $tenant->id, 'decided_by' => $actor->id, 'decided_at' => now()]);

            return $tenant;
        }, 3);
    }

    public function decline(User $actor, int $id): void
    {
        abort_unless($this->access->allows($actor, 'platform.tenants.manage'), 403);
        abort_unless(DB::table('shop_requests')->where('id', $id)->where('status', 'new')->update(['status' => 'declined', 'decided_by' => $actor->id, 'decided_at' => now()]), 409, 'adminui.conflict');
    }

    /**
     * A new shop with its first month free. It goes live by itself when the owner makes a password.
     *
     * @param  array{operation_key: string, name: string, address: ?string, owner_name: string, owner_email: string, phone: string}  $data
     */
    public function start(User $actor, SubscriptionPlan $plan, array $data): Tenant
    {
        $phone = PhoneNumber::normalize($data['phone']) ?? throw ValidationException::withMessages(['phone' => 'adminui.phone_invalid']);

        return DB::transaction(function () use ($actor, $plan, $data, $phone): Tenant {
            $tenant = $this->admin->provision($actor, ['operation_key' => $data['operation_key'], 'name' => $data['name'], 'address' => $data['address'], 'phone' => $phone,
                'owner_name' => $data['owner_name'], 'owner_email' => $data['owner_email'], 'plan_id' => $plan->id, 'ends_at' => null]);
            $tenant = Tenant::query()->whereKey($tenant->id)->lockForUpdate()->firstOrFail();
            // A repeated request has its shop and its free month already.
            if (DB::table('shop_payments')->where('tenant_id', $tenant->id)->exists()) {
                return $tenant;
            }
            $this->billing->freeMonth($actor, $tenant, $plan, $phone);
            $tenant->forceFill(['opens_on_setup' => true, 'is_public_in_directory' => true])->save();
            $owner = User::query()->where('tenant_id', $tenant->id)->where('role', 'owner')->firstOrFail();
            $taken = User::query()->where('login_phone', $phone)->orWhere('phone', $phone)->exists();
            $owner->forceFill(['phone' => $phone, 'login_phone' => $taken ? null : $phone])->save();

            return $tenant;
        }, 3);
    }
}
