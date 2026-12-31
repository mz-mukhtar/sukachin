<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Phase 9: phone messages, the evening summary, the photo archive and the site admin's messages to owners. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('push_subscriptions', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->char('endpoint_hash', 64)->unique();
            $table->text('endpoint');
            $table->string('p256dh', 120);
            $table->string('auth', 40);
            $table->string('language', 2);
            $table->string('calendar', 10);
            $table->timestamp('created_at');
        });
        Schema::create('admin_messages', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('actor_id')->constrained('users')->restrictOnDelete();
            $table->string('audience', 8);
            $table->string('title', 150);
            $table->text('body');
            $table->boolean('by_email');
            $table->boolean('by_phone');
            $table->timestamp('created_at');
        });
        Schema::create('admin_message_deliveries', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('message_id')->constrained('admin_messages')->cascadeOnDelete();
            $table->foreignId('tenant_id')->constrained()->restrictOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('channel', 5);
            $table->string('status', 8)->default('waiting');
            $table->timestamp('tried_at')->nullable();
            $table->index(['status', 'id']);
        });
        Schema::create('phone_messages', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('kind', 16);
            $table->json('words');
            $table->string('url', 200);
            // The same news is sent to one person once.
            $table->string('once', 100)->nullable()->unique();
            $table->foreignId('delivery_id')->nullable()->constrained('admin_message_deliveries')->cascadeOnDelete();
            $table->string('status', 8)->default('waiting');
            $table->unsignedTinyInteger('attempts')->default(0);
            $table->timestamp('created_at');
            $table->timestamp('tried_at')->nullable();
            $table->index(['status', 'id']);
        });
        Schema::table('users', function (Blueprint $table): void {
            $table->boolean('evening_summary')->default(true);
        });
        Schema::table('tenants', function (Blueprint $table): void {
            // The day the last evening summary was about, and the end date the owner was last warned of.
            $table->date('summary_day')->nullable();
            $table->timestamp('warned_ends_at')->nullable();
        });
        Schema::table('products', function (Blueprint $table): void {
            $table->timestamp('low_alerted_at')->nullable();
        });
        Schema::table('payment_photos', function (Blueprint $table): void {
            $table->timestamp('archived_at')->nullable()->index();
        });
        $this->doNotAnnounceWhatIsAlreadyLow();
    }

    /** A product that was already running low before this is not news. */
    private function doNotAnnounceWhatIsAlreadyLow(): void
    {
        DB::table('products')->whereNotNull('low_stock_threshold_milli')->whereRaw(<<<'SQL'
            COALESCE((SELECT SUM(item.qty_remaining_milli) FROM inventory_batch_items AS item
                INNER JOIN inventory_batches AS batch ON batch.id = item.batch_id AND batch.tenant_id = item.tenant_id
                WHERE item.product_id = products.id AND item.tenant_id = products.tenant_id AND item.stock_status = 'saleable'
                    AND batch.posting_status = 'posted' AND batch.available_at IS NOT NULL), 0) <= products.low_stock_threshold_milli
            SQL)->update(['low_alerted_at' => now()]);
    }
};
