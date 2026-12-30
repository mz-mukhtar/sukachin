<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** With OFFLINE_SELLING off, the offline pages and addresses are not there at all. */
class RequireOfflineSelling
{
    public function handle(Request $request, Closure $next): Response
    {
        abort_unless(config('ethionext.offline_selling'), 404);

        return $next($request);
    }
}
