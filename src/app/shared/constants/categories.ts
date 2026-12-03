
import { Category } from '../models/category';

// Helper for creating temporary category records
function createCategory(
    id: string,
    name: string,
    slug: string,
    parentId: string | null,
    displayOrder: number,
    showOnHomepage = false
): Category {
    return {
        id,
        name,
        slug,
        parentId,
        imageUrl: null,
        displayOrder,
        isActive: true,
        showInNavigation: true,
        showOnHomepage,
    };
}

export const CATEGORIES: Category[] = [

    // Main categories
    createCategory('livestock', 'Livestock', 'livestock', null, 1, true),
    createCategory('plants', 'Plants', 'plants', null, 2, true),
    createCategory('mosses', 'Mosses', 'mosses', null, 3, true),
    createCategory('supplies', 'Supplies', 'supplies', null, 4, true),

    // Livestock subcategories
    createCategory('fish', 'Fish', 'fish', 'livestock', 1),
    createCategory('shrimp', 'Shrimp', 'shrimp', 'livestock', 2),
    createCategory('snails', 'Snails', 'snails', 'livestock', 3),

    // Fish varieties
    createCategory('guppies', 'Guppies', 'guppies', 'fish', 1),
    createCategory('bettas', 'Bettas', 'bettas', 'fish', 2),
    createCategory('mollies', 'Mollies', 'mollies', 'fish', 3),
    createCategory('platies', 'Platies', 'platies', 'fish', 4),

    // Shrimp varieties
    createCategory('neocaridina', 'Neocaridina', 'neocaridina', 'shrimp', 1),
    createCategory('caridina', 'Caridina', 'caridina', 'shrimp', 2),

    // Snail varieties
    createCategory('mystery-snails', 'Mystery Snails', 'mystery-snails', 'snails', 1),
    createCategory('nerite-snails', 'Nerite Snails', 'nerite-snails', 'snails', 2),
    createCategory('ramshorn-snails', 'Ramshorn Snails', 'ramshorn-snails', 'snails', 3),
    createCategory('assassin-snails', 'Assassin Snails', 'assassin-snails', 'snails', 4),

    // Plant subcategories
    createCategory('aquarium-plants', 'Aquarium Plants', 'aquarium-plants', 'plants', 1),
    createCategory('terrestrial-plants', 'Terrestrial Plants', 'terrestrial-plants', 'plants', 2),
    createCategory('floating-plants', 'Floating Plants', 'floating-plants', 'plants', 3),

    // Moss subcategories
    createCategory('java-moss', 'Java Moss', 'java-moss', 'mosses', 1),
    createCategory('christmas-moss', 'Christmas Moss', 'christmas-moss', 'mosses', 2),
    createCategory('peacock-moss', 'Peacock Moss', 'peacock-moss', 'mosses', 3),
    createCategory('riccia', 'Riccia', 'riccia', 'mosses', 4),

    // Supplies subcategories
    createCategory('fish-food', 'Fish Food', 'fish-food', 'supplies', 1),
    createCategory('accessories', 'Accessories', 'accessories', 'supplies', 2),
    createCategory('filters-air-pumps', 'Filters & Air Pumps', 'filters-air-pumps', 'supplies', 3),
    createCategory('aquarium-care', 'Aquarium Care', 'aquarium-care', 'supplies', 4),

];
