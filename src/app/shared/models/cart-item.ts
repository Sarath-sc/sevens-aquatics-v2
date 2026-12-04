
// SEVENS Aquatics - Shopping Cart Models

// Supported cart item types
export type CartItemType = 'product' | 'combo';


// Individual product included in a combo
export interface CartComboItem {

  productId: string;
  name: string;
  slug: string;
  imageUrl: string | null;

  // Quantity required per combo
  quantity: number;

  // Individual product pricing
  unitPrice: number;

  // Available product inventory
  stockQuantity: number;

}


// Shopping cart item
export interface CartItem {

  // Cart item type
  // Optional for backward compatibility
  itemType?: CartItemType;

  // Existing item identifier
  productId: string;

  // Combo identifier
  comboId?: string;

  // Item information
  name: string;
  slug: string;
  category: string;
  imageUrl: string | null;

  // Pricing
  price: number;

  // Quantity and inventory
  quantity: number;
  stockQuantity: number;

  // Optional combo information
  regularPrice?: number;
  savingsAmount?: number;
  comboItems?: CartComboItem[];

}


// Shared product inventory usage
export interface CartStockUsage {

  productId: string;

  individualQuantity: number;
  comboQuantity: number;

  totalQuantity: number;

}
