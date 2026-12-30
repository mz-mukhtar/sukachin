<?php

namespace Tests\Concerns;

use App\Models\Sale;
use App\Models\Tenant;
use App\Models\User;
use App\Services\CustomerReturns;
use App\Services\PaymentService;
use App\Support\Capabilities;
use Illuminate\Support\Facades\DB;

/**
 * Every kind of staff member a shop could have before Phase 7: each job, refused rights, and the three named lists,
 * stored the way they were stored then. `snapshot()` asks what each of them may do.
 */
trait BuildsAccessScenario
{
    /** The rights that existed before Phase 7. */
    private const EARLIER = ['shop.view', 'shop.settings.update', 'shop.publish', 'staff.view', 'staff.manage', 'staff.roles.manage', 'catalog.view', 'catalog.manage', 'catalog.publish', 'catalog.import',
        'costs.view', 'suppliers.view', 'suppliers.manage', 'inventory.view', 'inventory.receive', 'inventory.adjust.propose', 'inventory.adjust.approve', 'inventory.correct', 'costs.correct',
        'sales.create', 'sales.view', 'sales.override', 'sales.below_cost', 'sales.refund', 'sales.delegated_refund', 'cash.session.open_close', 'cash.entries.view', 'cash.tills.manage', 'cash.move',
        'cash.review', 'payments.check', 'money.owner_take', 'inventory.shortage', 'customers.view', 'customers.manage', 'customers.export', 'expenses.view', 'expenses.record', 'expenses.reverse',
        'reports.sales', 'reports.financial', 'reports.inventory', 'reports.export', 'plans.view_assignment'];

    private const REFUSED = [
        'nothing' => null,
        'selling' => ['sales.create'],
        'costs' => ['costs.view'],
        'past sales' => ['sales.view'],
        'refunds' => ['sales.refund'],
        'checking' => ['payments.check'],
        'stock and products' => ['inventory.receive', 'catalog.manage', 'suppliers.manage'],
        'profit' => ['reports.sales', 'reports.financial', 'cash.move', 'shop.view'],
    ];

    /**
     * @return array{Tenant, array<string, User>} two shops' worth of staff: a trading one and one whose plan has ended
     */
    protected function accessScenario(): array
    {
        $shops = [];
        foreach (['trading' => null, 'expired' => now()->subDay()] as $state => $ends) {
            $shop = Tenant::factory()->create(['assignment_starts_at' => now()->subMonth(), 'assignment_ends_at' => $ends]);
            $owner = User::factory()->owner()->create(['tenant_id' => $shop->id]);
            $people = [$state.' owner' => $owner];
            $lists = ['payment_checkers' => [], 'stock_fixers' => [], 'returns' => []];
            foreach (['manager', 'cashier', 'storekeeper', 'accountant'] as $job) {
                foreach (self::REFUSED as $refused => $denied) {
                    foreach ($state === 'trading' && in_array($refused, ['nothing', 'refunds', 'checking'], true) ? ['unnamed', 'named'] : ['named'] as $naming) {
                        $person = User::factory()->create(['tenant_id' => $shop->id, 'role' => $job,
                            'permissions_json' => $denied === null ? null : ['schema_version' => 1, 'denied' => $denied]]);
                        $people[implode(' ', [$state, $job, $refused, $naming])] = $person;
                        if ($naming === 'named') {
                            $lists['payment_checkers'][] = $person->id;
                            $lists['stock_fixers'][] = $person->id;
                            if (in_array($job, ['manager', 'storekeeper'], true)) {
                                $lists['returns'][] = $person->id;
                            }
                        }
                    }
                }
            }
            $people[$state.' broken'] = User::factory()->create(['tenant_id' => $shop->id, 'role' => 'manager', 'permissions_json' => ['allow' => '*']]);
            $lists['payment_checkers'][] = $people[$state.' broken']->id;
            foreach (['payment_checkers', 'stock_fixers'] as $table) {
                DB::table($table)->insert(['tenant_id' => $shop->id, 'actor_id' => $owner->id, 'staff' => json_encode($lists[$table]), 'changed_at' => now('UTC')]);
            }
            DB::table('return_settings_events')->insert(['tenant_id' => $shop->id, 'actor_id' => $owner->id, 'previous' => json_encode(['mode' => 'one', 'staff' => []]),
                'selected' => json_encode(['mode' => 'one', 'staff' => $lists['returns']]), 'changed_at' => now('UTC')]);
            $shops[$state] = [$shop, $people];
        }

        return [$shops['trading'][0], $shops['trading'][1] + $shops['expired'][1]];
    }

    /**
     * For each person, everything they may do, one word per allowed thing.
     *
     * @param  array<string, User>  $people
     * @return array<string, string>
     */
    protected function accessSnapshot(array $people): array
    {
        $answers = [];
        foreach ($people as $label => $person) {
            $person = $person->fresh();
            $answers[$label] = $this->withinTenant($person->tenant, function () use ($person): string {
                $access = app(Capabilities::class);
                $own = (new Sale)->forceFill(['tenant_id' => $person->tenant_id, 'user_id' => $person->id]);
                $theirs = (new Sale)->forceFill(['tenant_id' => $person->tenant_id, 'user_id' => $person->id + 100000]);
                $allowed = [];
                foreach (self::EARLIER as $capability) {
                    foreach (['' => null, ':own' => $own, ':theirs' => $theirs] as $suffix => $resource) {
                        foreach (['' => false, '+reconcile' => true] as $mode => $reconcile) {
                            if ($access->allows($person, $capability, $resource, $reconcile)) {
                                $allowed[] = $capability.$suffix.$mode;
                            }
                        }
                    }
                }
                $returns = app(CustomerReturns::class);
                foreach (['one', 'two'] as $shopMode) {
                    foreach ([false, true] as $approve) {
                        if ($returns->eligible($person, $shopMode, $approve)) {
                            $allowed[] = 'return '.$shopMode.($approve ? ' approve' : ' request');
                        }
                    }
                }
                if (app(PaymentService::class)->canCheck($person, $theirs)) {
                    $allowed[] = 'check another person’s sale';
                }

                return implode(' ', $allowed);
            });
        }

        return $answers;
    }
}
