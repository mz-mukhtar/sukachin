<?php

namespace App\Http\Controllers;

use App\Services\ShopRequests;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/** About, contact, privacy, and the form that asks for a shop. */
class PublicPageController extends Controller
{
    public function about(): Response
    {
        return Inertia::render('Public/About');
    }

    /** No price is written anywhere: a shop owner who wants Sukachin talks to us. */
    public function contact(): Response
    {
        return Inertia::render('Public/Contact', ['help' => config('ethionext.help_phone')]);
    }

    public function privacy(): Response
    {
        return Inertia::render('Public/Privacy', ['help' => config('ethionext.help_phone')]);
    }

    public function apply(): Response
    {
        return Inertia::render('Public/Apply');
    }

    public function request(Request $request, ShopRequests $requests): RedirectResponse
    {
        // A box no person sees. Programs that fill every box give themselves away.
        if (filled($request->input('website'))) {
            return redirect()->route('public.apply')->with('status', 'apply.sent');
        }
        $data = $request->validate(['name' => ['required', 'string', 'max:150'], 'phone' => ['required', 'string', 'max:40'], 'shop_name' => ['required', 'string', 'max:150'],
            'place' => ['required', 'string', 'max:200'], 'email' => ['nullable', 'email:filter', 'max:254']],
            ['*' => 'adminui.invalid_input']);
        $requests->submit($data + ['email' => null], (string) $request->ip());

        return redirect()->route('public.apply')->with('status', 'apply.sent');
    }
}
