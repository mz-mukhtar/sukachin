<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\ResetPasswordRequest;
use App\Services\Auth\AccountLinks;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class InvitationController extends Controller
{
    public function show(): Response
    {
        Inertia::encryptHistory();

        return Inertia::render('Auth/Invitation');
    }

    /** The name and shop behind a link, so the page can greet the person. */
    public function peek(Request $request, AccountLinks $links): JsonResponse
    {
        $data = $request->validate(['email' => ['required', 'string', 'max:254'], 'token' => ['required', 'string', 'max:64']]);

        return response()->json($links->invitee($data['email'], $data['token']) ?? abort(404));
    }

    public function store(ResetPasswordRequest $request, AccountLinks $links): RedirectResponse
    {
        $data = $request->validated() + $request->validate(['phone' => ['nullable', 'string', 'max:40']], ['phone.*' => 'adminui.phone_invalid']);
        if (! $links->consumeInvitation($data['email'], $data['token'], $data['password'], $data['phone'] ?? null)) {
            return redirect()->route('invitation.show')->withErrors(['token' => 'authui.invalid_link']);
        }
        Inertia::clearHistory();

        return redirect()->route('login')->with('status', 'adminui.invitation_accepted');
    }
}
