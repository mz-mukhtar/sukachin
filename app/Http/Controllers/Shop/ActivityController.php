<?php

namespace App\Http\Controllers\Shop;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\ActivityFeed;
use App\Support\TenantContext;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

/** "Who did what", for the owner only. There is nothing to edit or delete here: the screen only reads. */
class ActivityController extends Controller
{
    public function index(Request $request, ActivityFeed $feed, TenantContext $context): Response
    {
        Gate::authorize('activity.view');
        $data = $request->validate(['person' => ['nullable', 'integer', 'min:1'], 'at' => ['nullable', 'date_format:Y-m-d H:i:s.u'], 'key' => ['nullable', 'required_with:at', 'string', 'max:40']]);
        $people = User::query()->where('tenant_id', $context->requireId())->where('role', '!=', 'super_admin')->orderBy('name')->get(['id', 'name'])->map->only(['id', 'name']);
        $person = isset($data['person']) ? (int) $data['person'] : null;
        abort_if($person !== null && ! $people->contains('id', $person), 404);

        return Inertia::render('Shop/Activity', $feed->page($person, isset($data['at']) ? [$data['at'], $data['key']] : null)
            + ['people' => $people->values(), 'person' => $person, 'me' => $request->user()->id]);
    }
}
