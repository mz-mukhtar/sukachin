<?php

namespace App\Http\Controllers\Shop;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Services\DaySummary;
use App\Services\InventoryQuery;
use App\Services\OwnerReports;
use App\Services\PhoneMessages;
use App\Support\Exact;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

/** Running low, the switch for messages on this phone, and the evening summary. */
class AlertController extends Controller
{
    public function index(Request $request, InventoryQuery $stock): Response
    {
        $user = $request->user();
        $low = [];
        if (Gate::allows('inventory.view')) {
            $ids = $stock->lowStockIds()->get()->pluck('id');
            $saleable = DB::table('inventory_batch_items')->where('tenant_id', $user->tenant_id)->whereIn('product_id', $ids)->where('stock_status', 'saleable')
                ->groupBy('product_id')->selectRaw('product_id, SUM(qty_remaining_milli) as milli')->pluck('milli', 'product_id');
            $low = Product::query()->whereIn('id', $ids)->orderBy('name')->limit(100)->get()->map(fn (Product $product): array => [
                'id' => $product->id, 'name' => $product->name, 'left' => Exact::quantityText((int) ($saleable[$product->id] ?? 0), $product->unit), 'unit' => $product->unit,
                'addUrl' => Gate::allows('inventory.receive') ? route('shop.products.stock', $product) : null,
            ])->all();
        }

        return Inertia::render('Shop/Alerts', ['low' => $low, 'publicKey' => config('ethionext.push.public_key'), 'isOwner' => $user->role === 'owner',
            'summaryUrl' => $user->role === 'owner' ? route('shop.summary') : null]);
    }

    public function subscribe(Request $request, PhoneMessages $messages): HttpResponse
    {
        $data = $request->validate(['endpoint' => ['required', 'string', 'max:2000'], 'p256dh' => ['required', 'string', 'max:120', 'regex:/\A[A-Za-z0-9_-]+=*\z/'],
            'auth' => ['required', 'string', 'max:40', 'regex:/\A[A-Za-z0-9_-]+=*\z/']]);
        $messages->subscribe($request->user(), $data, (string) $request->cookie('language'), (string) $request->cookie('calendar'));

        return response()->noContent();
    }

    public function unsubscribe(Request $request, PhoneMessages $messages): HttpResponse
    {
        $messages->unsubscribe($request->user(), $request->validate(['endpoint' => ['required', 'string', 'max:2000']])['endpoint']);

        return response()->noContent();
    }

    public function summary(Request $request, DaySummary $summary): Response
    {
        abort_unless($request->user()->role === 'owner', 403);
        $today = CarbonImmutable::now(OwnerReports::ZONE)->toDateString();
        $date = $request->validate(['date' => ['nullable', 'date_format:Y-m-d', 'before_or_equal:'.$today]])['date'] ?? $today;

        return Inertia::render('Shop/DaySummary', ['figures' => $summary->figures($request->user(), $date), 'day' => CarbonImmutable::parse($date, OwnerReports::ZONE)->toIso8601String(),
            'isToday' => $date === $today, 'sendEvening' => (bool) $request->user()->evening_summary]);
    }

    public function setting(Request $request): HttpResponse
    {
        abort_unless($request->user()->role === 'owner', 403);
        $request->user()->forceFill(['evening_summary' => $request->validate(['send' => ['required', 'boolean']])['send']])->save();

        return response()->noContent();
    }
}
