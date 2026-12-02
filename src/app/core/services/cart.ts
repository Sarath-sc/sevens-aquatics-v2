
import {
  Injectable,
  signal,
  computed,
  afterNextRender,
} from '@angular/core';

import { Product } from '../../shared/models/product';
import { CartItem } from '../../shared/models/cart-item';

const CART_STORAGE_KEY = 'sevens-aquatics-cart';

@Injectable({
  providedIn: 'root',
})
export class CartService {

  // Private cart state
  private readonly items = signal<CartItem[]>([]);

  private storageReady = false;

  // Public read-only cart state
  readonly cartItems = this.items.asReadonly();

  // Total number of products
  readonly cartCount = computed(() =>
    this.items().reduce(
      (total, item) => total + item.quantity,
      0
    )
  );

  // Total product subtotal
  readonly subtotal = computed(() =>
    this.items().reduce(
      (total, item) => total + item.price * item.quantity,
      0
    )
  );

  // Check whether the cart is empty
  readonly isEmpty = computed(() =>
    this.items().length === 0
  );

  constructor() {
    // Access browser storage only after rendering
    afterNextRender(() => {
      this.loadCart();
      this.storageReady = true;
    });
  }

  // Add product to cart
  addToCart(product: Product, quantity: number = 1): boolean {

    if (
      !product.isPublished ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      product.stockQuantity < quantity
    ) {
      return false;
    }

    const existingItem = this.items().find(
      item => item.productId === product.id
    );

    const totalQuantity =
      (existingItem?.quantity ?? 0) + quantity;

    // Prevent exceeding available stock
    if (totalQuantity > product.stockQuantity) {
      return false;
    }

    const cartItem: CartItem = {
      productId: product.id,
      name: product.name,
      slug: product.slug,
      category: product.category,
      imageUrl: product.imageUrl,
      price: product.price,
      quantity: totalQuantity,
      stockQuantity: product.stockQuantity,
    };

    this.items.update(items =>
      existingItem
        ? items.map(item =>
            item.productId === product.id
              ? cartItem
              : item
          )
        : [...items, cartItem]
    );

    this.saveCart();

    return true;
  }

  // Update cart item quantity
  updateQuantity(
    productId: string,
    quantity: number
  ): boolean {

    const item = this.items().find(
      item => item.productId === productId
    );

    if (
      !item ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > item.stockQuantity
    ) {
      return false;
    }

    this.items.update(items =>
      items.map(item =>
        item.productId === productId
          ? { ...item, quantity }
          : item
      )
    );

    this.saveCart();

    return true;
  }

  // Remove individual product
  removeFromCart(productId: string): void {

    this.items.update(items =>
      items.filter(
        item => item.productId !== productId
      )
    );

    this.saveCart();
  }

  // Remove all products
  clearCart(): void {
    this.items.set([]);
    this.saveCart();
  }

  // Get existing product quantity in cart
  getItemQuantity(productId: string): number {

    return this.items().find(
      item => item.productId === productId
    )?.quantity ?? 0;
  }

  // Save cart to browser storage
  private saveCart(): void {

    if (!this.storageReady) {
      return;
    }

    try {
      localStorage.setItem(
        CART_STORAGE_KEY,
        JSON.stringify(this.items())
      );
    } catch {
      console.warn('Unable to save shopping cart.');
    }
  }

  // Restore saved cart
  private loadCart(): void {

    try {
      const savedCart = localStorage.getItem(
        CART_STORAGE_KEY
      );

      if (!savedCart) {
        return;
      }

      const parsedCart: unknown = JSON.parse(savedCart);

      if (Array.isArray(parsedCart)) {
        const validItems = parsedCart.filter(
          (item): item is CartItem =>
            item !== null &&
            typeof item === 'object' &&
            typeof item.productId === 'string' &&
            typeof item.name === 'string' &&
            typeof item.slug === 'string' &&
            typeof item.category === 'string' &&
            (item.imageUrl === null ||
              typeof item.imageUrl === 'string') &&
            typeof item.price === 'number' &&
            Number.isFinite(item.price) &&
            item.price >= 0 &&
            Number.isInteger(item.quantity) &&
            Number.isInteger(item.stockQuantity) &&
            item.quantity > 0 &&
            item.quantity <= item.stockQuantity
        );

        this.items.set(validItems);
      }

    } catch {
      console.warn('Unable to restore shopping cart.');
    }
  }
}
