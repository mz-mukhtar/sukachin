<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\ActivityFeed;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Concerns\BuildsPayments;
use Tests\TestCase;

class WhoDidWhatTest extends TestCase
{
    use BuildsPayments, RefreshDatabase;

    /** @return array{rows: list<array<string, mixed>>, next: ?array{0: string, 1: string}} */
    private function log(string $query = ''): array
    {
        $props = [];
        $this->get('/shop/activity'.$query)->assertOk()->assertInertia(function (Assert $page) use (&$props): void {
            $props = $page->component('Shop/Activity')->toArray()['props'];
        });

        return $props;
    }

    /** A day in the shop: each step a minute after the one before. */
    private function day(): array
    {
        $this->travelTo('2026-12-31 06:00:00');
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $cashier = $this->staff($owner);
        $step = fn () => $this->travel(1)->minutes();
        $step();
        $session = $this->open($owner, $cashier);
        $step();
        $sale = $this->pay($session, $item, 'telebirr', '2');
        $step();
        $this->pay($session, $item);
        $step();
        $this->loginAs($owner);
        $this->act('payments/'.$sale.'/check', ['answer' => 'arrived'])->assertOk();
        $step();
        $this->act('expenses', ['title' => 'Transport', 'reason' => 'Taxi', 'amount' => '20', 'date' => '2026-12-31', 'source' => 'box', 'session' => $session])->assertOk();
        $step();
        $this->act('money/owner', ['amount' => '30', 'reason' => 'For me', 'source' => 'box', 'session' => $session])->assertOk();
        $step();
        $this->post('/shop/products/'.$item->id.'/stock', ['operation_key' => (string) Str::uuid(), 'quantity' => '10', 'unit_cost' => '7'])->assertRedirect();
        $step();
        $this->patch('/shop/products/'.$item->id, ['name' => $item->name, 'sku' => $item->sku, 'unit' => 'pcs', 'selling_price' => '150', 'lock_version' => 1])->assertSessionHasNoErrors();
        $step();
        $this->patch('/shop/staff/'.$cashier->id, ['name' => $cashier->name, 'role' => 'cashier', 'is_active' => true, 'switches' => ['reports' => 'on'], 'current_password' => 'password'])->assertSessionHasNoErrors();

        return [$owner, $cashier->fresh(), $item, $session];
    }

    public function test_the_owner_reads_what_each_person_did_and_can_look_at_one_person(): void
    {
        [$owner, $cashier] = $this->day();
        $this->loginAs($owner);

        $all = $this->log();
        $what = array_column($all['rows'], 'what');
        foreach (['staff_permissions_changed', 'product_price_changed', 'stock_added', 'owner_took', 'expense', 'pay_arrived', 'sold', 'box_opened'] as $expected) {
            $this->assertContains($expected, $what);
        }
        $this->assertSame('staff_permissions_changed', $what[0]);
        $this->assertSame(['reports' => 'on'], $all['rows'][0]['detail']['switches']);

        $theirs = $this->log('?person='.$cashier->id)['rows'];
        $this->assertSame(['sold', 'sold', 'box_opened'], array_column($theirs, 'what'));
        $this->assertSame([$cashier->id], array_values(array_unique(array_column($theirs, 'actor'))));
        $this->assertSame([10000, 20000, 10000], array_column($theirs, 'amount_minor'));
    }

    public function test_older_entries_follow_page_by_page_without_gaps_or_repeats(): void
    {
        [$owner] = $this->day();
        foreach (range(1, ActivityFeed::PER_PAGE + 5) as $number) {
            $this->travel(1)->seconds();
            DB::table('shop_activity')->insert(['tenant_id' => $owner->tenant_id, 'actor_id' => $owner->id, 'event' => 'product.created', 'details' => json_encode(['name' => 'P'.$number]), 'created_at' => now('UTC')]);
        }
        $this->loginAs($owner);

        $first = $this->log();
        $this->assertCount(ActivityFeed::PER_PAGE, $first['rows']);
        $second = $this->log('?'.http_build_query(['at' => $first['next'][0], 'key' => $first['next'][1]]));
        $keys = array_column([...$first['rows'], ...$second['rows']], 'key');

        $this->assertSame($keys, array_values(array_unique($keys)));
        $this->assertNull($second['next']);
        $expected = DB::table('shop_activity')->where('tenant_id', $owner->tenant_id)->where('event', 'product.created')->count();
        $this->assertSame($expected, count(array_filter([...$first['rows'], ...$second['rows']], fn (array $row): bool => $row['what'] === 'product_created')));
    }

    public function test_only_the_owner_reads_it_and_nothing_can_change_it(): void
    {
        [$owner, $cashier] = $this->day();
        foreach (['manager', 'storekeeper', 'accountant'] as $job) {
            $this->loginAs($this->staff($owner, $job));
            $this->get('/shop/activity')->assertForbidden();
        }
        $this->loginAs($cashier);
        $this->get('/shop/activity')->assertForbidden();

        $routes = collect(Route::getRoutes()->getRoutes())->filter(fn ($route): bool => str_contains($route->uri(), 'activity') && str_starts_with($route->uri(), 'shop'));
        $this->assertSame([['GET', 'HEAD']], $routes->map(fn ($route): array => $route->methods())->values()->all());
    }

    public function test_one_shop_never_sees_another(): void
    {
        [$owner, $cashier] = $this->day();
        $other = User::factory()->owner()->create();
        $this->loginAs($other);

        $this->assertSame([], $this->log()['rows']);
        $this->get('/shop/activity?person='.$cashier->id)->assertNotFound();
        $this->get('/shop/activity?person='.$owner->id)->assertNotFound();
    }
}
