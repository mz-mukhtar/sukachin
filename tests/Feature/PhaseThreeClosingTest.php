<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Concerns\BuildsCashSales;
use Tests\TestCase;

class PhaseThreeClosingTest extends TestCase
{
    use BuildsCashSales, RefreshDatabase;

    /** @return array<string, array{string, string, array<string, mixed>, string}> the page, where its form posts, bad input, and the error */
    public static function forms(): array
    {
        return [
            'a duplicate category name' => ['/shop/categories', '/shop/categories', ['name' => 'Drinks'], 'name'],
            'a supplier with a bad email' => ['/shop/suppliers', '/shop/suppliers', ['name' => 'Supplier', 'email' => 'not an address'], 'email'],
            'a stock count of nothing' => ['/shop/stock-counts', '/shop/stock-counts', ['products' => []], 'products'],
            'a CSV import without a usable file' => ['/shop/catalog-imports', '/shop/catalog-imports/preview', [], 'file'],
        ];
    }

    #[DataProvider('forms')]
    public function test_a_refused_form_returns_to_its_page_after_photos_have_loaded(string $page, string $action, array $input, string $field): void
    {
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $this->loginAs($owner);
        $this->post('/shop/categories', ['name' => 'Drinks'])->assertSessionHasNoErrors();
        if ($field === 'file') {
            $input = ['file' => UploadedFile::fake()->create('too-big.csv', 4096, 'text/csv')];
        }

        $this->get($page)->assertOk();
        // What a browser does on any page with photos: plain requests that are not pages.
        $this->get('/shop/products/'.$item->id.'/thumb');
        $this->get('/shop/products/'.$item->id.'/image');

        $this->withHeaders(['X-Inertia' => 'true', 'X-Requested-With' => 'XMLHttpRequest'])->post($action, $input)
            ->assertRedirect($page)->assertSessionHasErrors($field);
    }

    public function test_a_refused_form_returns_to_a_page_reached_without_reloading_even_with_no_referrer(): void
    {
        // Someone who signed in keeps the login page's policy until the next full load, so no address is sent.
        $owner = User::factory()->owner()->create();
        $this->loginAs($owner);
        $this->post('/shop/categories', ['name' => 'Drinks']);
        $this->get('/shop')->assertOk();
        $inertia = ['X-Inertia' => 'true', 'X-Requested-With' => 'XMLHttpRequest', 'X-Inertia-Version' => (string) Inertia::getVersion()];

        $this->get('/shop/categories', $inertia)->assertOk();
        $this->post('/shop/categories', ['name' => 'Drinks'], $inertia)->assertRedirect('/shop/categories')->assertSessionHasErrors('name');
    }

    public function test_requests_that_are_not_pages_are_never_remembered_as_the_previous_page(): void
    {
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $this->open($owner, $owner);
        $this->get('/shop/sales')->assertOk();
        $page = url('/shop/sales');

        foreach (['/shop/products/'.$item->id.'/thumb', '/shop/products/'.$item->id.'/image', '/media/products/'.$item->id] as $photo) {
            $this->get($photo);
            $this->assertSame($page, session()->previousUrl(), $photo);
        }
        $this->get('/shop/sales/scan?code=nothing', ['Accept' => 'application/json']);
        $this->assertSame($page, session()->previousUrl(), 'a lookup the screen makes');
    }

    public function test_pages_send_their_address_only_to_this_site_and_token_pages_send_none(): void
    {
        $this->get('/reset-password')->assertHeader('Referrer-Policy', 'no-referrer');
        $this->get('/invitation')->assertHeader('Referrer-Policy', 'no-referrer');
        $this->get('/login')->assertHeader('Referrer-Policy', 'no-referrer');

        $this->loginAs(User::factory()->owner()->create());
        $this->get('/shop')->assertHeader('Referrer-Policy', 'same-origin');
        $this->get('/shop/categories')->assertHeader('Referrer-Policy', 'same-origin');
        $this->get('/account')->assertHeader('Referrer-Policy', 'no-referrer');
        $this->loginAs(User::factory()->superAdmin()->create());
        $this->get('/platform')->assertHeader('Referrer-Policy', 'same-origin');
    }

    public function test_a_wrong_past_sales_search_comes_back_to_the_search_with_a_message(): void
    {
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $this->loginAs($owner);
        $this->get('/shop/sales/history')->assertOk();
        $this->get('/shop/products/'.$item->id.'/thumb');

        foreach (['amount=525+birr' => 'amount', 'amount[]=1' => 'amount', 'date=yesterday' => 'date', 'date[]=1' => 'date'] as $query => $field) {
            $this->get('/shop/sales/history?'.$query)->assertRedirect('/shop/sales/history')->assertSessionHasErrors($field);
        }
    }

    public function test_a_receipt_with_tax_added_carries_the_amounts_before_tax(): void
    {
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        DB::table('tenants')->where('id', $owner->tenant_id)->update(['tax_mode' => 'vat_15', 'tax_inclusive' => false]);
        $sale = $this->sell($this->open($owner, $owner), $item);

        $this->get('/shop/sales/'.$sale)->assertInertia(fn (Assert $page) => $page->where('sale.tax_inclusive', false)
            ->where('sale.subtotal_minor', 10000)->where('sale.tax_amount_minor', 1500)->where('sale.total_minor', 11500)->where('lines.0.net_minor', 10000));
    }

    public function test_only_a_posted_refund_shows_on_the_receipt_and_in_past_sales(): void
    {
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $session = $this->open($owner, $owner);
        $sale = $this->sell($session, $item, '2');
        $line = DB::table('sale_lines')->value('id');
        $refunded = function (int $minor) use ($sale): void {
            $this->get('/shop/sales/'.$sale)->assertInertia(fn (Assert $page) => $page->where('sale.refunded_minor', $minor));
            $this->get('/shop/sales/history')->assertInertia(fn (Assert $page) => $page->where('sales.data.0.refunded_minor', $minor));
        };
        $act = fn (string $path, array $data) => $this->postJson('/shop/returns/'.$path, $data + ['operation_key' => (string) Str::uuid()])->assertOk();
        $data = ['reason' => 'Returned', 'evidence' => 'Seen and sealed', 'session' => $session, 'items' => [['line' => $line, 'quantity' => '1', 'disposition' => 'resellable']]];

        $refunded(0);
        $id = $act('request/'.$sale, $data)->json('id');
        $act('approve/'.$id, ['version' => 1]);
        $refunded(0);
        $act('post/'.$id, ['version' => 1]);
        $refunded(10000);
    }

    public function test_scanning_a_sold_out_item_says_so_and_returns_nothing_to_add(): void
    {
        $owner = User::factory()->owner()->create();
        $item = $this->stock($owner);
        $session = $this->open($owner, $owner);
        $scan = fn () => $this->getJson('/shop/sales/scan?code='.$item->sku);

        $this->sell($session, $item, '4');
        $scan()->assertOk()->assertJsonPath('item.id', $item->id);
        $this->sell($session, $item, '1');
        $scan()->assertUnprocessable()->assertJsonPath('message', 'sell.scan_out_of_stock')->assertJsonMissingPath('item');
    }

    private function sell(int $session, Product $item, string $quantity = '1'): int
    {
        $cart = ['session' => $session, 'lines' => [['product_id' => $item->id, 'quantity' => $quantity, 'unit' => 'pcs']]];
        $token = $this->postJson('/shop/sales/quote', $cart)->assertOk()->json('token');

        return $this->postJson('/shop/sales/checkout', $cart + ['token' => $token, 'operation_key' => (string) Str::uuid(), 'tender' => '600'])->assertOk()->json('id');
    }
}
