<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('stock_corrections', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->restrictOnDelete();
            $table->foreignId('product_id');
            $table->foreignId('actor_id');
            $table->foreignId('operation_id');
            $table->string('reason', 24);
            $table->bigInteger('before_milli');
            $table->bigInteger('after_milli');
            $table->bigInteger('loss_minor')->default(0);
            $table->bigInteger('loss_cost4')->default(0);
            $table->bigInteger('added_cost4')->default(0);
            $table->timestamp('created_at', 6);
            $table->foreign(['tenant_id', 'product_id'])->references(['tenant_id', 'id'])->on('products')->restrictOnDelete();
            $table->foreign(['tenant_id', 'actor_id'])->references(['tenant_id', 'id'])->on('users')->restrictOnDelete();
            $table->foreign(['tenant_id', 'operation_id'])->references(['tenant_id', 'id'])->on('tenant_operations')->restrictOnDelete();
            $table->unique(['tenant_id', 'operation_id']);
            $table->index(['tenant_id', 'created_at']);
        });
    }

    public function down(): void
    {
        throw new LogicException('Stock correction history requires a verified restore or forward fix.');
    }
};
