<?php

namespace Tests\Concerns;

use App\Models\Product;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;

trait BuildsPayments
{
    use BuildsCashSales;

    /** Posts one sale paid the given way and returns the sale's id. */
    protected function pay(int $session, Product $item, string $method = 'cash', string $quantity = '1'): int
    {
        $cart = ['session' => $session, 'lines' => [['product_id' => $item->id, 'quantity' => $quantity, 'unit' => 'pcs']]];
        $total = $this->postJson('/shop/sales/quote', $cart)->assertOk();

        return $this->postJson('/shop/sales/checkout', $cart + ['token' => $total->json('token'), 'operation_key' => (string) Str::uuid(), 'tender' => $total->json('total'), 'method' => $method])
            ->assertOk()->json('id');
    }

    /** @param array<string, mixed> $data */
    protected function act(string $path, array $data = []): TestResponse
    {
        return $this->postJson('/shop/'.$path, $data + ['operation_key' => (string) Str::uuid()]);
    }

    /** A camera JPEG: larger than the screen and carrying an EXIF block, as phones write it. */
    protected function screenshot(string $colour = 'red'): UploadedFile
    {
        $path = tempnam(sys_get_temp_dir(), 'pay');
        exec(escapeshellarg(config('catalog.image_binary')).' -size 2200x1600 xc:'.escapeshellarg($colour).' '.escapeshellarg('jpg:'.$path), $output, $status);
        $this->assertSame(0, $status);
        $jpeg = file_get_contents($path);
        $exif = hex2bin('ffe100224578696600004d4d002a00000008000101120003000000010006000000000000');
        file_put_contents($path, substr($jpeg, 0, 2).$exif.substr($jpeg, 2));

        return new UploadedFile($path, 'phone.jpg', 'image/jpeg', null, true);
    }

    protected function staff(User $owner, string $role = 'cashier'): User
    {
        return User::factory()->create(['tenant_id' => $owner->tenant_id, 'role' => $role]);
    }
}
