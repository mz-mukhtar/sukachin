<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Concerns\BuildsCashSales;
use Tests\TestCase;

class ActivityLogTest extends TestCase
{
    use BuildsCashSales;
    use LazilyRefreshDatabase;

    public function test_price_change_records_person_old_and_new_price(): void
    {
        $owner = User::factory()->owner()->create();
        $this->loginAs($owner);
        $this->post('/shop/products', ['name' => 'Coffee', 'sku' => 'COFFEE', 'unit' => 'pcs', 'selling_price' => '100'])->assertRedirect();
        $product = DB::table('products')->first();

        $this->patch('/shop/products/'.$product->id, ['name' => 'Coffee', 'sku' => 'COFFEE', 'unit' => 'pcs', 'selling_price' => '125.50', 'lock_version' => 1])->assertRedirect();
        $this->patch('/shop/products/'.$product->id, ['name' => 'Coffee beans', 'sku' => 'COFFEE', 'unit' => 'pcs', 'selling_price' => '125.50', 'lock_version' => 2])->assertRedirect();

        $this->assertSame(['product.created', 'product.price_changed'], DB::table('shop_activity')->orderBy('id')->pluck('event')->all());
        $event = DB::table('shop_activity')->where('event', 'product.price_changed')->first();
        $this->assertSame([$owner->tenant_id, $owner->id, $product->id], [(int) $event->tenant_id, (int) $event->actor_id, (int) $event->subject_id]);
        $this->assertEquals(['name' => 'Coffee', 'old_price_minor' => 10000, 'new_price_minor' => 12550], json_decode($event->details, true));
    }

    public function test_rejected_save_records_nothing(): void
    {
        $owner = User::factory()->owner()->create();
        $product = $this->stock($owner);
        $this->loginAs($owner);

        $this->patchJson('/shop/products/'.$product->id, ['name' => 'Coffee', 'sku' => 'COFFEE', 'unit' => 'pcs', 'selling_price' => '125', 'lock_version' => 99])->assertConflict();

        $this->assertDatabaseCount('shop_activity', 0);
    }

    public function test_refund_setting_change_records_old_and_new_choice(): void
    {
        $owner = User::factory()->owner()->create();
        $this->loginAs($owner);

        $this->postJson('/shop/settings/returns', ['mode' => 'two', 'staff' => [], 'operation_key' => (string) Str::uuid()])->assertOk();

        $details = json_decode(DB::table('shop_activity')->where('event', 'returns.settings_changed')->value('details'), true);
        $this->assertSame('two', $details['new']['mode']);
        $this->assertArrayHasKey('mode', $details['old']);
    }
}
