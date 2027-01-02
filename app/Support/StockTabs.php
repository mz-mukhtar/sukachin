<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Support\Facades\Gate;

/** The tabs that stay over the Stock screens. A tab the person may not open, or the shop switched off, is null. */
class StockTabs
{
    /** @return array<string, ?string> */
    public static function for(User $user): array
    {
        $gate = Gate::forUser($user);
        $receives = $gate->allows('inventory.receive') && $gate->allows('costs.view');

        return ['stock' => route('shop.inventory.index'), 'receipts' => $gate->allows('costs.view') ? route('shop.receipts.index') : null,
            'receive' => $receives ? route('shop.receipts.create') : null,
            'movements' => OptionalTools::on($user->tenant, 'history') ? route('shop.movements.index') : null,
            'counts' => OptionalTools::on($user->tenant, 'counts') && $gate->allows('inventory.adjust.propose') ? route('shop.counts.index') : null];
    }
}
