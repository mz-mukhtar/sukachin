<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Phase 8: two plans, a free month and recorded payments, shop requests, and items kept for buyers. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tenants', function (Blueprint $table): void {
            // Opening and closing times for each day; null until the owner saves them.
            $table->json('open_times')->nullable();
            // What a shop from before the two plans already had. It never gets less than this.
            $table->json('kept_plan_json')->nullable();
            // A shop opened from a request goes live when its owner makes a password.
            $table->boolean('opens_on_setup')->default(false);
        });
        Schema::create('shop_payments', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->restrictOnDelete();
            $table->foreignId('plan_id')->constrained('subscription_plans')->restrictOnDelete();
            $table->foreignId('actor_id')->constrained('users')->restrictOnDelete();
            $table->string('kind', 8);
            $table->unsignedTinyInteger('months');
            $table->bigInteger('amount_minor');
            $table->string('method', 10)->nullable();
            $table->string('note', 200)->nullable();
            $table->uuid('operation_key')->unique();
            // Filled only for a free month, so there is one for each shop and one for each phone number.
            $table->unsignedBigInteger('free_tenant_id')->nullable()->unique();
            $table->string('free_phone', 20)->nullable()->unique();
            $table->timestamp('previous_ends_at')->nullable();
            $table->timestamp('ends_at');
            $table->timestamp('created_at');
            $table->index(['tenant_id', 'id']);
        });
        Schema::create('shop_requests', function (Blueprint $table): void {
            $table->id();
            $table->string('name', 150);
            $table->string('phone', 20)->index();
            $table->string('shop_name', 150);
            $table->string('place', 200);
            $table->string('plan', 10);
            $table->string('email', 254)->nullable();
            $table->string('status', 8)->default('new');
            $table->foreignId('tenant_id')->nullable()->constrained()->restrictOnDelete();
            $table->foreignId('decided_by')->nullable()->constrained('users')->restrictOnDelete();
            $table->timestamp('decided_at')->nullable();
            $table->char('ip_hash', 64);
            $table->timestamp('created_at');
            $table->index(['status', 'id']);
        });
        Schema::create('keeps', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->restrictOnDelete();
            $table->foreignId('product_id')->constrained()->restrictOnDelete();
            $table->unsignedInteger('number');
            $table->char('token_hash', 64)->unique();
            // Removed some time after the keep ends.
            $table->string('name', 80)->nullable();
            $table->string('phone', 20)->nullable()->index();
            $table->char('device_hash', 64)->index();
            $table->bigInteger('quantity_milli');
            $table->string('unit', 8);
            $table->bigInteger('price_minor');
            $table->string('status', 10);
            $table->timestamp('expires_at');
            $table->timestamp('ended_at')->nullable();
            $table->foreignId('ended_by')->nullable()->constrained('users')->restrictOnDelete();
            $table->foreignId('sale_id')->nullable()->constrained('sales')->restrictOnDelete();
            $table->timestamp('created_at');
            $table->unique(['tenant_id', 'number']);
            $table->index(['tenant_id', 'status', 'expires_at']);
            $table->index(['product_id', 'status']);
        });
        $this->keepWhatShopsHave();
        $this->offerTwoPlans();
    }

    /** Every shop with a plan keeps its saved limits and features, and what every plan included until now. */
    private function keepWhatShopsHave(): void
    {
        // Shops could not have a plan before there was a column to hold it.
        if (! Schema::hasColumn('tenants', 'plan_snapshot_json')) {
            return;
        }
        DB::table('tenants')->whereNotNull('plan_snapshot_json')->orderBy('id')->get(['id', 'plan_snapshot_json'])->each(function (object $shop): void {
            $snapshot = json_decode($shop->plan_snapshot_json, true);
            if (! is_array($snapshot) || ! is_int($snapshot['max_users'] ?? null) || ! is_int($snapshot['max_products'] ?? null)) {
                return;
            }
            $features = array_keys(array_filter((array) ($snapshot['features'] ?? []), fn (mixed $on): bool => $on === true));
            DB::table('tenants')->where('id', $shop->id)->update(['kept_plan_json' => json_encode(['max_users' => $snapshot['max_users'], 'max_products' => $snapshot['max_products'],
                'features' => array_values(array_unique([...$features, 'long_reports', 'report_files', 'customer_list', 'bulk_import']))])]);
        });
    }

    /** Basic and Premium replace the three plans. Shops on the old ones keep them until a payment picks a new one. */
    private function offerTwoPlans(): void
    {
        if (DB::table('subscription_plans')->doesntExist()) {
            return;
        }
        $everyday = ['live_showcase' => true, 'walk_in_pos' => true, 'multi_language' => true, 'inventory_batches' => true, 'expenses' => true, 'role_permissions' => true];
        $premium = $everyday + ['long_reports' => true, 'report_files' => true, 'customer_list' => true, 'bulk_import' => true];
        foreach ([['basic', 'Basic', 'For a small shop: everything for daily work.', '300.00', 3, 500, $everyday, 1],
            ['premium', 'Premium', 'For a bigger shop: longer reports, report files, a customer list and more people.', '600.00', 15, 5000, $premium, 2]] as [$slug, $name, $tagline, $price, $users, $products, $features, $order]) {
            DB::table('subscription_plans')->updateOrInsert(['slug' => $slug], ['name' => $name, 'tagline' => $tagline, 'price_monthly' => $price, 'max_users' => $users, 'max_products' => $products,
                'features_json' => json_encode($features), 'sort_order' => $order, 'is_active' => true, 'updated_at' => now()]);
        }
        DB::table('subscription_plans')->whereIn('slug', ['standard', 'business'])->update(['is_active' => false, 'updated_at' => now()]);
    }
};
