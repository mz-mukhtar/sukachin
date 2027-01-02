/** The ready category names by kind of shop. The keys match app/Support/StandardCategories.php. */
export const GOODS = {
    grocery: ['staples', 'cooking_oil', 'sugar_spices', 'coffee_tea', 'drinks', 'snacks', 'dairy', 'produce', 'cleaning'],
    clothing: ['mens_clothes', 'womens_clothes', 'kids_clothes', 'shoes', 'bags', 'fabrics'],
    electronics: ['phones', 'phone_accessories', 'computers', 'tv_audio', 'lighting', 'electrical', 'solar'],
    hardware: ['building', 'hand_tools', 'power_tools', 'paint', 'plumbing', 'pumps', 'irrigation', 'locks', 'fasteners'],
    pharmacy: ['medicines', 'vitamins', 'medical', 'baby'],
    cosmetics: ['perfume', 'hair', 'skin', 'makeup'],
    stationery: ['books', 'school', 'office'],
    household: ['kitchen', 'furniture', 'bedding', 'appliances', 'plastics'],
    other: ['vehicle_parts', 'farm', 'toys', 'sports'],
};

/** The keys with the shop's own kind first. */
export const goodsFor = kind => [...(GOODS[kind] ?? []), ...Object.entries(GOODS).filter(([key]) => key !== kind).flatMap(([, keys]) => keys)];
