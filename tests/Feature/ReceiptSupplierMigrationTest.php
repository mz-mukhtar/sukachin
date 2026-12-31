<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\InventoryQuery;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabaseState;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Tests\Concerns\BuildsPayments;
use Tests\TestCase;

/** The Phase 6 migration, run on a shop that already has products, deliveries, sales and staff. */
class ReceiptSupplierMigrationTest extends TestCase
{
    use BuildsPayments;

    private const PHASE_6 = '2026_12_30_205816';

    protected function tearDown(): void
    {
        Schema::dropAllTables();
        RefreshDatabaseState::$migrated = false;
        RefreshDatabaseState::$inMemoryConnections = [];
        parent::tearDown();
    }

    public function test_existing_rows_are_kept_and_later_deliveries_may_have_no_supplier(): void
    {
        Schema::dropAllTables();
        $all = collect(glob(database_path('migrations/*.php')));
        // Today's code makes the old data, and selling needs the Phase 8 tables, which do not touch what is tested here.
        $earlier = $all->filter(fn (string $path): bool => basename($path) < self::PHASE_6 || str_starts_with(basename($path), '2026_12_31'));
        $phaseSix = $all->filter(fn (string $path): bool => str_starts_with(basename($path), self::PHASE_6));
        $earlier->each(fn (string $path) => (require $path)->up());
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $cashier = $this->staff($owner);
        $this->pay($this->open($owner, $cashier), $item, 'cash', '2');
        $tables = ['users', 'tenants', 'products', 'suppliers', 'inventory_receipts', 'inventory_batches', 'inventory_batch_items', 'stock_movements', 'sales', 'sale_lines', 'sale_batch_allocations', 'tenant_operations'];
        $snapshot = fn (): array => collect($tables)->mapWithKeys(fn (string $table): array => [$table => DB::table($table)->orderBy('id')->get()->map(fn (object $row): array => (array) $row)->all()])->all();
        $before = $snapshot();

        $phaseSix->each(fn (string $path) => (require $path)->up());

        $this->assertSame($before, $snapshot());
        if (DB::getDriverName() === 'sqlite') {
            $this->assertSame([], DB::select('PRAGMA foreign_key_check'));
        }
        // Another shop's supplier is still refused by the database, and no supplier is now accepted.
        $foreign = DB::table('suppliers')->insertGetId(['tenant_id' => User::factory()->owner()->create()->tenant_id, 'name' => 'Elsewhere']);
        $row = ['tenant_id' => $owner->tenant_id, 'actor_id' => $owner->id, 'status' => 'draft', 'payload_json' => '{}', 'lock_version' => 1];
        try {
            DB::table('inventory_receipts')->insert($row + ['supplier_id' => $foreign]);
            $this->fail('A delivery was linked to another shop’s supplier.');
        } catch (QueryException) {
        }
        $this->loginAs($owner);
        $this->post('/shop/products/'.$item->id.'/stock', ['operation_key' => (string) Str::uuid(), 'quantity' => '4', 'unit_cost' => '55'])->assertSessionHasNoErrors();
        $this->assertNull(DB::table('inventory_receipts')->orderByDesc('id')->value('supplier_id'));
        $this->assertSame(7000, $this->withinTenant($owner->tenant, fn (): int => app(InventoryQuery::class)->balance($item->fresh())['saleable_milli']));
    }
}
