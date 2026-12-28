<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Returns of units that were sold without stock on record. They have no stock lot to go back to, so they are
 * kept apart from `return_allocations`, which is left as it is.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('return_unrecorded', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->restrictOnDelete();
            $table->foreignId('return_id')->constrained('customer_returns')->restrictOnDelete();
            $table->foreignId('sale_line_id')->constrained()->restrictOnDelete();
            $table->foreignId('shortage_id')->constrained('stock_shortages')->restrictOnDelete();
            $table->string('disposition', 20);
            foreach (['quantity_milli', 'cost4', 'posted_cogs_minor', 'gross_minor', 'tax_minor'] as $field) {
                $table->unsignedBigInteger($field);
            }
            $table->index(['tenant_id', 'sale_line_id']);
        });
    }

    public function down(): void
    {
        throw new LogicException('Restore a verified backup to recover return history.');
    }
};
