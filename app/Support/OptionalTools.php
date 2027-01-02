<?php

namespace App\Support;

use App\Models\Tenant;

/**
 * Parts of the shop an owner switches on only if they want them. Switching one off hides it and deletes nothing.
 * The column lists what is off, so a shop that never chose has everything.
 */
final class OptionalTools
{
    /**
     * cash: counting the cash box; counts: stock counts; history: stock movements.
     * returns: buyers bringing goods back. The owner can still undo a wrong sale when it is off.
     */
    public const KEYS = ['cash', 'counts', 'history', 'customers', 'suppliers', 'returns'];

    public static function on(?Tenant $tenant, string $key): bool
    {
        return ! in_array($key, $tenant?->tools_off ?? [], true);
    }

    /** @return array<string, bool> */
    public static function all(?Tenant $tenant): array
    {
        return array_combine(self::KEYS, array_map(fn (string $key): bool => self::on($tenant, $key), self::KEYS));
    }
}
