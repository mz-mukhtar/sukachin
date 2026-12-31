<?php

namespace App\Http\Middleware;

use App\Support\Capabilities;
use Closure;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

/** Someone who may do this, but whose plan has ended, is told to pay rather than shown a bare "forbidden". */
class ShowPlanEnded
{
    public function __construct(private Capabilities $access) {}

    public function handle(Request $request, Closure $next, string $capability): Response
    {
        if (! $this->access->stoppedByEndedPlan($request->user(), $capability)) {
            return $next($request);
        }
        // A form left open in the app is sent on to the screen. Either way nothing is saved.
        if (! $request->isMethod('GET') && $request->inertia()) {
            return to_route('shop.products.create', status: 303);
        }

        return Inertia::render('Shop/PlanEnded')->toResponse($request)->setStatusCode(403);
    }
}
