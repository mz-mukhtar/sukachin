<?php

namespace App\Services;

use App\Mail\PlanEndingMail;
use App\Models\Tenant;
use App\Models\User;
use App\Support\Exact;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Throwable;

/** What the timed job does every minute. Each task only picks up what is still waiting, so a missed minute is made up. */
class ShopTasks
{
    /** Buyers' names and numbers are removed this long after their keep ended. */
    private const KEEP_NAMES_DAYS = 90;

    public function __construct(private PhoneMessages $messages, private DaySummary $summary, private ShopBilling $billing, private AdminMessages $admin) {}

    public function run(): void
    {
        foreach ([$this->runningLow(...), $this->summary->sendDue(...), $this->warnBeforeTheEnd(...), $this->archiveOldPhotos(...), $this->forgetOldBuyers(...), $this->admin->sendWaiting(...), fn () => $this->messages->sendWaiting()] as $task) {
            try {
                $task();
            } catch (Throwable $exception) {
                // One task that fails must not stop the others.
                report($exception);
            }
        }
    }

    /** One message when a product first drops to its number, and another only after it has been restocked and drops again. */
    public function runningLow(): void
    {
        $saleable = "COALESCE((SELECT SUM(item.qty_remaining_milli) FROM inventory_batch_items AS item
            INNER JOIN inventory_batches AS batch ON batch.id = item.batch_id AND batch.tenant_id = item.tenant_id
            WHERE item.product_id = products.id AND item.tenant_id = products.tenant_id AND item.stock_status = 'saleable'
                AND batch.posting_status = 'posted' AND batch.available_at IS NOT NULL), 0)";
        DB::table('products')->whereNotNull('low_alerted_at')->whereRaw($saleable.' > COALESCE(low_stock_threshold_milli, -1)')->update(['low_alerted_at' => null]);
        $low = DB::table('products')->whereNull('low_alerted_at')->whereNull('archived_at')->whereNotNull('low_stock_threshold_milli')
            ->whereRaw($saleable.' <= low_stock_threshold_milli')
            // A product that never had stock has not run low.
            ->whereExists(fn ($moved) => $moved->selectRaw('1')->from('stock_movements')->whereColumn('stock_movements.product_id', 'products.id'))
            ->orderBy('id')->limit(200)->selectRaw('id, tenant_id, name, unit, '.$saleable.' as saleable')->get();
        foreach ($low as $product) {
            DB::table('products')->where('id', $product->id)->update(['low_alerted_at' => now()]);
            $left = Exact::quantityText((int) $product->saleable, $product->unit).($product->unit === 'kg' ? ' kg' : '');
            $this->messages->queue($this->messages->people((int) $product->tenant_id), 'low', ['name' => $product->name, 'left' => $left], '/shop/alerts');
        }
    }

    /** Seven days before a free month or plan ends: a phone message and an email, in the daytime. */
    public function warnBeforeTheEnd(): void
    {
        $hour = CarbonImmutable::now(OwnerReports::ZONE)->hour;
        if ($hour < 8 || $hour >= 20) {
            return;
        }
        $shops = Tenant::query()->where('assignment_ends_at', '>', now())->where('assignment_ends_at', '<=', now()->addDays(7))
            ->where(fn ($query) => $query->whereNull('warned_ends_at')->orWhereColumn('warned_ends_at', '!=', 'assignment_ends_at'))->limit(50)->get();
        foreach ($shops as $shop) {
            DB::table('tenants')->where('id', $shop->id)->update(['warned_ends_at' => $shop->getRawOriginal('assignment_ends_at')]);
            $free = $this->billing->inFreeMonth($shop);
            $owners = User::query()->where('tenant_id', $shop->id)->where('role', 'owner')->where('is_active', true)->get();
            $this->messages->queue($owners->pluck('id')->all(), 'ending', ['ends' => $shop->assignment_ends_at->toIso8601String(), 'free' => $free], '/shop');
            foreach ($owners as $owner) {
                try {
                    Mail::to($owner->email)->send(new PlanEndingMail($owner->name, $shop->name, $shop->assignment_ends_at, $free));
                } catch (Throwable $exception) {
                    Log::warning('Plan ending email failed.', ['exception_class' => $exception::class]);
                }
            }
        }
    }

    /** Payment photos older than a year move to the archive. None is deleted, and the same people can open them. */
    public function archiveOldPhotos(): void
    {
        $disk = Storage::disk('local');
        foreach (DB::table('payment_photos')->whereNull('archived_at')->where('created_at', '<', now()->subYear())->orderBy('id')->limit(100)->get() as $photo) {
            $archive = 'tenants/'.$photo->tenant_id.'/archive/payments/'.basename($photo->path);
            // Already there when an earlier run was stopped half way.
            if ($disk->exists($photo->path) && ! $disk->move($photo->path, $archive)) {
                continue;
            }
            if ($disk->exists($archive)) {
                DB::table('payment_photos')->where('id', $photo->id)->update(['path' => $archive, 'archived_at' => now()]);
            }
        }
    }

    public function forgetOldBuyers(): void
    {
        $before = now()->subDays(self::KEEP_NAMES_DAYS);
        DB::table('keeps')->whereNotNull('name')->where(fn ($query) => $query->where('ended_at', '<', $before)->orWhere(fn ($ran) => $ran->whereNull('ended_at')->where('expires_at', '<', $before)))
            ->update(['name' => null, 'phone' => null]);
    }
}
