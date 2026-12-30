<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\LoginRequest;
use App\Models\User;
use App\Support\PhoneNumber;
use App\Support\WorkspaceLanding;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Inertia\Inertia;
use Inertia\Response;

class SessionController extends Controller
{
    public const OWN_PHONE_MINUTES = 30 * 24 * 60;

    public function create(): Response
    {
        Inertia::encryptHistory();

        return Inertia::render('Auth/Login');
    }

    public function store(LoginRequest $request): RedirectResponse
    {
        $data = $request->validated();
        // A phone number and an email of one account share one limit. An unknown one is limited the same way, and
        // is answered the same way, so nothing says whether an account exists.
        $phone = str_contains($data['email'], '@') ? null : PhoneNumber::normalize($data['email']);
        $found = User::query()->when($phone !== null, fn ($query) => $query->where('login_phone', $phone), fn ($query) => $query->whereRaw('LOWER(email) = ?', [$data['email']]))
            ->limit(2)->pluck('id');
        $id = $found->count() === 1 ? (int) $found->first() : null;
        $key = 'account-login:'.hash_hmac('sha256', $id !== null ? 'account:'.$id : ($phone ?? $data['email']), (string) config('app.key'));
        if (RateLimiter::tooManyAttempts($key, 5)) {
            return redirect()->route('login')->withErrors(['email' => 'authui.throttled']);
        }
        RateLimiter::hit($key, 60);
        $account = DB::transaction(function () use ($data, $id): ?User {
            $user = $id === null ? null : User::query()->lockForUpdate()->find($id);
            $matches = Hash::check($data['password'], $user?->password ?? '$2y$12$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2uheWG/igi.');
            if (! $matches || ! $user?->is_active) {
                return null;
            }
            if (Hash::needsRehash($user->password)) {
                $user->password = $data['password'];
            }
            $user->forceFill(['last_login_at' => now()])->save();

            return $user;
        }, 3);
        if (! $account) {
            return redirect()->route('login')->withErrors(['email' => 'authui.invalid_credentials']);
        }
        RateLimiter::clear($key);
        // On their own phone they stay signed in for 30 days; anywhere else the usual session ends as before.
        $guard = Auth::guard('web');
        $guard->setRememberDuration(self::OWN_PHONE_MINUTES);
        $guard->login($account, (bool) ($data['own_phone'] ?? false));
        $request->session()->regenerate();
        $request->session()->put('auth_version', $account->session_version);
        Inertia::clearHistory();

        return app(WorkspaceLanding::class)->redirect($request);
    }

    public function destroy(Request $request): RedirectResponse
    {
        // Only this phone: signing out here does not end "my own phone" on the person's others.
        Auth::guard('web')->logoutCurrentDevice();
        $request->session()->invalidate();
        $request->session()->regenerateToken();
        Inertia::clearHistory();

        return redirect()->route('home');
    }
}
