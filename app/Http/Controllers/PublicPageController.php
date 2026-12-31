<?php

namespace App\Http\Controllers;

use App\Models\SubscriptionPlan;
use App\Services\ShopRequests;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/** About, prices, privacy, and the form that asks for a shop. */
class PublicPageController extends Controller
{
    public function about(): Response
    {
        return Inertia::render('Public/About');
    }

    public function prices(): Response
    {
        return Inertia::render('Public/Prices', ['plans' => SubscriptionPlan::offered()->map(fn (SubscriptionPlan $plan): array => [
            'slug' => $plan->slug, 'name' => $plan->name, 'price' => (int) $plan->price_monthly, 'people' => $plan->max_users, 'products' => $plan->max_products,
        ])->all()]);
    }

    public function privacy(): Response
    {
        return Inertia::render('Public/Privacy', ['help' => config('ethionext.help_phone')]);
    }

    public function apply(Request $request): Response
    {
        return Inertia::render('Public/Apply', ['plan' => $request->query('plan') === 'premium' ? 'premium' : 'basic']);
    }

    public function request(Request $request, ShopRequests $requests): RedirectResponse
    {
        // A box no person sees. Programs that fill every box give themselves away.
        if (filled($request->input('website'))) {
            return redirect()->route('public.apply')->with('status', 'apply.sent');
        }
        $data = $request->validate(['name' => ['required', 'string', 'max:150'], 'phone' => ['required', 'string', 'max:40'], 'shop_name' => ['required', 'string', 'max:150'],
            'place' => ['required', 'string', 'max:200'], 'plan' => ['required', 'in:basic,premium'], 'email' => ['nullable', 'email:filter', 'max:254']],
            ['*' => 'adminui.invalid_input']);
        $requests->submit($data + ['email' => null], (string) $request->ip());

        return redirect()->route('public.apply')->with('status', 'apply.sent');
    }
}
