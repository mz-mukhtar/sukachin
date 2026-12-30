<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Who may check payments, fix late stock or finish a refund used to be three separate lists. Each named person now
 * carries the right on their own account, beside what was already refused to them. The lists stay as history.
 * Accounts are written directly, so nobody is signed out, and nobody's access changes.
 */
return new class extends Migration
{
    public function up(): void
    {
        foreach (DB::table('tenants')->orderBy('id')->pluck('id') as $tenant) {
            $latest = fn (string $table, string $column): array => json_decode((string) DB::table($table)->where('tenant_id', $tenant)->orderByDesc('id')->value($column), true) ?? [];
            $checkers = $latest('payment_checkers', 'staff');
            $fixers = $latest('stock_fixers', 'staff');
            $refunders = $latest('return_settings_events', 'selected')['staff'] ?? [];

            foreach (DB::table('users')->where('tenant_id', $tenant)->whereIn('role', ['manager', 'cashier', 'storekeeper', 'accountant'])->whereIn('id', [...$checkers, ...$fixers, ...$refunders])->get() as $user) {
                $stored = $user->permissions_json === null ? null : json_decode($user->permissions_json, true);
                $added = [];
                $removed = [];
                if ($stored !== null) {
                    // A record this version cannot read allows nothing, and is left exactly as it is.
                    $version = is_array($stored) ? ($stored['schema_version'] ?? null) : null;
                    $valid = ($version === 1 && is_array($stored['denied'] ?? null) && array_diff(array_keys($stored), ['schema_version', 'denied']) === [])
                        || ($version === 2 && is_array($stored['added'] ?? null) && is_array($stored['removed'] ?? null));
                    if (! $valid) {
                        continue;
                    }
                    $added = $stored['added'] ?? [];
                    $removed = $stored['removed'] ?? $stored['denied'];
                }
                $named = [];
                if (in_array($user->id, $checkers, true)) {
                    $named[] = 'payments.check';
                }
                if (in_array($user->id, $fixers, true)) {
                    $named[] = 'inventory.shortage';
                }
                if (in_array($user->id, $refunders, true) && ! in_array('sales.refund', $removed, true)) {
                    if ($user->role === 'manager') {
                        $named[] = 'returns.finish';
                    } elseif ($user->role === 'storekeeper') {
                        $named[] = 'sales.delegated_refund';
                    }
                }
                $named = array_values(array_diff($named, $removed, $added));
                if ($named !== []) {
                    DB::table('users')->where('id', $user->id)->update(['permissions_json' => json_encode(['schema_version' => 2, 'added' => [...$added, ...$named], 'removed' => array_values($removed)])]);
                }
            }
        }
    }

    public function down(): void
    {
        throw new LogicException('Restore a verified backup to return to the separate staff lists.');
    }
};
