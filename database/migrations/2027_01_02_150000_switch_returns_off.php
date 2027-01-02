<?php

use App\Support\OptionalTools;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // Returns became an extra tool, so it starts off like the others. Whatever else a shop chose stays.
        foreach (DB::table('tenants')->get(['id', 'tools_off']) as $shop) {
            $off = [...json_decode($shop->tools_off ?? '[]', true), 'returns'];
            DB::table('tenants')->where('id', $shop->id)->update(['tools_off' => json_encode(array_values(array_intersect(OptionalTools::KEYS, $off)))]);
        }
    }

    public function down(): void
    {
        foreach (DB::table('tenants')->whereNotNull('tools_off')->get(['id', 'tools_off']) as $shop) {
            DB::table('tenants')->where('id', $shop->id)->update(['tools_off' => json_encode(array_values(array_diff(json_decode($shop->tools_off, true), ['returns'])))]);
        }
    }
};
