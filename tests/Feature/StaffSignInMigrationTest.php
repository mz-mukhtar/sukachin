<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabaseState;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\Concerns\BuildsPayments;
use Tests\TestCase;

/** The Phase 7 migrations, run on a shop that already has products, sales, staff and named lists. */
class StaffSignInMigrationTest extends TestCase
{
    use BuildsPayments;

    private const PHASE_7 = '2026_12_30_22';

    protected function tearDown(): void
    {
        Schema::dropAllTables();
        RefreshDatabaseState::$migrated = false;
        RefreshDatabaseState::$inMemoryConnections = [];
        parent::tearDown();
    }

    public function test_existing_rows_are_kept_and_only_usable_numbers_become_sign_in_numbers(): void
    {
        Schema::dropAllTables();
        // Today's code makes the old data, and selling needs the later tables; only Phase 7's changes are held back.
        [$phaseSeven, $earlier] = collect(glob(database_path('migrations/*.php')))->partition(fn (string $path): bool => str_starts_with(basename($path), self::PHASE_7));
        $this->assertNotEmpty($phaseSeven);
        $earlier->each(fn (string $path) => (require $path)->up());
        $owner = User::factory()->owner()->create(['phone' => '0911 000-000']);
        $item = $this->stock($owner);
        $cashier = $this->staff($owner);
        $this->pay($this->open($owner, $cashier), $item, 'cash', '2');
        $this->loginAs($owner);
        $numbers = ['shared one' => '0922000000', 'shared two' => '+251922000000', 'seven' => '251712345678', 'not mobile' => '011 123 4567', 'none' => null];
        foreach ($numbers as $label => $phone) {
            $numbers[$label] = User::factory()->create(['tenant_id' => $owner->tenant_id, 'name' => $label, 'phone' => $phone])->id;
        }
        DB::table('payment_checkers')->insert(['tenant_id' => $owner->tenant_id, 'actor_id' => $owner->id, 'staff' => json_encode([$cashier->id]), 'changed_at' => now()]);
        $tables = ['users', 'tenants', 'products', 'inventory_batches', 'inventory_batch_items', 'stock_movements', 'sales', 'sale_lines', 'sale_payments', 'cash_sessions', 'cash_entries', 'payment_checkers', 'shop_activity'];
        $snapshot = fn (): array => collect($tables)->mapWithKeys(fn (string $table): array => [$table => DB::table($table)->orderBy('id')->get()->map(fn (object $row): array => (array) $row)->all()])->all();
        $before = $snapshot();

        $phaseSeven->each(fn (string $path) => (require $path)->up());

        foreach ($before as $table => $rows) {
            foreach ($rows as $index => $row) {
                $after = array_intersect_key($snapshot()[$table][$index], $row);
                if ($table === 'users' && $row['id'] === $cashier->id) {
                    $this->assertSame(['schema_version' => 2, 'added' => ['payments.check'], 'removed' => []], json_decode($after['permissions_json'], true));
                    unset($row['permissions_json'], $after['permissions_json']);
                }
                $this->assertSame($row, $after, $table);
            }
        }
        $signIn = DB::table('users')->pluck('login_phone', 'id');
        $this->assertSame('+251911000000', $signIn[$owner->id]);
        $this->assertSame('+251712345678', $signIn[$numbers['seven']]);
        foreach (['shared one', 'shared two', 'not mobile', 'none'] as $label) {
            $this->assertNull($signIn[$numbers[$label]], $label);
        }
        Artisan::call('accounts:check-phones');
        $report = Artisan::output();
        $this->assertStringContainsString('+251922000000 is on 2 accounts', $report);
        $this->assertStringContainsString('Account #'.$numbers['not mobile'].' has a number that is not a mobile number.', $report);
    }
}
