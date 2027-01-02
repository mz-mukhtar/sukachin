<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Which ready name the shop picked; empty for a name the shop wrote itself.
        Schema::table('categories', fn (Blueprint $table) => $table->string('standard_key', 40)->nullable());
    }

    public function down(): void
    {
        Schema::table('categories', fn (Blueprint $table) => $table->dropColumn('standard_key'));
    }
};
