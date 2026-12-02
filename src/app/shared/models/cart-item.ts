
// SEVENS Aquatics - Shopping Cart Item Model

export interface CartItem {
  productId: string;
  name: string;
  slug: string;
  category: string;
  imageUrl: string | null;

  // Pricing
  price: number;

  // Quantity and inventory
  quantity: number;
  stockQuantity: number;
}
