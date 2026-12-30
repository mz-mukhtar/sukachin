<?php

namespace App\Services;

use App\Models\User;
use App\Support\PhoneNumber;
use Illuminate\Validation\ValidationException;

/** One phone number per account, saved in one format. */
class AccountPhone
{
    /** Puts an accepted number on the account, both as typed for people to read and as the one to sign in with. */
    public function set(User $user, ?string $input, string $field = 'phone'): void
    {
        $number = $this->accept($input, $user->id, $field);
        $user->forceFill(['phone' => $number, 'login_phone' => $number]);
    }

    /** The number to store for this account, or a message saying why it cannot be used. An empty box clears it. */
    public function accept(?string $input, ?int $account, string $field = 'phone'): ?string
    {
        if ($input === null || trim($input) === '') {
            return null;
        }
        $number = PhoneNumber::normalize($input) ?? throw ValidationException::withMessages([$field => 'adminui.phone_invalid']);
        // Numbers two older accounts share carry no sign-in number, so those are compared one by one.
        $others = User::query()->when($account !== null, fn ($query) => $query->whereKeyNot($account))
            ->where(fn ($query) => $query->where('login_phone', $number)->orWhere(fn ($shared) => $shared->whereNull('login_phone')->whereNotNull('phone')))
            ->get(['id', 'phone', 'login_phone']);
        if ($others->contains(fn (User $user): bool => $user->login_phone === $number || PhoneNumber::normalize($user->phone) === $number)) {
            throw ValidationException::withMessages([$field => 'adminui.phone_taken']);
        }

        return $number;
    }
}
