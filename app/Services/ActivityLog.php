<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Append-only record of who did what in a shop. Call inside the transaction that makes the change.
 */
class ActivityLog
{
    /** @param array<string, mixed> $details */
    public function record(User $actor, int $tenantId, string $event, array $details = [], ?string $subjectType = null, ?int $subjectId = null): void
    {
        DB::table('shop_activity')->insert(['tenant_id' => $tenantId, 'actor_id' => $actor->id, 'event' => $event, 'subject_type' => $subjectType,
            'subject_id' => $subjectId, 'details' => json_encode($details, JSON_THROW_ON_ERROR), 'created_at' => now('UTC')]);
    }
}
