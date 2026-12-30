<?php

namespace App\Support;

/**
 * What the owner can switch on or off for one person, on top of their job.
 *
 * A person's job gives its rights; `permissions_json` holds only what the owner changed, as rights added and rights
 * removed, so a person nobody touched is exactly their job. Each switch is a group of rights. `core` decides whether
 * it shows as on, partly or off; `with` comes along when it is on; `part` is a narrower right that shows as partly.
 */
final class AccessSwitches
{
    public const JOBS = ['manager', 'cashier', 'storekeeper', 'accountant'];

    public const SWITCHES = [
        'sell' => ['core' => ['sales.create', 'cash.session.open_close'], 'with' => ['sales.view', 'cash.entries.view'], 'part' => []],
        'past_sales' => ['core' => ['sales.history', 'customers.view', 'customers.manage'], 'with' => ['sales.view', 'cash.entries.view'], 'part' => []],
        'products' => ['core' => ['catalog.manage', 'catalog.publish', 'catalog.import', 'sales.override'], 'with' => [], 'part' => []],
        'stock' => ['core' => ['inventory.receive', 'inventory.adjust.propose', 'suppliers.manage'], 'with' => ['suppliers.view', 'costs.view'], 'part' => []],
        'correct' => ['core' => ['inventory.correct', 'inventory.adjust.approve', 'inventory.shortage'], 'with' => [], 'part' => []],
        'refunds' => ['core' => ['sales.refund', 'returns.finish'], 'with' => [], 'part' => ['sales.delegated_refund']],
        'check_money' => ['core' => ['payments.check', 'cash.review'], 'with' => [], 'part' => []],
        'expenses' => ['core' => ['expenses.view', 'expenses.record'], 'with' => [], 'part' => []],
        'reports' => ['core' => ['reports.sales', 'reports.financial', 'reports.inventory', 'reports.export'], 'with' => ['costs.view'], 'part' => []],
    ];

    /** What a newly added person starts with beyond their job. */
    private const PRESETS = ['accountant' => ['check_money' => 'on']];

    /** Seeing what the shop paid comes with these two. */
    private const COST_SWITCHES = ['stock', 'reports'];

    /** Rights that stand or fall with another one that was refused before they had names of their own. */
    private const HANGS_ON = ['sales.history' => 'sales.view', 'sales.delegated_refund' => 'sales.refund', 'returns.finish' => 'sales.refund'];

    /** @return list<string> every right a person can be given beyond their job */
    public static function grantable(): array
    {
        return array_values(array_unique(array_merge(...array_map(fn (array $group): array => [...$group['core'], ...$group['with'], ...$group['part']], array_values(self::SWITCHES)))));
    }

    /**
     * The owner's changes as stored. Null when the stored value is not understood: then nothing is allowed.
     *
     * @return array{added: list<string>, removed: list<string>}|null
     */
    public static function changes(mixed $stored): ?array
    {
        if ($stored === null) {
            return ['added' => [], 'removed' => []];
        }
        $keys = match (is_array($stored) ? ($stored['schema_version'] ?? null) : null) {
            1 => ['denied'],
            2 => ['added', 'removed'],
            default => null,
        };
        if ($keys === null || array_diff(array_keys($stored), ['schema_version', ...$keys]) !== []) {
            return null;
        }
        foreach ($keys as $key) {
            if (! is_array($stored[$key] ?? null) || ! array_is_list($stored[$key])) {
                return null;
            }
            foreach ($stored[$key] as $capability) {
                if (! is_string($capability) || ! isset(Capabilities::ROLES[$capability]) || str_starts_with($capability, 'platform.')
                    || ($key === 'added' && ! in_array($capability, self::grantable(), true))) {
                    return null;
                }
            }
        }

        return ['added' => $stored['added'] ?? [], 'removed' => $stored['removed'] ?? $stored['denied']];
    }

    /**
     * Whether the job and the owner's changes give this right, before the shop's plan and ownership rules.
     *
     * @param  array{added: list<string>, removed: list<string>}  $changes
     */
    public static function gives(string $job, array $changes, string $capability): bool
    {
        if (in_array($capability, $changes['removed'], true)) {
            return false;
        }
        if (in_array(self::HANGS_ON[$capability] ?? null, $changes['removed'], true)) {
            return false;
        }

        return in_array($job, Capabilities::ROLES[$capability] ?? [], true)
            || (in_array($job, self::JOBS, true) && in_array($capability, $changes['added'], true));
    }

    /**
     * How each switch stands for a person.
     *
     * @param  array{added: list<string>, removed: list<string>}  $changes
     * @return array<string, 'on'|'partly'|'off'>
     */
    public static function states(string $job, array $changes): array
    {
        return array_map(function (array $group) use ($job, $changes): string {
            $has = count(array_filter($group['core'], fn (string $capability): bool => self::gives($job, $changes, $capability)));
            $part = array_filter($group['part'], fn (string $capability): bool => self::gives($job, $changes, $capability)) !== [];

            return $has === count($group['core']) ? 'on' : ($has > 0 || $part ? 'partly' : 'off');
        }, self::SWITCHES);
    }

    /**
     * How a newly added person of this job starts, with the owner's own choices on top.
     *
     * @param  array<string, string>  $wanted
     * @return array{schema_version: 2, added: list<string>, removed: list<string>}|null
     */
    public static function start(string $job, array $wanted = []): ?array
    {
        return self::set($job, ['added' => [], 'removed' => []], [...(self::PRESETS[$job] ?? []), ...$wanted]);
    }

    /** @return array<string, array<string, 'on'|'partly'|'off'>> the switches of a newly added person, for each job */
    public static function jobs(): array
    {
        return array_combine(self::JOBS, array_map(fn (string $job): array => self::states($job, self::changes(self::start($job))), self::JOBS));
    }

    /**
     * The changes to store after the owner sets some switches. A switch left as it was shown changes nothing.
     *
     * @param  array{added: list<string>, removed: list<string>}  $changes
     * @param  array<string, string>  $wanted  switch name to "on" or "off"; anything else leaves that switch alone
     * @return array{schema_version: 2, added: list<string>, removed: list<string>}|null null when nothing differs from the job
     */
    public static function set(string $job, array $changes, array $wanted): ?array
    {
        $all = array_keys(array_filter(Capabilities::ROLES, fn (string $capability): bool => ! str_starts_with($capability, 'platform.'), ARRAY_FILTER_USE_KEY));
        $before = array_values(array_filter($all, fn (string $capability): bool => self::gives($job, $changes, $capability)));
        $states = self::states($job, $changes);
        $turned = array_filter($wanted, fn (mixed $state, string $name): bool => in_array($state, ['on', 'off'], true) && isset($states[$name]) && $states[$name] !== $state, ARRAY_FILTER_USE_BOTH);
        $now = $before;
        foreach ($turned as $name => $state) {
            $group = self::SWITCHES[$name];
            $now = $state === 'off' ? array_diff($now, $group['core'], $group['with'], $group['part']) : [...$now, ...$group['core'], ...$group['with']];
        }
        // What another switch that stays on still needs is not taken away with the one turned off.
        $final = [...$states, ...$turned];
        foreach (self::SWITCHES as $name => $group) {
            if ($final[$name] !== 'off') {
                $now = [...$now, ...array_intersect($group['with'], $before)];
            }
        }
        if (array_intersect_key($turned, array_flip(self::COST_SWITCHES)) !== []) {
            $sees = array_filter(self::COST_SWITCHES, fn (string $name): bool => $final[$name] === 'on') !== [];
            $now = $sees ? [...$now, 'costs.view'] : array_diff($now, ['costs.view']);
        }
        $now = array_values(array_unique($now));
        $job = array_values(array_filter($all, fn (string $capability): bool => in_array($job, Capabilities::ROLES[$capability], true)));
        $added = array_values(array_diff($now, $job));
        $removed = array_values(array_unique([...array_diff($job, $now), ...array_diff($changes['removed'], $now)]));
        sort($added);
        sort($removed);

        return $added === [] && $removed === [] ? null : ['schema_version' => 2, 'added' => $added, 'removed' => $removed];
    }
}
