<?php

namespace App\Support;

use Carbon\CarbonImmutable;

/**
 * The Ethiopian calendar: twelve months of thirty days and then Pagume, of five days, or six in the year before a
 * Gregorian leap year. It is worked out from the day count; no stored date is ever in it.
 */
final class EthiopianCalendar
{
    /** The Julian day number of 1 Meskerem of the year 1. */
    private const EPOCH = 1724221;

    public const MONTHS = [
        'en' => ['Meskerem', 'Tikimt', 'Hidar', 'Tahsas', 'Tir', 'Yekatit', 'Megabit', 'Miyazya', 'Ginbot', 'Sene', 'Hamle', 'Nehase', 'Pagume'],
        'am' => ['መስከረም', 'ጥቅምት', 'ኅዳር', 'ታኅሣሥ', 'ጥር', 'የካቲት', 'መጋቢት', 'ሚያዝያ', 'ግንቦት', 'ሰኔ', 'ሐምሌ', 'ነሐሴ', 'ጳጉሜን'],
        'om' => ['Fuulbana', 'Onkololeessa', 'Sadaasa', 'Muddee', 'Amajjii', 'Guraandhala', 'Bitootessa', 'Ebla', 'Caamsaa', 'Waxabajjii', 'Adooleessa', 'Hagayya', 'Qaammee'],
    ];

    /** @return array{int, int, int} year, month (1 to 13) and day */
    public static function fromDate(CarbonImmutable $date): array
    {
        // Noon UTC of the same calendar day, so the count does not depend on a time zone.
        $number = intdiv(CarbonImmutable::parse($date->format('Y-m-d').' 12:00:00', 'UTC')->getTimestamp(), 86400) + 2440588;
        $year = intdiv(4 * ($number - self::EPOCH) + 1463, 1461);
        $ofYear = $number - self::number($year, 1, 1);

        return [$year, intdiv($ofYear, 30) + 1, $ofYear % 30 + 1];
    }

    /** The Gregorian date, at the start of the day in the given zone. */
    public static function toDate(int $year, int $month, int $day, string $zone = 'UTC'): CarbonImmutable
    {
        return CarbonImmutable::parse(CarbonImmutable::createFromTimestampUTC((self::number($year, $month, $day) - 2440588) * 86400)->format('Y-m-d'), $zone);
    }

    private static function number(int $year, int $month, int $day): int
    {
        return self::EPOCH + 365 * ($year - 1) + intdiv($year, 4) + 30 * ($month - 1) + $day - 1;
    }

    public static function format(CarbonImmutable $date, string $language = 'en'): string
    {
        [$year, $month, $day] = self::fromDate($date);

        return $day.' '.(self::MONTHS[$language] ?? self::MONTHS['en'])[$month - 1].' '.$year;
    }
}
