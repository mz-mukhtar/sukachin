<?php

namespace App\Services;

use App\Models\Sale;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * How sales were paid, and the checking of telebirr and bank money. Nothing here talks to telebirr or a
 * bank: a person looks at their own account and answers. Photos are private and are never deleted.
 */
class PaymentService
{
    public const METHODS = ['cash', 'telebirr', 'bank'];

    public const OUTCOMES = ['late', 'paid', 'returned', 'lost'];

    /** Roles an owner may name to check payments. */
    public const CHECKER_ROLES = ['manager', 'cashier', 'storekeeper', 'accountant'];

    public function __construct(private RetailLedger $ledger, private ProductMedia $images, private CustomerReturns $returns, private ActivityLog $activity) {}

    /** A sale without a payment row is from before there was a choice: it was cash. */
    public function methodOf(int $saleId): string
    {
        return $this->ledger->table('sale_payments')->where('sale_id', $saleId)->value('method') ?? 'cash';
    }

    /** @return list<int> the staff the owner lets check payments */
    public function checkers(): array
    {
        return app(StaffRights::class)->named('payments.check');
    }

    public function canCheck(User $actor, ?Sale $sale = null): bool
    {
        if (! $this->ledger->access->allows($actor, 'payments.check', null, true)) {
            return false;
        }

        // The owner may check anything. Staff never answer for a sale they made themselves.
        return $sale === null || $actor->role === 'owner' || (int) $sale->getAttribute('user_id') !== (int) $actor->id;
    }

    /** @param list<mixed> $staff */
    public function saveCheckers(User $actor, string $key, array $staff): array
    {
        $staff = array_values(array_unique(array_map('intval', $staff)));
        sort($staff);

        return $this->ledger->run($actor, 'payments.checkers', $key, $staff, fn (User $user) => abort_unless($this->ledger->access->allows($user, 'shop.settings.update'), 403), function (User $user, Tenant $tenant) use ($staff): int {
            abort_unless($this->ledger->table('users')->whereIn('id', $staff)->where('is_active', true)->whereNotNull('email_verified_at')->whereIn('role', self::CHECKER_ROLES)->count() === count($staff), 422, 'retail.invalid');
            $previous = $this->checkers();
            $id = DB::table('payment_checkers')->insertGetId(['tenant_id' => $tenant->id, 'actor_id' => $user->id, 'staff' => json_encode($staff), 'changed_at' => now('UTC')]);
            app(StaffRights::class)->name('payments.check', self::CHECKER_ROLES, $staff);
            $this->activity->record($user, (int) $tenant->id, 'payments.checkers_changed', ['old' => $previous, 'new' => $staff], 'payment_checkers', $id);

            return $id;
        });
    }

    /** Whether this person may still put a photo on this sale. */
    public function canAddPhoto(User $actor, Sale $sale): bool
    {
        $payment = $this->ledger->table('sale_payments')->where('sale_id', $sale->id)->first(['method']);
        if (! $payment || $payment->method === 'cash') {
            return false;
        }
        // Whoever checks may add a photo, except that staff treat their own sale as any seller does.
        if ($this->canCheck($actor, $sale)) {
            return true;
        }

        // The seller may add or retake it only while nobody has answered for the money.
        return (int) $sale->getAttribute('user_id') === (int) $actor->id && $this->ledger->access->allows($actor, 'sales.create')
            && ! $this->ledger->table('payment_events')->where('sale_id', $sale->id)->exists();
    }

    public function addPhoto(User $actor, Sale $sale, string $key, UploadedFile $file): array
    {
        abort_unless($this->canAddPhoto($actor, $sale), 403);
        // Re-encoded on the server, which also drops the location and other data the camera wrote.
        $bytes = $this->images->sanitize($file, 'jpeg');
        $meaning = [$sale->id, hash_file('sha256', $file->getRealPath())];

        return $this->ledger->run($actor, 'payment.photo', $key, $meaning, fn (User $user) => abort_unless($this->canAddPhoto($user, $sale), 403), function (User $user, Tenant $tenant) use ($sale, $bytes): int {
            $path = 'tenants/'.$tenant->id.'/payments/'.Str::uuid().'.jpg';
            abort_unless(Storage::disk('local')->put($path, $bytes), 500);

            return DB::table('payment_photos')->insertGetId(['tenant_id' => $tenant->id, 'sale_id' => $sale->id, 'actor_id' => $user->id, 'path' => $path, 'sha256' => hash('sha256', $bytes), 'created_at' => now('UTC')]);
        });
    }

    public function photoPath(int $saleId): ?string
    {
        return $this->ledger->table('payment_photos')->where('sale_id', $saleId)->latest('id')->value('path');
    }

    /** "Yes, it arrived" or "No, a problem". */
    public function mark(User $actor, Sale $sale, string $key, string $answer): array
    {
        $result = $this->ledger->run($actor, 'payment.check', $key, [$sale->id, $answer], fn (User $user) => abort_unless($this->canCheck($user, $sale), 403), function (User $user, Tenant $tenant, int $operation) use ($sale, $answer): int {
            $payment = $this->payment($sale, 'unchecked');
            $this->ledger->table('sale_payments')->where('id', $payment->id)->update(['status' => $answer, 'checked_by' => $user->id, 'checked_at' => now('UTC')]);
            $this->event($user, $tenant, $operation, $payment, $answer);

            return (int) $payment->id;
        });
        if ($answer === 'problem' && ! $result['replay']) {
            $payment = $this->ledger->table('sale_payments')->where('sale_id', $sale->id)->first(['amount_minor', 'method']);
            app(PhoneMessages::class)->tell((int) $sale->tenant_id, 'payments.check', 'problem', ['amount_minor' => (int) $payment->amount_minor, 'method' => $payment->method], '/shop/payments/'.$sale->id);
        }

        return $result;
    }

    /**
     * How a problem ended: it came late, they paid again, the goods came back, or the money is lost.
     *
     * @param  array{method?: ?string, session?: ?int, damaged?: bool}  $data
     */
    public function resolve(User $actor, Sale $sale, string $key, string $outcome, array $data): array
    {
        $method = $outcome === 'paid' ? ($data['method'] ?? null) : null;
        $session = isset($data['session']) ? (int) $data['session'] : null;
        $damaged = (bool) ($data['damaged'] ?? false);
        abort_if($outcome === 'paid' && ! in_array($method, self::METHODS, true), 422, 'retail.invalid');
        $authorize = function (User $user) use ($sale, $outcome): void {
            abort_unless($this->canCheck($user, $sale) && ($outcome !== 'lost' || $user->role === 'owner'), 403);
        };

        return $this->ledger->run($actor, 'payment.resolve', $key, [$sale->id, $outcome, $method, $session, $damaged], $authorize, function (User $user, Tenant $tenant, int $operation) use ($sale, $outcome, $method, $session, $damaged): int {
            $payment = $this->payment($sale, 'problem');
            $change = ['resolved_by' => $user->id, 'resolved_at' => now('UTC')];
            $return = null;
            if ($outcome === 'late') {
                $change += ['status' => 'arrived', 'outcome' => 'late'];
            } elseif ($outcome === 'returned') {
                $return = $this->returns->takeBack($user, (int) $sale->id, $operation, $damaged);
                $change += ['status' => 'closed', 'outcome' => 'returned'];
            } elseif ($outcome === 'lost') {
                $change += ['status' => 'closed', 'outcome' => 'lost'];
            } elseif ($method === 'cash') {
                // The money is now in a box that is open today; a counted day is never changed.
                $box = $this->ledger->openBox($user, $session, true);
                $entry = $this->ledger->entry($user, $box, $operation, 'sale', (int) $payment->amount_minor);
                DB::table('cash_payments')->insert(['tenant_id' => $tenant->id, 'sale_id' => $sale->id, 'cash_entry_id' => $entry, 'tender_minor' => $payment->amount_minor, 'change_minor' => 0, 'retained_minor' => $payment->amount_minor]);
                $change += ['status' => 'arrived', 'outcome' => 'paid_again', 'method' => 'cash'];
            } else {
                // A new telebirr or bank payment, to be checked like any other.
                $change += ['status' => 'unchecked', 'outcome' => 'paid_again', 'method' => $method, 'checked_by' => null, 'checked_at' => null];
            }
            $this->ledger->table('sale_payments')->where('id', $payment->id)->update($change);
            $this->event($user, $tenant, $operation, $payment, $outcome, $return);
            $this->activity->record($user, (int) $tenant->id, 'payment.problem_ended', ['outcome' => $outcome, 'method' => $method, 'amount_minor' => (int) $payment->amount_minor], 'sale', (int) $sale->id);

            return (int) $payment->id;
        });
    }

    /** Money already handed back to the customer for this sale. */
    public function givenBack(int $saleId): int
    {
        return (int) $this->ledger->table('customer_returns')->where('sale_id', $saleId)->where('status', 'posted')
            ->where(fn ($query) => $query->whereNull('money_returned')->orWhere('money_returned', true))->sum('refund_minor');
    }

    /** Whether this answer is one the owner may take back: "Arrived" or "Money lost". */
    public function answered(?object $payment): bool
    {
        return $payment && $payment->method !== 'cash' && ($payment->status === 'arrived' || ($payment->status === 'closed' && $payment->outcome === 'lost'));
    }

    /**
     * Only the owner: a wrong "Arrived" or "Money lost" goes back to the check list. The answer and its
     * undoing both stay in the history. Refused once money was given back, which rested on that answer.
     */
    public function undo(User $actor, Sale $sale, string $key): array
    {
        $authorize = fn (User $user) => abort_unless($user->role === 'owner' && $this->canCheck($user, $sale), 403);

        return $this->ledger->run($actor, 'payment.undo', $key, [$sale->id], $authorize, function (User $user, Tenant $tenant, int $operation) use ($sale): int {
            $payment = $this->ledger->table('sale_payments')->where('sale_id', $sale->id)->lockForUpdate()->first();
            abort_unless($this->answered($payment), 409, 'retail.state');
            abort_if($this->givenBack((int) $sale->id) > 0, 409, 'pay.undo_given_back');
            $event = $payment->outcome === 'lost' ? 'undo_lost' : 'undo_arrived';
            $this->ledger->table('sale_payments')->where('id', $payment->id)->update(['status' => 'unchecked', 'outcome' => null, 'checked_by' => null, 'checked_at' => null, 'resolved_by' => null, 'resolved_at' => null]);
            $this->event($user, $tenant, $operation, $payment, $event);
            $this->activity->record($user, (int) $tenant->id, 'payment.answer_undone', ['was' => $payment->outcome ?? 'arrived', 'amount_minor' => (int) $payment->amount_minor], 'sale', (int) $sale->id);

            return (int) $payment->id;
        });
    }

    /** The payment of a sale, locked, and only in the state the action expects. */
    private function payment(Sale $sale, string $status): object
    {
        $payment = $this->ledger->table('sale_payments')->where('sale_id', $sale->id)->lockForUpdate()->first();
        abort_unless($payment && $payment->method !== 'cash' && $payment->status === $status, 409, 'retail.state');

        return $payment;
    }

    private function event(User $user, Tenant $tenant, int $operation, object $payment, string $event, ?int $return = null): void
    {
        DB::table('payment_events')->insert(['tenant_id' => $tenant->id, 'sale_id' => $payment->sale_id, 'operation_id' => $operation, 'actor_id' => $user->id,
            'event' => $event, 'method' => $payment->method, 'amount_minor' => $payment->amount_minor, 'return_id' => $return, 'created_at' => now('UTC')]);
    }
}
