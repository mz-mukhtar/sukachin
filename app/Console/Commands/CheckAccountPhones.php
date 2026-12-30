<?php

namespace App\Console\Commands;

use App\Models\User;
use App\Support\PhoneNumber;
use Illuminate\Console\Command;

/** Lists phone numbers that cannot be used to sign in. It reads only; nothing is changed or deleted. */
class CheckAccountPhones extends Command
{
    protected $signature = 'accounts:check-phones';

    protected $description = 'List accounts whose phone number is shared with another account or is not a mobile number';

    public function handle(): int
    {
        $accounts = User::query()->whereNotNull('phone')->where('phone', '!=', '')->orderBy('id')->get(['id', 'tenant_id', 'role', 'phone']);
        $shared = $accounts->groupBy(fn (User $user): string => PhoneNumber::normalize($user->phone) ?? '')->filter(fn ($group, string $number): bool => $number !== '' && $group->count() > 1);
        $unreadable = $accounts->filter(fn (User $user): bool => PhoneNumber::normalize($user->phone) === null);

        foreach ($shared as $number => $group) {
            $this->line($number.' is on '.$group->count().' accounts: '.$group->map(fn (User $user): string => '#'.$user->id.' ('.$user->role.', shop '.($user->tenant_id ?? '-').')')->implode(', '));
        }
        foreach ($unreadable as $user) {
            $this->line('Account #'.$user->id.' has a number that is not a mobile number.');
        }
        $this->info($accounts->count().' accounts with a number, '.$shared->count().' numbers shared, '.$unreadable->count().' not readable.');

        return self::SUCCESS;
    }
}
