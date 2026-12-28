<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use App\Services\OwnerReports;
use App\Support\TenantContext;
use Carbon\CarbonImmutable;
use Database\Factories\SaleFactory;
use DateTimeInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasManyThrough;
use Illuminate\Support\Facades\DB;

class Sale extends Model
{
    /** @use HasFactory<SaleFactory> */
    use BelongsToTenant, HasFactory;

    /** The number on the receipt: the day it was sold in Addis Ababa, then the shop's running count. */
    public static function shortNumber(?int $number, string|DateTimeInterface $soldAt): ?string
    {
        if ($number === null) {
            return null;
        }
        $day = $soldAt instanceof DateTimeInterface ? CarbonImmutable::instance($soldAt) : CarbonImmutable::parse($soldAt, 'UTC');

        return $day->setTimezone(OwnerReports::ZONE)->format('d').'-'.str_pad((string) $number, 4, '0', STR_PAD_LEFT);
    }

    /** The date and time a person in the shop would read, in Addis Ababa. */
    public static function localTime(string|DateTimeInterface $soldAt): string
    {
        $time = $soldAt instanceof DateTimeInterface ? CarbonImmutable::instance($soldAt) : CarbonImmutable::parse($soldAt, 'UTC');

        return $time->setTimezone(OwnerReports::ZONE)->format('d/m/Y H:i');
    }

    /**
     * Finds a sale by what is printed on its receipt: the short number such as 27-0014, or the long reference.
     * The count after the dash is unique in a shop; the day before it must be the day of that sale.
     */
    public function scopeMatchingReceipt(Builder $query, string $text): void
    {
        $text = trim($text);
        // The temporary number of a receipt printed with no internet.
        if (preg_match('/\AP-[A-Z0-9]{4,}\z/i', $text)) {
            $query->whereIn('id', DB::table('offline_sales')->where('tenant_id', app(TenantContext::class)->requireId())->where('reference', strtoupper($text))->select('sale_id'));

            return;
        }
        if (! preg_match('/\A(\d{1,2})-(\d{1,12})\z/', $text, $parts)) {
            $query->where('reference_no', $text);

            return;
        }
        $candidate = (clone $query)->where('receipt_no', (int) $parts[2])->first(['receipt_no', 'sold_at']);
        $printed = $candidate ? self::shortNumber((int) $candidate->receipt_no, $candidate->getRawOriginal('sold_at')) : null;
        $query->where('receipt_no', $printed !== null && (int) $printed === (int) $parts[1] ? (int) $parts[2] : 0);
    }

    protected static function booted(): void
    {
        $protect = static function (self $record): void {
            abort_if($record->getRawOriginal('policy_version') !== null, 409, 'retail.immutable');
        };
        static::updating($protect);
        static::deleting($protect);
    }

    protected $fillable = [
        'tenant_id',
        'customer_id',
        'user_id',
        'reference_no',
        'sold_at',
        'customer_type',
        'subtotal',
        'tax_amount',
        'discount_amount',
        'total',
        'tax_mode',
        'tax_rate',
        'tax_inclusive',
        'payment_method',
        'total_cogs',
        'gross_profit',
        'notes',
    ];

    /**
     * @return array<string, mixed>
     */
    protected function casts(): array
    {
        return [
            'sold_at' => 'datetime',
            'subtotal' => 'decimal:2',
            'tax_amount' => 'decimal:2',
            'discount_amount' => 'decimal:2',
            'total' => 'decimal:2',
            'tax_rate' => 'decimal:4',
            'tax_inclusive' => 'boolean',
            'total_cogs' => 'decimal:2',
            'gross_profit' => 'decimal:2',
        ];
    }

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class);
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function cashier(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function lines(): HasMany
    {
        return $this->hasMany(SaleLine::class);
    }

    public function batchAllocations(): HasManyThrough
    {
        return $this->hasManyThrough(
            SaleBatchAllocation::class,
            SaleLine::class,
            'sale_id',
            'sale_line_id'
        );
    }
}
