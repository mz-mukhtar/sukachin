<?php

namespace App\Support;

use App\Services\OwnerReports;
use Carbon\CarbonImmutable;

/**
 * A shop's opening and closing times for each day, in Addis Ababa time. A day set to null is closed. A closing time
 * at or before the opening time means the shop closes after midnight.
 */
final class OpeningHours
{
    public const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

    /**
     * Null when the shop has not set its hours, so nothing is said about being open.
     *
     * @param  ?array<string, ?array{from: string, to: string}>  $times
     * @return ?array{open: bool, until: ?string, next_day: ?string, next_from: ?string, closed_days: list<string>}
     */
    public static function state(?array $times, ?CarbonImmutable $now = null): ?array
    {
        if (! $times) {
            return null;
        }
        $now = ($now ?? CarbonImmutable::now())->setTimezone(OwnerReports::ZONE);
        $clock = $now->format('H:i');
        $on = fn (CarbonImmutable $day): ?array => $times[$day->format('D')] ?? null;
        $state = ['open' => false, 'until' => null, 'next_day' => null, 'next_from' => null,
            'closed_days' => array_values(array_filter(self::DAYS, fn (string $day): bool => empty($times[$day])))];

        $today = $on($now);
        if ($today && $clock >= $today['from'] && ($today['to'] <= $today['from'] || $clock < $today['to'])) {
            return ['open' => true, 'until' => $today['to']] + $state;
        }
        $yesterday = $on($now->subDay());
        if ($yesterday && $yesterday['to'] <= $yesterday['from'] && $clock < $yesterday['to']) {
            return ['open' => true, 'until' => $yesterday['to']] + $state;
        }
        for ($ahead = $today && $clock < $today['from'] ? 0 : 1; $ahead <= 7; $ahead++) {
            $day = $now->addDays($ahead);
            if ($hours = $on($day)) {
                return ['next_day' => $ahead === 0 ? null : $day->format('D'), 'next_from' => $hours['from']] + $state;
            }
        }

        return $state;
    }
}
