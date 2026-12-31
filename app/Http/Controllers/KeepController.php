<?php

namespace App\Http\Controllers;

use App\Services\Keeps;
use App\Services\PublicDirectoryQuery;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/** A buyer's side of "Keep it for me". No account: the page for a keep opens with its secret. */
class KeepController extends Controller
{
    private const DEVICE = 'keep_device';

    public function create(Request $request, PublicDirectoryQuery $directory, int $shop, int $item): Response
    {
        $data = $directory->profile($shop, $item) ?? abort(404);
        if (! $request->cookie(self::DEVICE)) {
            cookie()->queue(self::DEVICE, (string) Str::uuid(), 60 * 24 * 365);
        }

        return Inertia::render('Public/Keep', ['shop' => $data['shop'], 'product' => $data['product'], 'hours' => Keeps::HOURS, 'most' => Keeps::MAX_PIECES,
            'action' => route('public.keep.store', [$shop, $item])]);
    }

    public function store(Request $request, PublicDirectoryQuery $directory, Keeps $keeps, int $shop, int $item): RedirectResponse
    {
        $data = $request->validate(['name' => ['required', 'string', 'max:80'], 'phone' => ['required', 'string', 'max:40'], 'quantity' => ['required', 'string', 'max:8']], ['*' => 'adminui.invalid_input']);
        $profile = $directory->profile($shop, $item) ?? abort(404);
        $product = $profile['product'];
        if ($product['availability'] !== 'in_stock' || $product['price'] === null) {
            throw ValidationException::withMessages(['quantity' => $product['availability'] === 'kept' ? 'keep.taken' : 'keep.not_available']);
        }
        if (($profile['shop']['open']['open'] ?? true) === false) {
            throw ValidationException::withMessages(['quantity' => 'keep.closed']);
        }
        $token = $keeps->create($shop, $product, $data, (string) ($request->cookie(self::DEVICE) ?: $request->ip()));

        return redirect()->route('public.kept', $token);
    }

    public function show(Keeps $keeps, string $token): Response
    {
        return Inertia::render('Public/Kept', ['keep' => $keeps->forBuyer($token) ?? abort(404), 'token' => $token, 'cancelUrl' => route('public.kept.cancel', $token)]);
    }

    public function cancel(Keeps $keeps, string $token): RedirectResponse
    {
        $keeps->cancel($token);

        return redirect()->route('public.kept', $token);
    }
}
