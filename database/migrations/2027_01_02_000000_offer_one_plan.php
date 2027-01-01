<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * One system instead of Basic and Premium. Their shops only gain: nothing they had is taken away, and end dates stay.
 * Shops still on an older plan keep it until a payment or a new end date moves them, as before.
 */
return new class extends Migration
{
    public function up(): void
    {
        // A new install has no plans yet; the seeder adds the one plan.
        if (DB::table('subscription_plans')->doesntExist()) {
            return;
        }
        DB::transaction(function (): void {
            $features = ['live_showcase' => true, 'walk_in_pos' => true, 'multi_language' => true, 'inventory_batches' => true, 'expenses' => true, 'role_permissions' => true,
                'long_reports' => true, 'report_files' => true, 'customer_list' => true, 'bulk_import' => true];
            $two = DB::table('subscription_plans')->whereIn('slug', ['basic', 'premium'])->pluck('id');
            DB::table('subscription_plans')->updateOrInsert(['slug' => 'sukachin'], ['name' => 'Sukachin', 'tagline' => 'Everything for your shop.', 'price_monthly' => '0.00',
                'max_users' => 15, 'max_products' => 5000, 'features_json' => json_encode($features, JSON_THROW_ON_ERROR), 'sort_order' => 1, 'is_active' => true, 'updated_at' => now()]);
            $plan = DB::table('subscription_plans')->where('slug', 'sukachin')->value('id');
            DB::table('subscription_plans')->where('id', '!=', $plan)->update(['is_active' => false, 'updated_at' => now()]);
            DB::table('tenants')->whereIn('plan_id', $two)->whereNotNull('plan_snapshot_json')->orderBy('id')->get(['id', 'plan_snapshot_json'])->each(function (object $shop) use ($plan, $features): void {
                $snapshot = json_decode($shop->plan_snapshot_json, true);
                if (! is_array($snapshot) || ! is_int($snapshot['max_users'] ?? null) || ! is_int($snapshot['max_products'] ?? null) || ! is_array($snapshot['features'] ?? null)) {
                    return;
                }
                $snapshot['max_users'] = max($snapshot['max_users'], 15);
                $snapshot['max_products'] = max($snapshot['max_products'], 5000);
                $snapshot['features'] = array_merge($snapshot['features'], $features);
                DB::table('tenants')->where('id', $shop->id)->update(['plan_id' => $plan, 'plan_snapshot_json' => json_encode($snapshot, JSON_THROW_ON_ERROR)]);
            });
        });
    }

    public function down(): void
    {
        throw new RuntimeException('Review what shops have before going back to two plans.');
    }
};
