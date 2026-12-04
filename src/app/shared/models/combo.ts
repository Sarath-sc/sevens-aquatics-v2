
// SEVENS Aquatics - Combo Offer Models

// Individual product included in a combo
export interface ComboItem {
    productId: string;
    quantity: number;
}


// Main combo model
export interface Combo {

    // Combo identity
    id: string;
    name: string;
    slug: string;

    // Combo content
    description?: string;

    // Product images
    imageUrl: string | null;
    galleryImages?: string[];

    // Products included in the combo
    items: ComboItem[];

    // Special selling price
    price: number;

    // Campaign scheduling
    startDate: string | null;
    endDate: string | null;

    // Visibility and publishing
    isPublished: boolean;
    isActive: boolean;

    // Homepage display settings
    showOnHomepage: boolean;
    displayOrder: number;

    // SEO
    seoTitle?: string;
    seoDescription?: string;

    // Record management
    createdAt?: string;
    updatedAt?: string;

}


// Calculated combo product information
export interface ResolvedComboItem {

    productId: string;
    name: string;
    slug: string;
    imageUrl: string | null;

    quantity: number;
    unitPrice: number;
    totalPrice: number;
    stockQuantity: number;

}


// Calculated combo information
export interface ResolvedCombo extends Combo {

    resolvedItems: ResolvedComboItem[];

    regularPrice: number;
    savingsAmount: number;
    savingsPercentage: number;

    availableQuantity: number;
    isInStock: boolean;
    isAvailable: boolean;

}


// Combo availability status
export type ComboStatus =
    | 'draft'
    | 'disabled'
    | 'scheduled'
    | 'active'
    | 'expired';
