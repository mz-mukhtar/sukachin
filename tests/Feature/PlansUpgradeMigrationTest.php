<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\Tenant;
use App\Models\User;
use App\Support\Capabilities;
use Illuminate\Foundation\Testing\RefreshDatabaseState;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

/** The Phase 8 changes, run on a database that already has shops on the three old plans, with products and staff. */
class PlansUpgradeMigrationTest extends TestCase
{
    private const PHASE_8 = '2026_12_31';

    protected function tearDown(): void
    {
        // The next test must start from an empty database, not from this half-upgraded one.
        Schema::dropAllTables();
        RefreshDatabaseState::$migrated = false;
        RefreshDatabaseState::$inMemoryConnections = [];
        parent::tearDown();
    }

    public function test_shops_keep_their_rows_their_rights_and_more_than_nothing_of_their_plan(): void
    {
        Schema::dropAllTables();
        [$phaseEight, $earlier] = collect(glob(database_path('migrations/*.php')))->partition(fn (string $path): bool => str_starts_with(basename($path), self::PHASE_8));
        $this->assertNotEmpty($phaseEight);
        $earlier->each(fn (string $path) => (require $path)->up());

        $features = ['live_showcase' => true, 'walk_in_pos' => true, 'multi_language' => true, 'inventory_batches' => true, 'expenses' => true, 'multi_branch' => true, 'role_permissions' => true, 'api_access' => true];
        $plans = [];
        foreach ([['basic', 'Basic', 250, 3, 100], ['standard', 'Standard', 500, 8, 500], ['business', 'Business', 900, 25, 5000]] as [$slug, $name, $price, $users, $products]) {
            $plans[$slug] = DB::table('subscription_plans')->insertGetId(['slug' => $slug, 'name' => $name, 'price_monthly' => $price, 'max_users' => $users, 'max_products' => $products, 'features_json' => json_encode($features), 'is_active' => true]);
        }
        $shop = Tenant::factory()->create(['plan_id' => $plans['business']]);
        $snapshot = ['schema_version' => 1, 'max_users' => 25, 'max_products' => 5000, 'features' => $features];
        DB::table('tenants')->where('id', $shop->id)->update(['plan_snapshot_json' => json_encode($snapshot)]);
        $owner = User::factory()->owner()->create(['tenant_id' => $shop->id]);
        $cashier = User::factory()->create(['tenant_id' => $shop->id]);
        $this->withinTenant($shop->fresh(), fn () => Product::factory()->count(3)->create());
        $kept = fn (): array => collect(['users', 'products'])->mapWithKeys(fn (string $table): array => [$table => DB::table($table)->orderBy('id')->get()->map(fn (object $row): array => (array) $row)->all()])
            ->all() + ['shop' => (array) DB::table('tenants')->where('id', $shop->id)->first(['name', 'status', 'plan_id', 'plan_snapshot_json', 'assignment_starts_at', 'assignment_ends_at'])];
        $before = $kept();

        $phaseEight->each(fn (string $path) => (require $path)->up());

        // Every value that was there is unchanged; later phases only add columns.
        $after = $kept();
        foreach (['users', 'products'] as $table) {
            $after[$table] = array_map(fn (array $row, array $old): array => array_intersect_key($row, $old), $after[$table], $before[$table]);
        }
        $this->assertSame($before, $after);
        $this->assertSame(['max_users' => 25, 'max_products' => 5000], array_intersect_key(Tenant::find($shop->id)->kept_plan_json, ['max_users' => 0, 'max_products' => 0]));
        $this->assertContains('customer_list', Tenant::find($shop->id)->kept_plan_json['features']);
        // Nothing they could open before is closed to them now.
        foreach (['reports.export', 'customers.view', 'catalog.import', 'sales.create'] as $capability) {
            $user = $capability === 'sales.create' ? $cashier : $owner;
            $this->assertTrue($this->withinTenant(Tenant::find($shop->id), fn (): bool => app(Capabilities::class)->allows($user->fresh(), $capability)), $capability);
        }
        $this->assertSame(['basic' => '300.00', 'premium' => '600.00'], DB::table('subscription_plans')->where('is_active', true)->orderBy('sort_order')->pluck('price_monthly', 'slug')
            ->map(fn (mixed $price): string => number_format((float) $price, 2, '.', ''))->all());
        $this->assertSame(2, DB::table('subscription_plans')->whereIn('slug', ['standard', 'business'])->where('is_active', false)->count());
    }
}
