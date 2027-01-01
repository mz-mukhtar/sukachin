<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Where buyers look for the shop: a town from App\Support\Cities, and the neighbourhood in it.
        Schema::table('tenants', function (Blueprint $table): void {
            $table->string('city', 40)->nullable();
            $table->string('area', 80)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('tenants', fn (Blueprint $table) => $table->dropColumn(['city', 'area']));
    }
};
