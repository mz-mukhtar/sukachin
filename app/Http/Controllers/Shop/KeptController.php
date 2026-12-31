<?php

namespace App\Http\Controllers\Shop;

use App\Http\Controllers\Controller;
use App\Services\Keeps;
use App\Support\TenantContext;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

/** "Kept for buyers": whoever can sell sees who each item is for, sells it, or puts it back on the shelf. */
class KeptController extends Controller
{
    public function index(Keeps $keeps, TenantContext $context): Response
    {
        Gate::authorize('sales.create');

        return Inertia::render('Shop/Kept', ['items' => $keeps->list($context->requireId())]);
    }

    public function putBack(Request $request, int $keep, Keeps $keeps): RedirectResponse
    {
        Gate::authorize('sales.create');
        $keeps->putBack($request->user(), $keep);

        return redirect()->route('shop.kept.index')->with('status', 'keep.put_back_done');
    }
}
