<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Where the shop stands, as the owner gave it: "latitude,longitude" or a Google Maps link.
        Schema::table('tenants', fn (Blueprint $table) => $table->string('map_location', 500)->nullable());
    }

    public function down(): void
    {
        Schema::table('tenants', fn (Blueprint $table) => $table->dropColumn('map_location'));
    }
};
