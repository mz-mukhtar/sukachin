<?php

namespace App\Support;

use Carbon\CarbonImmutable;

/** The words of a phone message, in the language and calendar of the phone that will show it. */
final class MessageWords
{
    private const WORDS = [
        'en' => ['low_title' => ':name is running low', 'low_body' => 'Only :left left. Time to buy more.', 'kept_title' => 'Keep :what for :name', 'kept_body' => 'Number :code. Kept for 2 hours.',
            'problem_title' => 'A payment has a problem', 'problem_body' => ':amount ETB by :method. Open it and call the customer.', 'ending_title' => 'Your plan ends on :date', 'ending_free_title' => 'Your free month ends on :date',
            'ending_body' => 'Pay before then to keep selling.', 'summary_title' => 'Sold today: :sold ETB', 'summary_profit' => 'Profit :profit ETB.', 'summary_missing' => ':missing ETB is missing from the cash.',
            'summary_check' => ':check payments to check.', 'summary_low' => ':low products running low.', 'summary_open' => 'The cash box is not closed yet.', 'telebirr' => 'telebirr', 'bank' => 'bank'],
        'am' => ['low_title' => ':name እያለቀ ነው', 'low_body' => ':left ብቻ ቀርቷል። ተጨማሪ ይግዙ።', 'kept_title' => ':what ለ:name ያስቀምጡ', 'kept_body' => 'ቁጥር :code። ለ2 ሰዓት ተቀምጧል።',
            'problem_title' => 'አንድ ክፍያ ችግር አለበት', 'problem_body' => ':amount ብር በ:method። ከፍተው ደንበኛውን ይደውሉ።', 'ending_title' => 'ዕቅድዎ :date ያልቃል', 'ending_free_title' => 'ነፃ ወርዎ :date ያልቃል',
            'ending_body' => 'መሸጥ ለመቀጠል ከዚያ በፊት ይክፈሉ።', 'summary_title' => 'ዛሬ የተሸጠ፦ :sold ብር', 'summary_profit' => 'ትርፍ :profit ብር።', 'summary_missing' => 'ከጥሬ ገንዘቡ :missing ብር ጎድሏል።',
            'summary_check' => ':check ክፍያዎች መረጋገጥ አለባቸው።', 'summary_low' => ':low ምርቶች እያለቁ ነው።', 'summary_open' => 'የገንዘብ ሳጥኑ ገና አልተዘጋም።', 'telebirr' => 'ቴሌብር', 'bank' => 'ባንክ'],
        'om' => ['low_title' => ':name dhumaa jira', 'low_body' => ':left qofatu hafe. Dabalata bitadhu.', 'kept_title' => ':what :namef kaa’i', 'kept_body' => 'Lakkoofsa :code. Sa’aatii 2f kaa’ameera.',
            'problem_title' => 'Kaffaltiin tokko rakkoo qaba', 'problem_body' => 'Birrii :amount, :methodn. Banii maamilaaf bilbili.', 'ending_title' => 'Karoorri kee :date dhuma', 'ending_free_title' => 'Ji’i bilisaa kee :date dhuma',
            'ending_body' => 'Gurguruu itti fufuuf sana dura kaffali.', 'summary_title' => 'Har’a kan gurgurame: Birrii :sold', 'summary_profit' => 'Bu’aa Birrii :profit.', 'summary_missing' => 'Maallaqa keessaa Birriin :missing hir’ateera.',
            'summary_check' => 'Kaffaltiin :check mirkaneeffamuu qaba.', 'summary_low' => 'Oomishni :low dhumaa jira.', 'summary_open' => 'Saanduqni maallaqaa hin cufamne.', 'telebirr' => 'telebirr', 'bank' => 'baankii'],
    ];

    /** @param array<string, int|string> $with */
    private static function say(string $language, string $key, array $with = []): string
    {
        $words = self::WORDS[$language] ?? self::WORDS['en'];

        return strtr($words[$key], collect($with)->mapWithKeys(fn (mixed $value, string $name): array => [':'.$name => (string) $value])->all());
    }

    private static function money(int $minor): string
    {
        return preg_replace('/\.00$/', '', number_format($minor / 100, 2));
    }

    /**
     * @param  array<string, mixed>  $words  what happened, as stored with the message
     * @return array{title: string, body: string}
     */
    public static function text(string $kind, array $words, string $language, string $calendar): array
    {
        $say = fn (string $key, array $with = []): string => self::say($language, $key, $with);
        $date = function (string $iso) use ($language, $calendar): string {
            $day = CarbonImmutable::parse($iso)->setTimezone('Africa/Addis_Ababa');

            return $calendar === 'gregorian' ? $day->format('d/m/Y') : EthiopianCalendar::format($day, $language);
        };

        return match ($kind) {
            'low' => ['title' => $say('low_title', ['name' => $words['name']]), 'body' => $say('low_body', ['left' => $words['left']])],
            'kept' => ['title' => $say('kept_title', ['what' => $words['what'], 'name' => $words['name']]), 'body' => $say('kept_body', ['code' => $words['code']])],
            'problem' => ['title' => $say('problem_title'), 'body' => $say('problem_body', ['amount' => self::money((int) $words['amount_minor']), 'method' => $say($words['method'] === 'bank' ? 'bank' : 'telebirr')])],
            'ending' => ['title' => $say($words['free'] ? 'ending_free_title' : 'ending_title', ['date' => $date($words['ends'])]), 'body' => $say('ending_body')],
            'summary' => ['title' => $say('summary_title', ['sold' => self::money((int) $words['sold_minor'])]), 'body' => implode(' ', array_filter([
                isset($words['profit_minor']) ? $say('summary_profit', ['profit' => self::money((int) $words['profit_minor'])]) : null,
                $words['missing_minor'] > 0 ? $say('summary_missing', ['missing' => self::money((int) $words['missing_minor'])]) : null,
                $words['check'] > 0 ? $say('summary_check', ['check' => $words['check']]) : null,
                $words['low'] > 0 ? $say('summary_low', ['low' => $words['low']]) : null,
                $words['open'] ? $say('summary_open') : null,
            ]))],
            default => ['title' => (string) $words['title'], 'body' => (string) $words['body']],
        };
    }
}
