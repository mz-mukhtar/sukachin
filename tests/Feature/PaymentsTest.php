<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Concerns\BuildsPayments;
use Tests\TestCase;

class PaymentsTest extends TestCase
{
    use BuildsPayments, RefreshDatabase;

    public function test_every_sale_writes_its_payment_row_and_only_cash_reaches_the_cash_box(): void
    {
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $session = $this->open($owner, $owner);

        $sales = array_map(fn (string $method): int => $this->pay($session, $item, $method), ['cash', 'telebirr', 'bank']);

        foreach (['cash' => null, 'telebirr' => 'unchecked', 'bank' => 'unchecked'] as $method => $status) {
            $this->assertDatabaseHas('sale_payments', ['method' => $method, 'status' => $status, 'amount_minor' => 10000]);
        }
        $this->assertSame(['cash', 'mobile_money', 'mobile_money'], DB::table('sales')->orderBy('id')->pluck('payment_method')->all());
        $this->assertSame([$sales[0]], DB::table('cash_payments')->pluck('sale_id')->map(fn ($id) => (int) $id)->all());
        $this->assertSame(20000, (int) DB::table('cash_entries')->sum('amount_minor'));
    }

    public function test_telebirr_and_bank_take_the_exact_total_only(): void
    {
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $session = $this->open($owner, $owner);
        $cart = ['session' => $session, 'lines' => [['product_id' => $item->id, 'quantity' => '1', 'unit' => 'pcs']]];
        $token = $this->postJson('/shop/sales/quote', $cart)->json('token');
        $post = fn (string $tender, string $method) => $this->act('sales/checkout', $cart + ['token' => $token, 'tender' => $tender, 'method' => $method, 'phone' => '0911000000']);

        $post('150', 'telebirr')->assertUnprocessable();
        $post('100', 'cheque')->assertUnprocessable();
        $post('100', 'bank')->assertOk()->assertJsonPath('change', '0.00')->assertJsonPath('method', 'bank');
        $this->assertDatabaseHas('sale_payments', ['method' => 'bank', 'phone' => '0911000000']);
        $this->assertDatabaseCount('sales', 1);
    }

    public function test_a_sale_without_a_payment_row_is_cash(): void
    {
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $session = $this->open($owner, $owner);
        $sale = $this->pay($session, $item);
        DB::table('sale_payments')->delete();

        $this->get('/shop/sales/'.$sale)->assertInertia(fn (Assert $page) => $page->where('payment.method', 'cash')->where('payment.tender_minor', 10000));
        $this->get('/shop/sales/history?method=cash')->assertInertia(fn (Assert $page) => $page->has('sales.data', 1)->where('sales.data.0.method', 'cash'));
        $this->get('/shop/sales/history?method=telebirr')->assertInertia(fn (Assert $page) => $page->has('sales.data', 0));
        $line = DB::table('sale_lines')->value('id');
        $this->act('returns/request/'.$sale, ['session' => $session, 'reason' => 'Back', 'evidence' => 'Seen', 'items' => [['line' => $line, 'quantity' => '1', 'disposition' => 'resellable']]])->assertOk();
    }

    public function test_the_photo_is_private_cleaned_and_kept(): void
    {
        Storage::fake('local');
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $cashier = $this->staff($owner);
        $sale = $this->pay($this->open($owner, $cashier), $item, 'telebirr');
        $key = (string) Str::uuid();
        $upload = fn (string $with = 'red', ?string $same = null) => $this->post('/shop/payments/'.$sale.'/photo', ['photo' => $this->screenshot($with), 'operation_key' => $same ?? (string) Str::uuid()], ['Accept' => 'application/json']);
        $stored = fn (): array => Storage::disk('local')->allFiles("tenants/{$owner->tenant_id}/payments");

        $upload('red', $key)->assertOk();
        $upload('red', $key)->assertOk()->assertJsonPath('replay', true);
        $this->assertCount(1, $stored());
        $bytes = Storage::disk('local')->get($stored()[0]);
        $this->assertStringNotContainsString('Exif', $bytes);
        $this->assertLessThanOrEqual(1600, max(array_slice(getimagesizefromstring($bytes), 0, 2)));
        // The seller may retake it before anyone has checked, but may not look at it again.
        $upload('blue')->assertOk();
        $this->assertCount(2, $stored(), 'the replaced photo is kept');
        $this->get('/shop/payments/'.$sale.'/photo')->assertForbidden();

        $this->loginAs($owner);
        $response = $this->get('/shop/payments/'.$sale.'/photo')->assertOk()->assertHeader('Content-Type', 'image/jpeg');
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
        $this->loginAs(User::factory()->owner()->create());
        $this->get('/shop/payments/'.$sale.'/photo')->assertNotFound();
        $this->post('/logout');
        $this->get('/shop/payments/'.$sale.'/photo')->assertRedirect('/login');

        $this->loginAs($owner);
        $this->act('payments/'.$sale.'/check', ['answer' => 'arrived'])->assertOk();
        $this->loginAs($cashier);
        $upload('green')->assertForbidden();
        $this->assertCount(2, $stored());
    }

    public function test_only_the_owner_and_named_staff_check_money_and_staff_never_their_own(): void
    {
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $cashier = $this->staff($owner);
        $checker = $this->staff($owner);
        $theirs = $this->pay($this->open($owner, $cashier), $item, 'telebirr');
        $this->loginAs($owner);
        $till = $this->act('sales/drawer/till.create', ['name' => 'Second'])->assertOk()->json('id');
        $own = $this->pay($this->act('sales/drawer/cash.open', ['till' => $till, 'amount' => '0'])->assertOk()->json('id'), $item, 'bank');

        $this->loginAs($checker);
        $this->get('/shop/payments')->assertForbidden();
        $this->act('payments/'.$theirs.'/check', ['answer' => 'arrived'])->assertForbidden();
        $this->act('payments/checkers', ['staff' => [$checker->id]])->assertForbidden();

        $this->loginAs($owner);
        $this->act('payments/checkers', ['staff' => [$checker->id, $cashier->id]])->assertOk();
        // The owner may check a sale the owner made.
        $this->act('payments/'.$own.'/check', ['answer' => 'arrived'])->assertOk();
        $this->loginAs($cashier->refresh());
        $this->act('payments/'.$theirs.'/check', ['answer' => 'arrived'])->assertForbidden();
        $this->loginAs($checker->refresh());
        $this->get('/shop/payments')->assertOk()->assertInertia(fn (Assert $page) => $page->component('Shop/Payments/Index')->has('waiting', 1)->where('waiting.0.id', $theirs)->where('waiting.0.has_photo', false)->missing('waiting.0.cost'));
        $key = ['answer' => 'arrived', 'operation_key' => (string) Str::uuid()];
        $this->act('payments/'.$theirs.'/check', $key)->assertOk();
        $this->act('payments/'.$theirs.'/check', $key)->assertOk()->assertJsonPath('replay', true);
        $this->act('payments/'.$theirs.'/check', ['answer' => 'problem'])->assertConflict();
        $this->assertDatabaseHas('sale_payments', ['sale_id' => $theirs, 'status' => 'arrived', 'checked_by' => $checker->id]);
        $this->assertDatabaseHas('payment_events', ['sale_id' => $theirs, 'actor_id' => $checker->id, 'event' => 'arrived']);
    }

    public function test_each_way_a_problem_can_end_shows_in_money_stock_and_reports(): void
    {
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $session = $this->open($owner, $owner);
        $sales = array_map(fn () => $this->pay($session, $item, 'telebirr'), range(1, 5));
        foreach ($sales as $sale) {
            $this->act('payments/'.$sale.'/check', ['answer' => 'problem'])->assertOk();
        }
        [$late, $cash, $again, $back, $lost] = $sales;
        $stock = fn (): int => (int) DB::table('inventory_batch_items')->sum('qty_remaining_milli');
        $box = fn (): int => (int) DB::table('cash_entries')->sum('amount_minor');
        $this->assertSame(0, $stock());

        $this->act('payments/'.$late.'/resolve', ['outcome' => 'late'])->assertOk();
        $this->act('payments/'.$cash.'/resolve', ['outcome' => 'paid', 'method' => 'cash'])->assertOk();
        $this->assertSame(20000, $box(), 'the cash is now expected in the box');
        $this->act('payments/'.$again.'/resolve', ['outcome' => 'paid', 'method' => 'bank'])->assertOk();
        $this->act('payments/'.$back.'/resolve', ['outcome' => 'returned'])->assertOk();
        $this->assertSame(1000, $stock(), 'the goods are on the shelf again');
        $this->assertSame(20000, $box(), 'no money was given back');
        $this->act('payments/'.$lost.'/resolve', ['outcome' => 'lost'])->assertOk();
        $this->act('payments/'.$lost.'/resolve', ['outcome' => 'late'])->assertConflict();

        $expected = [$late => ['telebirr', 'arrived', 'late'], $cash => ['cash', 'arrived', 'paid_again'], $again => ['bank', 'unchecked', 'paid_again'], $back => ['telebirr', 'closed', 'returned'], $lost => ['telebirr', 'closed', 'lost']];
        foreach ($expected as $sale => [$method, $status, $outcome]) {
            $this->assertDatabaseHas('sale_payments', ['sale_id' => $sale, 'method' => $method, 'status' => $status, 'outcome' => $outcome]);
        }
        $this->get('/shop/reports')->assertInertia(fn (Assert $page) => $page->where('totals.gross', 50000)->where('totals.refunds', 0)->where('totals.cancelled', 10000)->where('totals.money_lost', 10000)
            ->where('totals.sales_cash', 10000)->where('totals.sales_telebirr', 30000)->where('totals.sales_bank', 10000));
        $this->get('/shop/sales/'.$back)->assertInertia(fn (Assert $page) => $page->where('payment.outcome', 'returned')->where('sale.refunded_minor', 0));
    }

    public function test_damaged_goods_that_come_back_do_not_return_to_sale_and_only_the_owner_writes_money_off(): void
    {
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $checker = $this->staff($owner, 'manager');
        $session = $this->open($owner, $owner);
        [$first, $second] = [$this->pay($session, $item, 'bank'), $this->pay($session, $item, 'bank')];
        $this->loginAs($owner);
        $this->act('payments/checkers', ['staff' => [$checker->id]])->assertOk();
        $this->loginAs($checker->refresh());
        $this->act('payments/'.$first.'/check', ['answer' => 'problem'])->assertOk();
        $this->act('payments/'.$second.'/check', ['answer' => 'problem'])->assertOk();

        $this->act('payments/'.$first.'/resolve', ['outcome' => 'lost'])->assertForbidden();
        $this->act('payments/'.$second.'/resolve', ['outcome' => 'returned', 'damaged' => true])->assertOk();
        $this->assertSame(3000, (int) DB::table('inventory_batch_items')->sum('qty_remaining_milli'));
    }

    public function test_a_telebirr_refund_waits_for_the_money_to_arrive_and_leaves_the_cash_box_alone(): void
    {
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $session = $this->open($owner, $owner);
        $sale = $this->pay($session, $item, 'telebirr');
        $line = DB::table('sale_lines')->value('id');
        $data = ['reason' => 'Back', 'evidence' => 'Seen', 'items' => [['line' => $line, 'quantity' => '1', 'disposition' => 'resellable']]];

        $this->act('returns/request/'.$sale, $data)->assertConflict()->assertJsonPath('message', 'retail.not_arrived');
        $this->act('payments/'.$sale.'/check', ['answer' => 'arrived'])->assertOk();
        $id = $this->act('returns/request/'.$sale, $data)->assertOk()->json('id');
        $this->act('returns/approve/'.$id, ['version' => 1])->assertOk();
        $this->act('returns/post/'.$id, ['version' => 1])->assertOk();

        $this->assertDatabaseHas('customer_returns', ['id' => $id, 'paid_by' => 'telebirr', 'cash_entry_id' => null, 'refund_minor' => 10000]);
        $this->assertSame(10000, (int) DB::table('cash_entries')->sum('amount_minor'));
    }

    public function test_the_owner_can_send_a_wrong_arrived_or_lost_answer_back_to_the_check_list(): void
    {
        $this->travelTo('2026-12-28 06:00:00');
        $owner = User::factory()->owner()->create(['name' => 'Hana']);
        $item = $this->stock($owner);
        $session = $this->open($owner, $owner);
        [$arrived, $late, $lost] = array_map(fn () => $this->pay($session, $item, 'telebirr'), range(1, 3));
        $this->act('payments/'.$arrived.'/check', ['answer' => 'arrived'])->assertOk();
        foreach ([$late => 'late', $lost => 'lost'] as $sale => $outcome) {
            $this->act('payments/'.$sale.'/check', ['answer' => 'problem'])->assertOk();
            $this->act('payments/'.$sale.'/resolve', ['outcome' => $outcome])->assertOk();
        }
        $this->get('/shop/reports')->assertInertia(fn (Assert $page) => $page->where('totals.money_lost', 10000));

        $key = ['operation_key' => (string) Str::uuid()];
        $this->act('payments/'.$arrived.'/undo', $key)->assertOk();
        $this->act('payments/'.$arrived.'/undo', $key)->assertOk()->assertJsonPath('replay', true);
        $this->act('payments/'.$late.'/undo')->assertOk();
        $this->act('payments/'.$lost.'/undo')->assertOk();
        $this->act('payments/'.$lost.'/undo')->assertConflict();

        foreach ([$arrived, $late, $lost] as $sale) {
            $this->assertDatabaseHas('sale_payments', ['sale_id' => $sale, 'status' => 'unchecked', 'outcome' => null, 'checked_by' => null, 'resolved_by' => null]);
        }
        $this->get('/shop/payments')->assertInertia(fn (Assert $page) => $page->has('waiting', 3)->has('done', 0));
        $this->get('/shop/reports')->assertInertia(fn (Assert $page) => $page->where('totals.money_lost', 0));
        // Both the answer and its undoing stay, with who and when.
        $this->get('/shop/payments/'.$lost)->assertInertia(fn (Assert $page) => $page->where('history.0.event', 'problem')->where('history.1.event', 'lost')
            ->where('history.2.event', 'undo_lost')->where('history.2.by', 'Hana')->where('history.2.time', '28/12/2026 09:00')->has('history', 3));
        $this->assertSame(['arrived', 'undo_arrived'], DB::table('payment_events')->where('sale_id', $arrived)->orderBy('id')->pluck('event')->all());
        $this->act('payments/'.$arrived.'/check', ['answer' => 'problem'])->assertOk();
    }

    public function test_only_the_owner_can_undo_and_only_an_arrived_or_lost_answer(): void
    {
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $manager = $this->staff($owner, 'manager');
        $session = $this->open($owner, $owner);
        [$sale, $waiting, $back, $cash] = [$this->pay($session, $item, 'bank'), $this->pay($session, $item, 'bank'), $this->pay($session, $item, 'bank'), $this->pay($session, $item)];
        $this->loginAs($owner);
        $this->act('payments/checkers', ['staff' => [$manager->id]])->assertOk();
        $this->act('payments/'.$back.'/check', ['answer' => 'problem'])->assertOk();
        $this->act('payments/'.$back.'/resolve', ['outcome' => 'returned'])->assertOk();

        foreach ([$waiting, $back, $cash] as $other) {
            $this->act('payments/'.$other.'/undo')->assertConflict();
        }
        $this->loginAs($manager->refresh());
        $this->act('payments/'.$sale.'/check', ['answer' => 'arrived'])->assertOk();
        $this->act('payments/'.$sale.'/undo')->assertForbidden();
        $this->loginAs(User::factory()->owner()->create());
        $this->act('payments/'.$sale.'/undo')->assertNotFound();
        $this->assertDatabaseHas('sale_payments', ['sale_id' => $sale, 'status' => 'arrived']);
    }

    public function test_an_answer_cannot_be_undone_once_money_was_given_back(): void
    {
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $session = $this->open($owner, $owner);
        $sale = $this->pay($session, $item, 'telebirr', '2');
        $this->act('payments/'.$sale.'/check', ['answer' => 'arrived'])->assertOk();
        $data = ['reason' => 'Back', 'evidence' => 'Seen', 'items' => [['line' => DB::table('sale_lines')->value('id'), 'quantity' => '1', 'disposition' => 'resellable']]];
        $id = $this->act('returns/request/'.$sale, $data)->assertOk()->json('id');
        $this->act('returns/approve/'.$id, ['version' => 1])->assertOk();
        $this->act('returns/post/'.$id, ['version' => 1])->assertOk();

        $this->act('payments/'.$sale.'/undo')->assertConflict()->assertJsonPath('message', 'pay.undo_given_back');
        $this->assertDatabaseHas('sale_payments', ['sale_id' => $sale, 'status' => 'arrived']);
        $this->assertSame(1, DB::table('payment_events')->count());
        $this->get('/shop/payments/'.$sale)->assertInertia(fn (Assert $page) => $page->where('canUndo', false)->where('givenBack', 10000));
    }
}
