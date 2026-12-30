<?php

namespace Tests\Feature;

use App\Models\Sale;
use App\Support\Capabilities;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\Concerns\BuildsAccessScenario;
use Tests\TestCase;

/**
 * Phase 7 keeps every existing person's access. The fixture was written by the code from before Phase 7, for
 * staff stored the way they were then; here the Phase 7 migration runs over that data and the answers must match.
 */
class StaffAccessUnchangedTest extends TestCase
{
    use BuildsAccessScenario, RefreshDatabase;

    public function test_every_person_may_do_exactly_what_they_could_before(): void
    {
        $this->travelTo('2026-12-31 09:00:00');
        [, $people] = $this->accessScenario();
        $versions = DB::table('users')->orderBy('id')->pluck('session_version')->all();

        (require glob(database_path('migrations/*_move_named_staff_lists_into_each_persons_rights.php'))[0])->up();

        $expected = json_decode(file_get_contents(base_path('tests/fixtures/access-before-phase7.json')), true, flags: JSON_THROW_ON_ERROR);
        $answers = $this->accessSnapshot($people);
        $this->assertSame(array_keys($expected), array_keys($answers));
        foreach ($expected as $label => $allowed) {
            $this->assertSame($allowed, $answers[$label], $label);
        }
        $this->assertSame($versions, DB::table('users')->orderBy('id')->pluck('session_version')->all(), 'nobody is signed out');
    }

    public function test_the_rights_split_off_in_phase_seven_follow_the_old_ones(): void
    {
        $this->travelTo('2026-12-31 09:00:00');
        [, $people] = $this->accessScenario();
        (require glob(database_path('migrations/*_move_named_staff_lists_into_each_persons_rights.php'))[0])->up();

        foreach ($people as $label => $person) {
            $person = $person->fresh();
            $this->withinTenant($person->tenant, function () use ($person, $label): void {
                $access = app(Capabilities::class);
                $own = (new Sale)->forceFill(['tenant_id' => $person->tenant_id, 'user_id' => $person->id]);
                $theirs = (new Sale)->forceFill(['tenant_id' => $person->tenant_id, 'user_id' => $person->id + 100000]);
                foreach (['own' => $own, 'another’s' => $theirs] as $whose => $sale) {
                    $this->assertSame($access->allows($person, 'sales.view', $sale), $access->allows($person, 'sales.history', $sale), $label.' past sales, '.$whose);
                }
            });
        }
    }
}
