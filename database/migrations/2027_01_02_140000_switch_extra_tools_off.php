<?php

use App\Support\OptionalTools;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // Extra tools are off until the owner asks for them, also for shops made before the switches. Nothing is deleted.
        DB::table('tenants')->update(['tools_off' => json_encode(OptionalTools::KEYS)]);
    }

    public function down(): void
    {
        // What each shop had switched on is not kept, so there is nothing to put back.
    }
};
