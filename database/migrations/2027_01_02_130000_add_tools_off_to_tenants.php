<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tenants', fn (Blueprint $table) => $table->text('tools_off')->nullable());

        // A shop that already uses one of these keeps it, so nobody's screens change by surprise.
        foreach (DB::table('tenants')->pluck('id') as $shop) {
            $used = [
                'cash' => DB::table('cash_sessions')->where('tenant_id', $shop)->whereNotNull('closed_at')->exists(),
                'counts' => DB::table('stock_counts')->where('tenant_id', $shop)->exists(),
                // Only a page that is read, so there is nothing to tell whether anybody did.
                'history' => false,
                'customers' => DB::table('customers')->where('tenant_id', $shop)->exists(),
                'suppliers' => DB::table('suppliers')->where('tenant_id', $shop)->exists(),
            ];
            DB::table('tenants')->where('id', $shop)->update(['tools_off' => json_encode(array_keys(array_filter($used, fn (bool $yes): bool => ! $yes)))]);
        }
    }

    public function down(): void
    {
        Schema::table('tenants', fn (Blueprint $table) => $table->dropColumn('tools_off'));
    }
};
