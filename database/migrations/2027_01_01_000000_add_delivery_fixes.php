<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Putting a posted delivery right. Nothing already posted is changed: stock moves by new movements,
 * and what the mistake did to profit is written here, on the day it was found.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('delivery_fixes', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->restrictOnDelete();
            $table->foreignId('receipt_id')->nullable();
            $table->foreignId('replacement_receipt_id')->nullable();
            $table->foreignId('return_id')->nullable();
            $table->foreignId('operation_id');
            $table->foreignId('actor_id');
            // replaced, removed, price, or return (goods of a corrected price came back).
            $table->string('kind', 16);
            // Added to the cost of goods on the day of the row. Negative when the price was lower.
            $table->bigInteger('difference_cost4')->default(0);
            $table->timestamp('created_at', 6);
            $table->unique(['tenant_id', 'id']);
            $table->foreign(['tenant_id', 'receipt_id'])->references(['tenant_id', 'id'])->on('inventory_receipts')->restrictOnDelete();
            $table->foreign(['tenant_id', 'replacement_receipt_id'])->references(['tenant_id', 'id'])->on('inventory_receipts')->restrictOnDelete();
            $table->foreign(['tenant_id', 'operation_id'])->references(['tenant_id', 'id'])->on('tenant_operations')->restrictOnDelete();
            $table->foreign(['tenant_id', 'actor_id'])->references(['tenant_id', 'id'])->on('users')->restrictOnDelete();
            $table->index(['tenant_id', 'receipt_id']);
            $table->index(['tenant_id', 'created_at']);
        });
        Schema::create('delivery_fix_lots', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->restrictOnDelete();
            $table->foreignId('fix_id');
            // The lot the delivery made, and a lot that now holds some of it.
            $table->foreignId('root_item_id');
            $table->foreignId('new_item_id')->nullable();
            $table->bigInteger('unit_cost4')->default(0);
            $table->foreign(['tenant_id', 'fix_id'])->references(['tenant_id', 'id'])->on('delivery_fixes')->restrictOnDelete();
            $table->foreign(['tenant_id', 'root_item_id'])->references(['tenant_id', 'id'])->on('inventory_batch_items')->restrictOnDelete();
            $table->foreign(['tenant_id', 'new_item_id'])->references(['tenant_id', 'id'])->on('inventory_batch_items')->restrictOnDelete();
            $table->index(['tenant_id', 'root_item_id']);
            $table->index(['tenant_id', 'new_item_id']);
        });
    }

    public function down(): void
    {
        throw new LogicException('Delivery fix history requires a verified restore or forward fix.');
    }
};
