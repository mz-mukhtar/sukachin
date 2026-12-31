<?php

namespace App\Http\Controllers\Shop;

use App\Http\Controllers\Controller;
use App\Services\OwnerReports;
use App\Services\PaymentService;
use App\Support\EthiopianCalendar;
use App\Support\TenantContext;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use ZipArchive;

/** Payment photos older than a year: still there, listed by month, and the owner can save copies. */
class OldPhotoController extends Controller
{
    public function __construct(private PaymentService $payments, private TenantContext $context) {}

    public function index(Request $request): Response
    {
        abort_unless($this->payments->canCheck($request->user()), 403);
        $calendar = $request->cookie('calendar') === 'gregorian' ? 'gregorian' : 'ethiopian';
        $months = $this->archived($calendar)->groupBy('month');

        return Inertia::render('Shop/Payments/Old', ['total' => $months->sum(fn (Collection $photos): int => $photos->count()), 'canCopy' => $request->user()->role === 'owner',
            'months' => $months->sortKeysDesc()->map(fn (Collection $photos, string $month): array => ['month' => $month, 'first' => $photos->min('at'), 'count' => $photos->count(),
                'sales' => $photos->take(50)->map(fn (object $photo): array => ['url' => route('shop.payments.show', $photo->sale_id), 'at' => $photo->at])->values()->all(),
                'copies' => $request->user()->role === 'owner' ? route('shop.payments.copies', ['month' => $month, 'calendar' => $calendar]) : null])->values()->all()]);
    }

    public function copies(Request $request, string $month): BinaryFileResponse
    {
        abort_unless($request->user()->role === 'owner', 403);
        $calendar = $request->query('calendar') === 'gregorian' ? 'gregorian' : 'ethiopian';
        $photos = $this->archived($calendar)->where('month', $month);
        abort_if($photos->isEmpty(), 404);
        abort_unless(class_exists(ZipArchive::class), 503);
        $file = tempnam(sys_get_temp_dir(), 'photos');
        $zip = new ZipArchive;
        abort_unless($zip->open($file, ZipArchive::OVERWRITE) === true, 500);
        foreach ($photos as $photo) {
            if (Storage::disk('local')->exists($photo->path)) {
                $zip->addFile(Storage::disk('local')->path($photo->path), CarbonImmutable::parse($photo->at)->format('Y-m-d').'-sale-'.($photo->receipt_no ?? $photo->sale_id).'-'.$photo->id.'.jpg');
            }
        }
        abort_unless($zip->close(), 500);

        return response()->download($file, 'payment-photos-'.$month.'.zip', ['Cache-Control' => 'private, no-store'])->deleteFileAfterSend();
    }

    /** @return Collection<int, object> this shop's archived photos, each with the month it was taken in */
    private function archived(string $calendar): Collection
    {
        return DB::table('payment_photos as p')->join('sales as s', 's.id', '=', 'p.sale_id')->where('p.tenant_id', $this->context->requireId())->whereNotNull('p.archived_at')
            ->orderByDesc('p.id')->get(['p.id', 'p.sale_id', 'p.path', 'p.created_at', 's.receipt_no'])
            ->map(function (object $photo) use ($calendar): object {
                $taken = CarbonImmutable::parse($photo->created_at, 'UTC')->setTimezone(OwnerReports::ZONE);
                [$year, $month] = EthiopianCalendar::fromDate($taken);
                $photo->month = $calendar === 'gregorian' ? $taken->format('Y-m') : sprintf('%04d-%02d', $year, $month);
                $photo->at = $taken->toIso8601String();

                return $photo;
            });
    }
}
