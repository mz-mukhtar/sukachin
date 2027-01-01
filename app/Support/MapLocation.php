<?php

namespace App\Support;

/**
 * A shop's place on the map, from what an owner can easily give: two numbers, or a Google Maps link.
 * Nothing is fetched: a short link is kept as it is and opened by the buyer's own map app.
 */
class MapLocation
{
    private const NUMBERS = '(-?\d{1,3}\.\d+)';

    /** "lat,lng" or a Google Maps https link; null when the text is neither. */
    public static function read(string $text): ?string
    {
        $text = trim($text);
        if (preg_match('~\A\(?\s*'.self::NUMBERS.'\s*[, ]\s*'.self::NUMBERS.'\s*\)?\z~', $text, $found)) {
            return self::point($found[1], $found[2]);
        }
        // "Share" in the map app gives the place's name and then the link.
        if (! preg_match('~https://\S+~', $text, $found)) {
            return null;
        }
        $link = $found[0];
        $parts = parse_url($link);
        $host = strtolower($parts['host'] ?? '');
        $path = $parts['path'] ?? '';
        $google = preg_match('~\A(www\.|maps\.)?google\.com(\.et)?\z~', $host) === 1;
        $short = $host === 'maps.app.goo.gl' || ($host === 'goo.gl' && str_starts_with($path, '/maps/'));
        if (! $short && ! ($google && (str_starts_with($host, 'maps.') || str_starts_with($path, '/maps')))) {
            return null;
        }
        if (array_intersect_key($parts, ['user' => 1, 'pass' => 1, 'port' => 1]) !== []) {
            return null;
        }
        $address = urldecode($link);
        // The pin comes first, then the place asked for, and last the middle of the screen.
        foreach (['~!3d'.self::NUMBERS.'!4d'.self::NUMBERS.'~', '~[?&](?:q|query|destination|ll)='.self::NUMBERS.',\s*'.self::NUMBERS.'~', '~/@'.self::NUMBERS.','.self::NUMBERS.'~'] as $pattern) {
            if (preg_match($pattern, $address, $at) && ($point = self::point($at[1], $at[2])) !== null) {
                return $point;
            }
        }

        return strlen($link) <= 500 ? $link : null;
    }

    /** What "Show the way" opens: directions from where the buyer is. */
    public static function directions(string $stored): string
    {
        return str_starts_with($stored, 'https://') ? $stored : 'https://www.google.com/maps/dir/?api=1&destination='.$stored;
    }

    private static function point(string $latitude, string $longitude): ?string
    {
        return abs((float) $latitude) <= 90 && abs((float) $longitude) <= 180 ? $latitude.','.$longitude : null;
    }
}
