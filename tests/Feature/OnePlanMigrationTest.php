<?php

namespace Tests\Feature;

use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Support\PlanEligibility;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class OnePlanMigrationTest extends TestCase
{
    use RefreshDatabase;

    private function upgrade(): void
    {
        (require database_path('migrations/2027_01_02_000000_offer_one_plan.php'))->up();
    }

    public function test_basic_and_premium_shops_get_the_whole_system_and_lose_nothing(): void
    {
        $plans = [];
        foreach (['basic', 'premium', 'standard'] as $slug) {
            $plans[$slug] = SubscriptionPlan::factory()->create(['slug' => $slug, 'is_active' => $slug !== 'standard'])->id;
        }
        $shop = function (string $plan, int $people, array $features, ?string $ends) use ($plans): Tenant {
            $tenant = Tenant::factory()->create(['plan_id' => $plans[$plan]]);
            $tenant->forceFill(['plan_snapshot_json' => ['schema_version' => 1, 'max_users' => $people, 'max_products' => 500, 'features' => $features], 'assignment_ends_at' => $ends])->save();

            return $tenant;
        };
        $basic = $shop('basic', 3, ['walk_in_pos' => true, 'customer_list' => false], '2027-03-01 00:00:00');
        $bigger = $shop('premium', 40, ['walk_in_pos' => true, 'api_access' => true], null);
        $old = $shop('standard', 8, ['walk_in_pos' => true], null);
        $kept = $old->fresh()->plan_snapshot_json;

        $this->upgrade();
        $this->upgrade();

        $one = SubscriptionPlan::current();
        $this->assertSame([SubscriptionPlan::SLUG, 1], [$one->slug, SubscriptionPlan::query()->where('is_active', true)->count()]);
        $this->assertSame($one->id, $basic->fresh()->plan_id);
        $this->assertSame([15, 5000], [$basic->fresh()->plan_snapshot_json['max_users'], $basic->fresh()->plan_snapshot_json['max_products']]);
        $this->assertTrue($basic->fresh()->plan_snapshot_json['features']['customer_list']);
        $this->assertSame('2027-03-01', $basic->fresh()->assignment_ends_at->toDateString());
        $this->assertSame([40, true], [$bigger->fresh()->plan_snapshot_json['max_users'], $bigger->fresh()->plan_snapshot_json['features']['api_access']]);
        $this->assertNull($bigger->fresh()->assignment_ends_at);
        $this->assertSame([$plans['standard'], $kept], [$old->fresh()->plan_id, $old->fresh()->plan_snapshot_json]);
        foreach (PlanEligibility::EXTRAS as $feature) {
            $this->assertTrue($one->features_json[$feature], $feature);
        }
    }

    public function test_a_new_install_is_left_to_the_seeder(): void
    {
        $this->upgrade();

        $this->assertDatabaseCount('subscription_plans', 0);
        $this->assertSame(0, DB::table('tenants')->count());
    }
}
