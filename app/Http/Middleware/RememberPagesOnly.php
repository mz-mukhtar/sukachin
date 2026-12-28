<?php

namespace App\Http\Middleware;

use Illuminate\Contracts\Session\Session;
use Illuminate\Http\Request;
use Illuminate\Routing\Route;
use Illuminate\Session\Middleware\StartSession;

/**
 * A refused form goes back to the previous page. Only pages count as one: full loads and visits made inside
 * the app. Photos, downloads and lookups the screen makes on its own are never remembered.
 */
class RememberPagesOnly extends StartSession
{
    /**
     * @param  Session  $session
     */
    protected function storeCurrentUrl(Request $request, $session): void
    {
        if (! $request->isMethod('GET') || ! $request->route() instanceof Route || $request->prefetch() || $request->isPrecognitive()
            || $request->routeIs('shop.products.thumb', 'shop.products.image', 'public.product-image', 'shop.payments.photo', '*.export', '*.template')
            || (! $request->header('X-Inertia') && ($request->ajax() || $request->expectsJson()))) {
            return;
        }

        $session->setPreviousUrl($request->fullUrl());
        if (method_exists($session, 'setPreviousRoute')) {
            $session->setPreviousRoute($request->route()->getName());
        }
    }
}
