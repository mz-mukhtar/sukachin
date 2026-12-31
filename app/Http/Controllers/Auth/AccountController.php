<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\OtpPurpose;
use App\Services\AccountPhone;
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

    /** The password is changed through a link sent to the account's own email. */
    public function passwordLink(Request $request, AccountLinks $links): RedirectResponse
    {
        $links->sendReset(strtolower((string) $request->user()->email));

        return redirect()->route('account.show')->with('status', 'authui.password_link_sent');
    }

    /** Ends every other sign-in, including "my own phone" elsewhere, and keeps this one. */
    public function signOutOthers(Request $request): RedirectResponse
    {
        $guard = Auth::guard('web');
        $remembered = $request->cookies->has($guard->getRecallerName());
        $user = $request->user();
        $user->forceFill(['session_version' => $user->session_version + 1, 'remember_token' => Str::random(60)])->save();
        // The other phones stop getting messages too. This one is named by the page when it has them on.
        $here = $request->input('endpoint');
        DB::table('push_subscriptions')->where('user_id', $user->id)->when(is_string($here), fn ($query) => $query->where('endpoint_hash', '!=', hash('sha256', (string) $here)))->delete();
        if ($remembered) {
            $guard->setRememberDuration(SessionController::OWN_PHONE_MINUTES);
            $guard->login($user, true);
        }
        $request->session()->put('auth_version', $user->session_version);

        return redirect()->route('account.show')->with('status', 'authui.others_signed_out');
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
