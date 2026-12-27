<?php

namespace Tests\Unit;

use App\Models\StockMovement;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

class StockMovementReasonTest extends TestCase
{
    #[DataProvider('languages')]
    public function test_every_movement_reason_is_translated(string $language): void
    {
        $messages = json_decode(file_get_contents(dirname(__DIR__, 2)."/resources/js/lang/{$language}.json"), true, flags: JSON_THROW_ON_ERROR);

        $missing = array_values(array_filter(StockMovement::REASONS, fn (string $reason): bool => trim($messages['inventory'][$reason] ?? '') === ''));

        $this->assertSame([], $missing, "Add inventory.* translations to {$language}.json.");
    }

    /** @return array<string, array{string}> */
    public static function languages(): array
    {
        return ['English' => ['en'], 'Amharic' => ['am'], 'Afaan Oromo' => ['om']];
    }

    public function test_movement_writers_use_the_listed_reasons_instead_of_text(): void
    {
        $writers = 0;
        foreach (glob(dirname(__DIR__, 2).'/app/{*,*/*,*/*/*}.php', GLOB_BRACE) as $file) {
            $source = file_get_contents($file);
            if (! preg_match("/table\('stock_movements'\)->insert|new StockMovement\b/", $source)) {
                continue;
            }
            $writers++;

            $this->assertDoesNotMatchRegularExpression("/'reason' => '[a-z_]+'/", $source, basename($file).' must use a StockMovement reason constant.');
        }

        $this->assertGreaterThan(0, $writers);
    }
}
