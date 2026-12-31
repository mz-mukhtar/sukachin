<?php

namespace App\Services;

use App\Models\Tenant;
use App\Models\User;
use App\Support\Capabilities;
use App\Support\Exact;
use App\Support\OpeningHours;
use App\Support\PhoneNumber;
use App\Support\TenantContext;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use InvalidArgumentException;
use OverflowException;

/**
 * "Keep it for me": a buyer without an account asks a shop to hold an item for two hours. Whether a keep has run out
 * is worked out from the time whenever it is read, so nothing has to run for the item to go back on the shelf.
 */
class Keeps
{
    public const HOURS = 2;

    /** Open keeps for one phone number, and for one device. */
    public const MAX_OPEN = 2;

    /** Pieces, or kilograms, in one keep. */
    public const MAX_PIECES = 3;

    public const MAX_A_DAY = 5;

    public function __construct(private Capabilities $access, private ActivityLog $activity) {}

    public static function code(int $number): string
    {
        return 'K-'.$number;
    }

    /**
     * What is being held right now, by product.
     *
     * @param  list<int>  $products
     * @return array<int, list<array{id: int, name: string, milli: int}>>
     */
    public function held(int $tenant, array $products, ?int $except = null, bool $lock = false): array
    {
        return DB::table('keeps')->where('tenant_id', $tenant)->whereIn('product_id', $products)->where('status', 'kept')->where('expires_at', '>', now())
            ->when($except !== null, fn ($query) => $query->where('id', '!=', $except))->when($lock, fn ($query) => $query->lockForUpdate())->orderBy('id')
            ->get(['id', 'product_id', 'name', 'quantity_milli'])->groupBy('product_id')
            ->map(fn ($rows) => $rows->map(fn (object $row): array => ['id' => (int) $row->id, 'name' => (string) $row->name, 'milli' => (int) $row->quantity_milli])->all())->all();
    }

    /** Stock that could be sold today, in thousandths of the product's unit. */
    private function saleable(int $tenant, int $product): int
    {
        return (int) DB::table('inventory_batch_items as item')
            ->join('inventory_batches as batch', fn ($join) => $join->on('batch.id', '=', 'item.batch_id')->on('batch.tenant_id', '=', 'item.tenant_id'))
            ->where('item.tenant_id', $tenant)->where('item.product_id', $product)->where('item.stock_status', 'saleable')
            ->where('batch.posting_status', 'posted')->whereNotNull('batch.available_at')->sum('item.qty_remaining_milli');
    }

    /** What a buyer can still ask to keep. */
    public function free(int $tenant, int $product, bool $lock = false): int
    {
        return max(0, $this->saleable($tenant, $product) - array_sum(array_column($this->held($tenant, [$product], null, $lock)[$product] ?? [], 'milli')));
    }

    /**
     * @param  array{id: int, unit: string, price: string}  $product  one product as buyers see it
     * @param  array{name: string, phone: string, quantity: string}  $data
     * @return string the secret that opens the buyer's own page
     */
    public function create(int $shop, array $product, array $data, string $device): string
    {
        $phone = PhoneNumber::normalize($data['phone']) ?? throw ValidationException::withMessages(['phone' => 'adminui.phone_invalid']);
        try {
            $quantity = Exact::quantity($data['quantity'], $product['unit']);
        } catch (InvalidArgumentException|OverflowException) {
            throw ValidationException::withMessages(['quantity' => 'keep.too_many']);
        }
        if ($quantity <= 0 || $quantity > self::MAX_PIECES * 1000) {
            throw ValidationException::withMessages(['quantity' => 'keep.too_many']);
        }
        $price = Exact::parse($product['price'], 2, Exact::MONEY_MAX);
        $device = hash_hmac('sha256', $device, (string) config('app.key'));
        $token = Str::random(40);
        $number = 0;

        DB::transaction(function () use ($shop, $product, $data, $device, $phone, $quantity, $price, $token, &$number): void {
            // The same lock every sale takes, so two buyers, or a buyer and a seller, cannot both take the last one.
            $tenant = Tenant::query()->whereKey($shop)->lockForUpdate()->firstOrFail();
            $hours = OpeningHours::state($tenant->open_times);
            if ($hours && ! $hours['open']) {
                throw ValidationException::withMessages(['quantity' => 'keep.closed']);
            }
            if ($quantity > $this->free($shop, $product['id'], true)) {
                throw ValidationException::withMessages(['quantity' => 'keep.taken']);
            }
            foreach (['phone' => $phone, 'device_hash' => $device] as $column => $value) {
                if (DB::table('keeps')->where($column, $value)->where('status', 'kept')->where('expires_at', '>', now())->count() >= self::MAX_OPEN) {
                    throw ValidationException::withMessages(['phone' => 'keep.too_open']);
                }
                if (DB::table('keeps')->where($column, $value)->where('created_at', '>', now()->subDay())->count() >= self::MAX_A_DAY) {
                    throw ValidationException::withMessages(['phone' => 'keep.too_often']);
                }
            }
            $number = 1 + (int) DB::table('keeps')->where('tenant_id', $shop)->max('number');
            DB::table('keeps')->insert(['tenant_id' => $shop, 'product_id' => $product['id'], 'number' => $number,
                'token_hash' => hash('sha256', $token), 'name' => $data['name'], 'phone' => $phone, 'device_hash' => $device, 'quantity_milli' => $quantity, 'unit' => $product['unit'],
                'price_minor' => $price, 'status' => 'kept', 'expires_at' => now()->addHours(self::HOURS), 'created_at' => now()]);
        }, 3);
        // Sellers who turned messages on hear about it at once.
        app(PhoneMessages::class)->tell($shop, 'sales.create', 'kept', ['code' => self::code($number), 'name' => $data['name'],
            'what' => Exact::quantityText($quantity, $product['unit']).' '.($product['name'] ?? '')], '/shop/kept');

        return $token;
    }

    /**
     * The buyer's page for one keep.
     *
     * @return ?array<string, mixed>
     */
    public function forBuyer(string $token): ?array
    {
        $row = DB::table('keeps')->join('products', 'products.id', '=', 'keeps.product_id')->join('tenants', 'tenants.id', '=', 'keeps.tenant_id')
            ->where('keeps.token_hash', hash('sha256', $token))
            ->first(['keeps.*', 'products.name as product', 'tenants.name as shop', 'tenants.address', 'tenants.phone as shop_phone', 'tenants.email as shop_email']);
        if (! $row) {
            return null;
        }
        $confirmed = DB::table('public_shop_contacts')->where('tenant_id', $row->tenant_id)->value('fingerprint');

        return $this->shown($row) + ['shop' => ['id' => (int) $row->tenant_id, 'name' => $row->shop, 'address' => $row->address,
            'phone' => $confirmed !== null && hash_equals($confirmed, (new Tenant)->forceFill(['phone' => $row->shop_phone, 'email' => $row->shop_email])->contactHash()) ? $row->shop_phone : null]];
    }

    /** @return array<string, mixed> */
    private function shown(object $row): array
    {
        $expires = CarbonImmutable::parse($row->expires_at, 'UTC');

        return ['code' => self::code((int) $row->number), 'product' => $row->product, 'quantity' => Exact::quantityText((int) $row->quantity_milli, $row->unit), 'unit' => $row->unit,
            'total_minor' => Exact::rounded((int) $row->price_minor, (int) $row->quantity_milli, 1000, Exact::MONEY_MAX), 'expires' => $expires->toIso8601String(),
            'status' => $row->status === 'kept' && ! $expires->isFuture() ? 'expired' : $row->status];
    }

    public function cancel(string $token): void
    {
        DB::table('keeps')->where('token_hash', hash('sha256', $token))->where('status', 'kept')->update(['status' => 'cancelled', 'ended_at' => now()]);
    }

    /**
     * The kept list for sellers: everything still held, and what ran out in the last day so it can still be sold or removed.
     *
     * @return list<array<string, mixed>>
     */
    public function list(int $tenant): array
    {
        return DB::table('keeps')->join('products', 'products.id', '=', 'keeps.product_id')->where('keeps.tenant_id', $tenant)->where('keeps.status', 'kept')
            ->where('keeps.expires_at', '>', now()->subDay())->orderBy('keeps.expires_at')->get(['keeps.*', 'products.name as product'])
            ->map(fn (object $row): array => ['id' => (int) $row->id, 'name' => $row->name, 'phone' => $row->phone] + $this->shown($row))->all();
    }

    public function count(int $tenant): int
    {
        return DB::table('keeps')->where('tenant_id', $tenant)->where('status', 'kept')->where('expires_at', '>', now())->count();
    }

    /** A keep a seller is about to hand over. One that ran out can still be sold to the buyer who comes late. */
    public function toSell(int $tenant, int $keep): ?object
    {
        return DB::table('keeps')->where('tenant_id', $tenant)->where('id', $keep)->where('status', 'kept')->first();
    }

    /** The shop says no, or puts the item back on the shelf. Call with the person's shop selected. */
    public function putBack(User $actor, int $keep): void
    {
        abort_unless($this->access->allows($actor, 'sales.create'), 403);
        DB::transaction(function () use ($actor, $keep): void {
            $tenant = app(TenantContext::class)->requireId();
            Tenant::query()->whereKey($tenant)->lockForUpdate()->firstOrFail();
            $row = DB::table('keeps')->where('tenant_id', $tenant)->where('id', $keep)->lockForUpdate()->first() ?? abort(404);
            if ($row->status !== 'kept') {
                return;
            }
            DB::table('keeps')->where('id', $keep)->update(['status' => 'refused', 'ended_at' => now(), 'ended_by' => $actor->id]);
            $this->activity->record($actor, $tenant, 'keep.refused', ['name' => self::code((int) $row->number)], 'keep', $keep);
        }, 3);
    }

    /** Call inside the sale's posting. */
    public function sold(User $actor, object $keep, int $sale): void
    {
        DB::table('keeps')->where('id', $keep->id)->update(['status' => 'sold', 'sale_id' => $sale, 'ended_at' => now(), 'ended_by' => $actor->id]);
    }
}
