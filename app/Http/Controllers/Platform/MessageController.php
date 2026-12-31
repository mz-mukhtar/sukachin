<?php

namespace App\Http\Controllers\Platform;

use App\Http\Controllers\Controller;
use App\Models\Tenant;
use App\Services\AdminMessages;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

/** Write to shop owners: all of them, a group or one shop, with a look before it goes. */
class MessageController extends Controller
{
    public function create(Request $request, AdminMessages $messages): Response
    {
        Gate::authorize('viewAny', Tenant::class);
        $counts = [];
        foreach (['all', 'free', 'ending'] as $audience) {
            $counts[$audience] = $messages->owners($messages->shops($audience))->count();
        }

        return Inertia::render('Platform/Write', ['counts' => $counts, 'shops' => Tenant::query()->orderBy('name')->get(['id', 'name'])->map->only(['id', 'name'])->values(),
            'shop' => $request->integer('shop') ?: null, 'action' => route('platform.write.store'),
            'sent' => DB::table('admin_messages')->orderByDesc('id')->limit(20)->get(['id', 'title', 'created_at'])
                ->map(fn (object $row): array => ['id' => $row->id, 'title' => $row->title, 'at' => CarbonImmutable::parse($row->created_at, 'UTC')->toIso8601String(), 'url' => route('platform.write.show', $row->id)])]);
    }

    public function store(Request $request, AdminMessages $messages): RedirectResponse
    {
        Gate::authorize('viewAny', Tenant::class);
        $data = $request->validate(['audience' => ['required', 'in:'.implode(',', AdminMessages::AUDIENCES)], 'tenant_id' => ['required_if:audience,one', 'nullable', 'integer'],
            'title' => ['required', 'string', 'max:150'], 'body' => ['required', 'string', 'max:2000'], 'by_email' => ['required', 'boolean'], 'by_phone' => ['required', 'boolean'],
            'current_password' => ['required', 'string', 'current_password:web']]);
        $id = $messages->send($request->user(), ['tenant_id' => isset($data['tenant_id']) ? (int) $data['tenant_id'] : null, 'by_email' => (bool) $data['by_email'], 'by_phone' => (bool) $data['by_phone']] + $data);

        return redirect()->route('platform.write.show', $id);
    }

    public function show(int $message): Response
    {
        Gate::authorize('viewAny', Tenant::class);
        $record = DB::table('admin_messages')->find($message) ?? abort(404);
        $rows = DB::table('admin_message_deliveries as d')->join('tenants as t', 't.id', '=', 'd.tenant_id')->join('users as u', 'u.id', '=', 'd.user_id')
            ->where('d.message_id', $message)->orderBy('t.name')->orderBy('d.id')->get(['d.channel', 'd.status', 't.id as shop_id', 't.name as shop', 'u.name as owner', 'u.phone']);

        return Inertia::render('Platform/Sent', ['message' => ['id' => $record->id, 'title' => $record->title, 'body' => $record->body, 'at' => CarbonImmutable::parse($record->created_at, 'UTC')->toIso8601String()],
            'totals' => ['sent' => $rows->where('status', 'sent')->count(), 'waiting' => $rows->whereIn('status', ['waiting', 'sending'])->count()],
            'missed' => $rows->whereIn('status', ['failed', 'no_phone'])->map(fn (object $row): array => ['shop' => $row->shop, 'owner' => $row->owner, 'phone' => $row->phone, 'channel' => $row->channel, 'status' => $row->status,
                'url' => route('platform.shops.show', $row->shop_id)])->values(),
            'againUrl' => route('platform.write.again', $message), 'backUrl' => route('platform.write')]);
    }

    public function again(Request $request, int $message, AdminMessages $messages): RedirectResponse
    {
        Gate::authorize('viewAny', Tenant::class);
        $messages->again($request->user(), $message);

        return redirect()->route('platform.write.show', $message);
    }
}
