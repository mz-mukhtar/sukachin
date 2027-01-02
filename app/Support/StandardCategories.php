<?php

namespace App\Support;

/**
 * The category names every shop picks from, so buyers see one name for one kind of thing.
 * The key is stored; the screen words are `goods.<key>` in the language files. A shop may still write its own.
 */
final class StandardCategories
{
    public const NAMES = [
        'staples' => 'Flour, grains and pasta',
        'cooking_oil' => 'Cooking oil',
        'sugar_spices' => 'Sugar, salt and spices',
        'coffee_tea' => 'Coffee and tea',
        'drinks' => 'Drinks',
        'snacks' => 'Snacks and sweets',
        'dairy' => 'Milk and eggs',
        'produce' => 'Fruit and vegetables',
        'cleaning' => 'Soap and cleaning',
        'mens_clothes' => 'Men’s clothes',
        'womens_clothes' => 'Women’s clothes',
        'kids_clothes' => 'Children’s clothes',
        'shoes' => 'Shoes',
        'bags' => 'Bags and accessories',
        'fabrics' => 'Fabrics',
        'phones' => 'Phones',
        'phone_accessories' => 'Phone accessories',
        'computers' => 'Computers',
        'tv_audio' => 'TV and audio',
        'lighting' => 'Lighting',
        'electrical' => 'Electrical supplies',
        'solar' => 'Solar and batteries',
        'building' => 'Building materials',
        'hand_tools' => 'Hand tools',
        'power_tools' => 'Power tools',
        'paint' => 'Paint',
        'plumbing' => 'Pipes and plumbing',
        'pumps' => 'Pumps and motors',
        'irrigation' => 'Irrigation',
        'locks' => 'Locks and security',
        'fasteners' => 'Nails and screws',
        'medicines' => 'Medicines',
        'vitamins' => 'Vitamins and supplements',
        'medical' => 'Medical supplies',
        'baby' => 'Baby care',
        'perfume' => 'Perfume',
        'hair' => 'Hair care',
        'skin' => 'Skin care',
        'makeup' => 'Makeup',
        'books' => 'Books',
        'school' => 'School supplies',
        'office' => 'Office supplies',
        'kitchen' => 'Kitchenware',
        'furniture' => 'Furniture',
        'bedding' => 'Bedding',
        'appliances' => 'Home appliances',
        'plastics' => 'Plastic goods',
        'vehicle_parts' => 'Vehicle parts',
        'farm' => 'Farm supplies',
        'toys' => 'Toys',
        'sports' => 'Sports goods',
    ];

    /** The key a category goes by: the one saved with it, or the one whose English name it was given. */
    public static function keyOf(?string $saved, string $name): ?string
    {
        if ($saved !== null && isset(self::NAMES[$saved])) {
            return $saved;
        }
        $name = mb_strtolower(trim($name));
        foreach (self::NAMES as $key => $english) {
            if (mb_strtolower($english) === $name) {
                return $key;
            }
        }

        return null;
    }
}
