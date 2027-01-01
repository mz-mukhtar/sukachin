<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class SubscriptionPlan extends Model
{
    /** @use HasFactory<Database\Factories\SubscriptionPlanFactory> */
    use HasFactory;

    /** Sukachin is one system: every shop gets all of it. */
    public const SLUG = 'sukachin';

    /** What it costs is agreed with each shop when they contact us, so no price is kept here. */
    public const TIERS = [
        [
            'name' => 'Sukachin',
            'slug' => self::SLUG,
            'tagline' => 'Everything for your shop.',
            'price_monthly' => 0.00,
            'max_users' => 15,
            'max_products' => 5000,
            'sort_order' => 1,
            'features_json' => ['live_showcase' => true, 'walk_in_pos' => true, 'multi_language' => true, 'inventory_batches' => true, 'expenses' => true, 'role_permissions' => true, 'long_reports' => true, 'report_files' => true, 'customer_list' => true, 'bulk_import' => true],
        ],
    ];

    /** The plan a new shop or a payment gets. */
    public static function current(): self
    {
        return self::offered()->first() ?? abort(409, 'adminui.plan_required');
    }

    /** @return Collection<int, self> */
    public static function offered(): Collection
    {
        return self::query()->where('is_active', true)->whereIn('slug', array_column(self::TIERS, 'slug'))
            ->orderBy('sort_order')->orderBy('id')->get()->filter(fn (self $plan): bool => $plan->isOffered())->values();
    }

    public function isOffered(): bool
    {
        foreach (self::TIERS as $tier) {
            if ($this->slug === $tier['slug']) {
                return $this->is_active && $this->name === $tier['name']
                    && $this->price_monthly === number_format($tier['price_monthly'], 2, '.', '')
                    && (int) $this->max_users === $tier['max_users'] && (int) $this->max_products === $tier['max_products']
                    && $this->features_json == $tier['features_json']
                    && is_array($this->features_json) && count(array_filter($this->features_json, 'is_bool')) === count($this->features_json);
            }
        }

        return false;
    }

    protected $fillable = [
        'name',
        'slug',
        'tagline',
        'price_monthly',
        'max_users',
        'max_products',
        'features_json',
        'sort_order',
        'is_active',
    ];

    /**
     * @return array<string, mixed>
     */
    protected function casts(): array
    {
        return [
            'price_monthly' => 'decimal:2',
            'features_json' => 'array',
            'is_active' => 'boolean',
        ];
    }

    public function tenants(): HasMany
    {
        return $this->hasMany(Tenant::class, 'plan_id');
    }
}
