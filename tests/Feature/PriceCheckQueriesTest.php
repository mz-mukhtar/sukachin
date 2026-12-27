<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\Concerns\BuildsCashSales;
use Tests\TestCase;

class PriceCheckQueriesTest extends TestCase
{
    use BuildsCashSales, RefreshDatabase;

    public function test_the_price_check_asks_the_database_the_same_number_of_questions_for_one_item_or_eight(): void
    {
        $owner = User::factory()->owner()->create();
        $items = array_map(fn () => $this->stock($owner), range(1, 8));
        $session = $this->open($owner, $owner);
        $count = function (int $lines) use ($items, $session): int {
            // Three of each takes stock from both lots of every product.
            $cart = ['session' => $session, 'lines' => array_map(fn ($item) => ['product_id' => $item->id, 'quantity' => '3', 'unit' => 'pcs'], array_slice($items, 0, $lines))];
            DB::flushQueryLog();
            DB::enableQueryLog();
            $this->postJson('/shop/sales/quote', $cart)->assertOk()->assertJsonPath('total', number_format(300 * $lines, 2, '.', ''));
            DB::disableQueryLog();

            return count(DB::getQueryLog());
        };

        [$one, $eight] = [$count(1), $count(8)];

        $this->assertSame($one, $eight, "1 item asked {$one} questions, 8 items asked {$eight}.");
        $this->assertLessThanOrEqual(14, $eight);
    }

    public function test_a_lot_that_no_longer_matches_its_movements_still_stops_the_price_check(): void
    {
        $owner = User::factory()->owner()->create();
        [$first, $second] = [$this->stock($owner), $this->stock($owner)];
        $session = $this->open($owner, $owner);
        DB::table('inventory_batch_items')->where('product_id', $second->id)->increment('qty_remaining_milli', 1);

        $this->postJson('/shop/sales/quote', ['session' => $session, 'lines' => array_map(fn ($item) => ['product_id' => $item->id, 'quantity' => '1', 'unit' => 'pcs'], [$first, $second])])
            ->assertConflict()->assertJsonPath('message', 'inventory.reconciliation_failed');
        $this->assertDatabaseCount('sales', 0);
    }
}
