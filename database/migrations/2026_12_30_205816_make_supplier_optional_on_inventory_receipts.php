<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** New stock can be added without saying who it was bought from. Deliveries already on record keep their supplier. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('inventory_receipts', fn (Blueprint $table) => $table->unsignedBigInteger('supplier_id')->nullable()->change());
    }

    public function down(): void
    {
        throw new LogicException('Restore a verified backup to require a supplier again.');
    }
};
