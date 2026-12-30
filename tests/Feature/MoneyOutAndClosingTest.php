<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Concerns\BuildsPayments;
use Tests\TestCase;

class MoneyOutAndClosingTest extends TestCase
{
    use BuildsPayments, RefreshDatabase;

    /** @return array<string, mixed> */
    private function expense(string $amount, string $source): array
    {
        return ['title' => 'Transport', 'reason' => 'Taxi', 'amount' => $amount, 'date' => now('Africa/Addis_Ababa')->toDateString(), 'source' => $source];
    }

    public function test_a_cash_expense_is_entered_once_and_reversing_it_puts_the_money_back(): void
    {
        $owner = User::factory()->owner()->create();
        $session = $this->open($owner, $owner);
        $box = fn (): int => (int) DB::table('cash_entries')->sum('amount_minor');

        $id = $this->act('expenses', $this->expense('30', 'box'))->assertOk()->json('id');
        $this->assertSame(7000, $box());
        $this->act('expenses', $this->expense('5', 'other'))->assertOk();
        $this->assertSame(7000, $box(), 'bank money leaves the box alone');
        $this->act('expenses', $this->expense('80', 'box'))->assertConflict();
        $this->assertDatabaseCount('expenses', 2);

        $this->act('sales/drawer/cash.close', ['session' => $session, 'amount' => '70'])->assertOk();
        $this->act('expenses/'.$id, ['reason' => 'Wrong'])->assertConflict()->assertJsonPath('message', 'retail.open_box_first');
        $next = $this->act('sales/drawer/cash.open', ['amount' => '0'])->assertOk()->json('id');
        $this->act('expenses/'.$id, ['reason' => 'Wrong'])->assertOk();
        $this->assertDatabaseHas('cash_sessions', ['id' => $session, 'expected_minor' => 7000, 'variance_minor' => 0]);
        $this->assertSame(3000, (int) DB::table('cash_entries')->where('session_id', $next)->sum('amount_minor'));
    }

    public function test_only_the_owner_takes_money_and_it_is_not_a_shop_expense(): void
    {
        $owner = User::factory()->owner()->create();
        $manager = $this->staff($owner, 'manager');
        $cashier = $this->staff($owner);
        $this->open($owner, $owner);
        $take = ['amount' => '40', 'reason' => 'For me', 'source' => 'box'];

        $this->loginAs($manager);
        $this->act('money/owner', $take)->assertForbidden();
        $this->act('expenses', $this->expense('10', 'box'))->assertOk();
        $this->loginAs($cashier);
        $this->act('expenses', $this->expense('10', 'box'))->assertForbidden();
        $this->get('/shop/money')->assertForbidden();

        $this->loginAs($owner);
        $id = $this->act('money/owner', $take)->assertOk()->json('id');
        $this->assertSame(5000, (int) DB::table('cash_entries')->sum('amount_minor'));
        $this->get('/shop/reports')->assertInertia(fn (Assert $page) => $page->where('totals.expenses', 1000)->where('totals.owner_took', 4000));
        $this->act('money/owner/'.$id, ['reason' => 'Put it back'])->assertOk();
        $this->act('money/owner/'.$id, ['reason' => 'Again'])->assertConflict();
        $this->assertSame(9000, (int) DB::table('cash_entries')->sum('amount_minor'));
        $this->get('/shop/reports')->assertInertia(fn (Assert $page) => $page->where('totals.owner_took', 0));
    }

    public function test_money_put_back_into_another_persons_box_must_name_that_box(): void
    {
        $owner = User::factory()->owner()->create();
        $cashier = $this->staff($owner);
        $session = $this->open($owner, $owner);
        $draw = $this->act('money/owner', ['amount' => '40', 'reason' => 'For me', 'source' => 'box'])->assertOk()->json('id');
        $bank = $this->act('money/owner', ['amount' => '15', 'reason' => 'For me', 'source' => 'other'])->assertOk()->json('id');
        $expense = $this->act('expenses', $this->expense('10', 'box'))->assertOk()->json('id');
        $this->act('sales/drawer/cash.close', ['session' => $session, 'amount' => '50'])->assertOk();
        $this->loginAs($cashier);
        $theirs = $this->act('sales/drawer/cash.open', ['till' => DB::table('cash_tills')->value('id'), 'amount' => '100'])->assertOk()->json('id');
        $this->loginAs($owner);

        $box = ['id' => $theirs, 'name' => 'Counter', 'seller' => $cashier->name, 'mine' => false];
        $this->get('/shop/money')->assertInertia(fn (Assert $page) => $page->where('boxes', [$box])->where('draws.0.from_box', false)->where('draws.1.from_box', true));
        $this->get('/shop/expenses')->assertInertia(fn (Assert $page) => $page->where('boxes', [$box])->where('records.data.0.cash_entry_id', fn (?int $entry) => $entry !== null));
        $entries = DB::table('cash_entries')->count();

        $this->act('money/owner/'.$draw, ['reason' => 'Put it back'])->assertConflict()->assertJsonPath('message', 'pay.choose_box');
        $this->act('expenses/'.$expense, ['reason' => 'Wrong'])->assertConflict()->assertJsonPath('message', 'pay.choose_box');
        $this->assertDatabaseCount('cash_entries', $entries);
        $this->act('money/owner/'.$draw, ['reason' => 'Put it back', 'session' => $session])->assertConflict()->assertJsonPath('message', 'retail.open_box_first');

        $this->act('money/owner/'.$draw, ['reason' => 'Put it back', 'session' => $theirs])->assertOk();
        $this->act('expenses/'.$expense, ['reason' => 'Wrong', 'session' => $theirs])->assertOk();
        $this->act('money/owner/'.$bank, ['reason' => 'Put it back'])->assertOk();

        $this->assertDatabaseHas('cash_entries', ['session_id' => $theirs, 'kind' => 'owner.reversal', 'amount_minor' => 4000]);
        $this->assertDatabaseHas('cash_entries', ['session_id' => $theirs, 'kind' => 'expense.reversal', 'amount_minor' => 1000]);
        $this->assertSame(15000, (int) DB::table('cash_entries')->where('session_id', $theirs)->sum('amount_minor'));
    }

    public function test_the_closing_sum_shows_where_the_money_went_and_adds_up(): void
    {
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $session = $this->open($owner, $owner);
        $sale = $this->pay($session, $item, 'cash', '2');
        $this->pay($session, $item, 'telebirr');
        $this->pay($session, $item, 'bank');
        $this->act('sales/drawer/cash.in', ['session' => $session, 'amount' => '50', 'reason' => 'Change'])->assertOk();
        $line = DB::table('sale_lines')->where('sale_id', $sale)->value('id');
        $return = $this->act('returns/request/'.$sale, ['session' => $session, 'reason' => 'Back', 'evidence' => 'Seen', 'items' => [['line' => $line, 'quantity' => '1', 'disposition' => 'resellable']]])->json('id');
        $this->act('returns/approve/'.$return, ['version' => 1])->assertOk();
        $this->act('returns/post/'.$return, ['version' => 1])->assertOk();
        $this->act('expenses', $this->expense('20', 'box'))->assertOk();
        $this->act('money/owner', ['amount' => '30', 'reason' => 'For me', 'source' => 'box'])->assertOk();

        $sum = ['opening' => 10000, 'sales' => 20000, 'added' => 5000, 'refunds' => 10000, 'expenses' => 2000, 'owner' => 3000, 'paid_out' => 0, 'expected' => 20000, 'telebirr' => 10000, 'bank' => 10000];
        $this->get('/shop/sales/cash')->assertInertia(fn (Assert $page) => $page->where('drawers.data.0.sum', $sum));
        $this->act('sales/drawer/cash.close', ['session' => $session, 'amount' => '195'])->assertOk();
        $this->assertDatabaseHas('cash_sessions', ['id' => $session, 'expected_minor' => 20000, 'variance_minor' => -500]);
    }
}
