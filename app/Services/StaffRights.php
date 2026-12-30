<?php

namespace App\Services;

use App\Support\AccessSwitches;
use App\Support\TenantContext;
use Illuminate\Support\Facades\DB;

/**
 * One place says who may do what: each person's own record. The older "name who may" addresses write to it too.
 */
class StaffRights
{
    public function __construct(private TenantContext $context) {}

    /**
     * The staff who were given a right beyond their job.
     *
     * @return list<int>
     */
    public function named(string $capability): array
    {
        return DB::table('users')->where('tenant_id', $this->context->requireId())->whereNotNull('permissions_json')->orderBy('id')->get(['id', 'role', 'permissions_json'])
            ->filter(function (object $user) use ($capability): bool {
                $changes = AccessSwitches::changes(json_decode($user->permissions_json, true));

                return $changes !== null && in_array($capability, $changes['added'], true) && AccessSwitches::gives($user->role, $changes, $capability);
            })->map(fn (object $user): int => (int) $user->id)->values()->all();
    }

    /**
     * Gives a right to the listed people of these jobs and takes the added one back from the others. It does not
     * sign anyone out: every action asks again. Call inside a locked posting.
     *
     * @param  list<string>  $jobs
     * @param  list<int>  $listed
     */
    public function name(string $capability, array $jobs, array $listed): void
    {
        $tenant = $this->context->requireId();
        foreach (DB::table('users')->where('tenant_id', $tenant)->whereIn('role', $jobs)->lockForUpdate()->get(['id', 'permissions_json']) as $user) {
            $changes = AccessSwitches::changes($user->permissions_json === null ? null : json_decode($user->permissions_json, true));
            if ($changes === null) {
                continue;
            }
            $added = in_array((int) $user->id, $listed, true) ? array_values(array_unique([...$changes['added'], $capability])) : array_values(array_diff($changes['added'], [$capability]));
            if ($added === $changes['added']) {
                continue;
            }
            DB::table('users')->where('id', $user->id)->update(['permissions_json' => $added === [] && $changes['removed'] === [] ? null
                : json_encode(['schema_version' => 2, 'added' => $added, 'removed' => $changes['removed']])]);
        }
    }
}
