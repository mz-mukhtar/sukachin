<?php

namespace App\Http\Middleware;

use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

class AccountSession
{
    public function handle(Request $request, Closure $next): Response
    {
        if ($actor = $request->user()) {
            $account = User::query()->find($actor->getKey());
            // Signed in again by the "my own phone" cookie, which a password change, "sign out other phones" or
            // turning the account off makes useless.
            if ($account && Auth::guard('web')->viaRemember() && ! $request->session()->has('auth_version')) {
                $request->session()->put('auth_version', $account->session_version);
            }
            if (! $account || ! $account->is_active
                || (int) $request->session()->get('auth_version', 0) !== $account->session_version) {
                Auth::guard('web')->logoutCurrentDevice();
                $request->session()->invalidate();
                $request->session()->regenerateToken();
                if ($request->expectsJson()) {
                    abort(401);
                }

                return redirect()->route('login')->withErrors(['email' => 'authui.session_expired']);
            }
            Auth::guard('web')->setUser($account);
        }
        $response = $next($request);
        if ($request->is('account*', 'platform', 'platform/*', 'shop*', 'invitation', 'login', 'logout', 'forgot-password', 'reset-password')) {
            // Product thumbnails are the one exception: the phone keeps its own copy, so it downloads each photo once.
            if (! ($request->routeIs('shop.products.thumb') && $response->isSuccessful())) {
                $response->headers->set('Cache-Control', 'no-store, private');
            }
            // Signed-in shop and platform pages tell this site which page a form came from. Pages whose address
            // could carry a token, and everything signed out, send nothing.
            $response->headers->set('Referrer-Policy', $request->user() && $request->is('shop*', 'platform', 'platform/*') ? 'same-origin' : 'no-referrer');
        }

        return $response;
    }
}
