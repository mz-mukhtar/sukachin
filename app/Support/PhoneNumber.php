<?php

namespace App\Support;

/** Ethiopian mobile numbers in the one form accounts are stored and looked up by: +2519... or +2517... */
final class PhoneNumber
{
    public static function normalize(?string $number): ?string
    {
        $digits = preg_replace('/[\s().-]+/', '', (string) $number);

        return preg_match('/\A(?:\+?251|0)?([79]\d{8})\z/', $digits, $match) === 1 ? '+251'.$match[1] : null;
    }
}
