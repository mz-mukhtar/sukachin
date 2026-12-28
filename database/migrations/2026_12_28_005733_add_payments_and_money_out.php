<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * How each sale was paid, the checking of telebirr and bank money, and money leaving the cash box.
 * Only new tables and new empty columns: sales made before this have no payment row and count as cash.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sale_payments', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->restrictOnDelete();
            $table->foreignId('sale_id')->unique()->constrained()->restrictOnDelete();
            $table->string('method', 10);
            $table->bigInteger('amount_minor');
            $table->string('phone', 20)->nullable();
            $table->string('status', 10)->nullable();
            $table->string('outcome', 12)->nullable();
            foreach (['checked', 'resolved'] as $step) {
                $table->foreignId($step.'_by')->nullable()->constrained('users')->restrictOnDelete();
                $table->timestamp($step.'_at')->nullable();
            }
            $table->index(['tenant_id', 'status']);
            $table->index(['tenant_id', 'method']);
        });
        Schema::create('payment_events', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->restrictOnDelete();
            $table->foreignId('sale_id')->constrained()->restrictOnDelete();
            $table->foreignId('operation_id')->unique()->constrained('tenant_operations')->restrictOnDelete();
            $table->foreignId('actor_id')->constrained('users')->restrictOnDelete();
            $table->string('event', 20);
            $table->string('method', 10);
            $table->bigInteger('amount_minor');
            // Set when the goods came back: the return this event posted.
            $table->foreignId('return_id')->nullable()->unique()->constrained('customer_returns')->restrictOnDelete();
            $table->timestamp('created_at');
            $table->index(['tenant_id', 'sale_id']);
        });
        Schema::create('payment_photos', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->restrictOnDelete();
            $table->foreignId('sale_id')->constrained()->restrictOnDelete();
            $table->foreignId('actor_id')->constrained('users')->restrictOnDelete();
            $table->string('path');
            $table->char('sha256', 64);
            $table->timestamp('created_at');
            $table->index(['tenant_id', 'sale_id']);
        });
        Schema::create('payment_checkers', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->restrictOnDelete();
            $table->foreignId('actor_id')->constrained('users')->restrictOnDelete();
            $table->json('staff');
            $table->timestamp('changed_at');
            $table->index(['tenant_id', 'id']);
        });
        Schema::create('owner_draws', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->restrictOnDelete();
            $table->foreignId('actor_id')->constrained('users')->restrictOnDelete();
            $table->foreignId('cash_entry_id')->nullable()->unique()->constrained('cash_entries')->restrictOnDelete();
            $table->foreignId('reversal_of')->nullable()->unique()->constrained('owner_draws')->restrictOnDelete();
            $table->bigInteger('amount_minor');
            $table->string('reason', 240);
            $table->timestamp('posted_at');
            $table->index(['tenant_id', 'posted_at']);
        });
        Schema::table('expenses', function (Blueprint $table): void {
            $table->foreignId('cash_entry_id')->nullable()->unique()->constrained('cash_entries')->restrictOnDelete();
        });
        Schema::table('customer_returns', function (Blueprint $table): void {
            // Null means cash, as every earlier return was. False when the goods came back and no money was given.
            $table->string('paid_by', 10)->nullable();
            $table->boolean('money_returned')->nullable();
        });
    }

    public function down(): void
    {
        throw new LogicException('Restore a verified backup to recover payment history.');
    }
};
