<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;

class StockMovement extends Model
{
    use BelongsToTenant;

    public const SUPPLIER_RECEIPT = 'supplier_receipt';

    public const CASH_SALE = 'cash_sale';

    public const CUSTOMER_RETURN = 'customer_return';

    public const STOCK_CORRECTION = 'stock_correction';

    public const OPENING_STOCK = 'opening_stock';

    public const DELIVERY_FIX = 'delivery_fix';

    /** Every reason a movement can carry; each one needs an `inventory.*` translation. */
    public const REASONS = [self::SUPPLIER_RECEIPT, self::CASH_SALE, self::CUSTOMER_RETURN, self::STOCK_CORRECTION, self::OPENING_STOCK, self::DELIVERY_FIX];

    public $timestamps = false;

    protected $guarded = ['*'];

    protected static function booted(): void
    {
        static::updating(fn () => abort(409, 'inventory.immutable'));
        static::deleting(fn () => abort(409, 'inventory.immutable'));
    }

    protected function casts(): array
    {
        return ['posted_at' => 'immutable_datetime', 'quantity_delta_milli' => 'integer', 'purchase_delta_cost4' => 'integer', 'transport_delta_cost4' => 'integer', 'labor_delta_cost4' => 'integer'];
    }
}
