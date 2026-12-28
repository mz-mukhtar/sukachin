<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Selling without internet: the price lists phones are given, the sales they send later, and stock sold that was not on record. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('offline_price_lists', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->restrictOnDelete();
            $table->foreignId('user_id')->constrained()->restrictOnDelete();
            $table->foreignId('session_id')->constrained('cash_sessions')->restrictOnDelete();
            $table->unsignedBigInteger('tax_rate_percent4');
            $table->string('tax_mode', 10);
            $table->string('tax_label', 16);
            $table->json('items');
            $table->char('hash', 64);
            $table->timestamp('created_at');
            $table->index(['tenant_id', 'user_id', 'session_id']);
        });
        Schema::create('offline_sales', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->restrictOnDelete();
            $table->foreignId('sale_id')->unique()->constrained()->restrictOnDelete();
            $table->foreignId('price_list_id')->constrained('offline_price_lists')->restrictOnDelete();
            $table->foreignId('user_id')->constrained()->restrictOnDelete();
            $table->string('reference', 16);
            $table->timestamp('sold_at');
            $table->timestamp('received_at');
            $table->bigInteger('expected_total_minor');
            $table->json('flags');
            $table->boolean('after_close')->default(false);
            // Cash taken for a box already counted: it is in no box until the owner accepts it into an open one.
            $table->bigInteger('cash_held_minor')->nullable();
            $table->bigInteger('tender_minor')->nullable();
            $table->foreignId('cash_entry_id')->nullable()->unique()->constrained('cash_entries')->restrictOnDelete();
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->restrictOnDelete();
            $table->timestamp('reviewed_at')->nullable();
            $table->unique(['tenant_id', 'reference']);
            $table->index(['tenant_id', 'reviewed_at']);
        });
        Schema::create('stock_shortages', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->restrictOnDelete();
            $table->foreignId('product_id')->constrained()->restrictOnDelete();
            $table->foreignId('sale_id')->constrained()->restrictOnDelete();
            $table->foreignId('sale_line_id')->unique()->constrained()->restrictOnDelete();
            $table->unsignedBigInteger('quantity_milli');
            $table->unsignedBigInteger('estimated_cost4');
            $table->string('status', 10);
            $table->bigInteger('difference_cost4')->nullable();
            $table->foreignId('operation_id')->nullable()->unique()->constrained('tenant_operations')->restrictOnDelete();
            $table->foreignId('closed_by')->nullable()->constrained('users')->restrictOnDelete();
            $table->timestamp('closed_at')->nullable();
            $table->timestamp('created_at');
            $table->index(['tenant_id', 'status', 'product_id']);
        });
        Schema::create('stock_fixers', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->restrictOnDelete();
            $table->foreignId('actor_id')->constrained('users')->restrictOnDelete();
            $table->json('staff');
            $table->timestamp('changed_at');
            $table->index(['tenant_id', 'id']);
        });
    }

    public function down(): void
    {
        throw new LogicException('Restore a verified backup to recover offline sales history.');
    }
};
