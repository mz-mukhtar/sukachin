<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** The short number printed on receipts. Sales made before this keep only their long reference. */
    public function up(): void
    {
        Schema::table('sales', function (Blueprint $table): void {
            $table->unsignedBigInteger('receipt_no')->nullable();
            $table->unique(['tenant_id', 'receipt_no']);
        });
    }

    public function down(): void
    {
        Schema::table('sales', function (Blueprint $table): void {
            $table->dropUnique(['tenant_id', 'receipt_no']);
            $table->dropColumn('receipt_no');
        });
    }
};
