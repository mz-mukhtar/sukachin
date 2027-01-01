<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\OtpPurpose;
use App\Services\AccountPhone;
use App\Services\ActivityLog;
use App\Services\Auth\AccountLinks;
use App\Services\OtpService;
use App\Support\PlanEligibility;
use App\Support\TenantContext;
use App\Support\WorkspaceLanding;
use App\UserRole;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;
use Inertia\Inertia;
use Inertia\Response;

class AccountController extends Controller
{
    public function show(Request $request, PlanEligibility $plans, TenantContext $context): Response
    {
        Inertia::encryptHistory();

        $tenant = $request->user()->tenant;
        $status = match (true) {
            ! $tenant => 'unassigned',
            $tenant->status !== 'active' => $tenant->status,
            ! $plans->valid($tenant, true) => 'plan_blocked',
            $plans->expired($tenant) => 'expired',
            default => 'active',
        };

        $actor = $request->user();
        $role = UserRole::tryFrom((string) $actor->role);
        $canOpen = in_array($status, ['active', 'expired'], true) && $role && $role !== UserRole::SuperAdmin
            && $context->runForUser($actor, fn (): bool => Gate::allows('shop.view'));

        return Inertia::render('Auth/Account', [
            'signInPhone' => $actor->login_phone,
            'shopName' => $tenant?->name,
            'accessStatus' => $status,
            'role' => $actor->role,
            'shopUrl' => $canOpen ? route('shop.home') : null,
        ]);
    }

    public function phone(Request $request, AccountPhone $phones): RedirectResponse
    {
        $data = $request->validate(['phone' => ['required', 'string', 'max:40'], 'current_password' => ['required', 'string', 'current_password:web']],
            ['phone.*' => 'adminui.phone_invalid', 'current_password.*' => 'adminui.password_required']);
        DB::transaction(function () use ($request, $phones, $data): void {
            $user = User::query()->lockForUpdate()->findOrFail($request->user()->id);
            $phones->set($user, $data['phone']);
            $user->save();
        });

        return redirect()->route('account.show')->with('status', 'authui.phone_saved');
    }

    /** The name others in the shop see. The owner can read every change of it under "Who did what". */
    public function name(Request $request, ActivityLog $activity): RedirectResponse
    {
        $name = $request->validate(['name' => ['required', 'string', 'max:150']], ['name.*' => 'adminui.invalid_input'])['name'];
        DB::transaction(function () use ($request, $activity, $name): void {
            $user = User::query()->lockForUpdate()->findOrFail($request->user()->id);
            $old = $user->name;
            if ($old === $name) {
                return;
            }
            $user->forceFill(['name' => $name])->save();
            if ($user->tenant_id !== null) {
                $activity->record($user, (int) $user->tenant_id, 'account.name_changed', ['old' => $old, 'new' => $name], 'account', $user->id);
            }
        });

        return redirect()->route('account.show')->with('status', 'authui.name_saved');
    }

    /** With the present password. Someone who has forgotten it uses the link sent to their email. */
    public function password(Request $request): RedirectResponse
    {
        $data = $request->validate(['current_password' => ['required', 'string', 'current_password:web'], 'password' => ['required', 'string', 'max:128', 'confirmed', Password::min(12)->mixedCase()->numbers()->symbols()]],
            ['current_password.*' => 'adminui.password_required', 'password.*' => 'authui.password_rules']);
        // Saving a new password ends every sign-in, so this phone is signed in again straight away.
        $this->keepThisPhone($request, ['password' => $data['password']]);
        $request->session()->regenerate();
        Inertia::clearHistory();

        return redirect()->route('account.show')->with('status', 'authui.password_updated');
    }

    /** The password can also be changed through a link sent to the account's own email. */
    public function passwordLink(Request $request, AccountLinks $links): RedirectResponse
    {
        $links->sendReset(strtolower((string) $request->user()->email));

        return redirect()->route('account.show')->with('status', 'authui.password_link_sent');
    }

    /** Ends every other sign-in, including "my own phone" elsewhere, and keeps this one. */
    public function signOutOthers(Request $request): RedirectResponse
    {
        $this->keepThisPhone($request, ['session_version' => $request->user()->session_version + 1, 'remember_token' => Str::random(60)]);

        return redirect()->route('account.show')->with('status', 'authui.others_signed_out');
    }

    /** @param array<string, mixed> $changes which, once saved, end every sign-in but this one */
    private function keepThisPhone(Request $request, array $changes): void
    {
        $guard = Auth::guard('web');
        $remembered = $request->cookies->has($guard->getRecallerName());
        $user = $request->user();
        $user->forceFill($changes)->save();
        // The other phones stop getting messages too. This one is named by the page when it has them on.
        $here = $request->input('endpoint');
        DB::table('push_subscriptions')->where('user_id', $user->id)->when(is_string($here), fn ($query) => $query->where('endpoint_hash', '!=', hash('sha256', (string) $here)))->delete();
        if ($remembered) {
            $guard->setRememberDuration(SessionController::OWN_PHONE_MINUTES);
            $guard->login($user, true);
        }
        $request->session()->put('auth_version', $user->session_version);
    }

    public function verification(Request $request): Response|RedirectResponse
    {
        if ($request->user()->hasVerifiedEmail()) {
            return app(WorkspaceLanding::class)->redirect($request);
        }
        Inertia::encryptHistory();

        return Inertia::render('Auth/VerifyEmail');
    }

    public function send(Request $request, OtpService $otp): RedirectResponse
    {
        if (! $otp->sendToAccount($request->user())) {
            return redirect()->route('verification.notice')->withErrors(['code' => 'authui.delivery_failed']);
        }

        return redirect()->route('verification.notice')->with('status', 'authui.verification_sent');
    }

    public function verify(Request $request, OtpService $otp): RedirectResponse
    {
        $validator = Validator::make($request->only('code'), ['code' => ['required', 'string', 'regex:/\A[0-9]{6}\z/']], ['code.*' => 'authui.invalid_code']);
        if ($validator->fails()) {
            return redirect()->route('verification.notice')->withErrors($validator);
        }
        if (! $otp->verify($request->user()->email, $validator->validated()['code'], OtpPurpose::VerifyEmail, $request->user())) {
            return redirect()->route('verification.notice')->withErrors(['code' => 'authui.invalid_code']);
        }

        $request->user()->refresh();

        return app(WorkspaceLanding::class)->redirect($request)->with('status', 'authui.verified');
    }
}
