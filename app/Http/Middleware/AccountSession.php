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
            if (! $account || ! $account->is_active
                || (int) $request->session()->get('auth_version', 0) !== $account->session_version) {
                Auth::guard('web')->logout();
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
