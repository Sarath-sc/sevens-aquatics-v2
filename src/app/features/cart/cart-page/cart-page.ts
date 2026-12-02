
import { Component, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';

import { CartService } from '../../../core/services/cart';
import { CartItem } from '../../../shared/models/cart-item';
import { QuantitySelector } from '../../../shared/components/quantity-selector/quantity-selector';

@Component({
  selector: 'app-cart-page',
  imports: [
    CurrencyPipe,
    RouterLink,
    QuantitySelector,
  ],
  templateUrl: './cart-page.html',
  styleUrl: './cart-page.scss',
})
export class CartPage {

  private readonly cartService = inject(CartService);

  // Reactive shopping cart state
  readonly cartItems = this.cartService.cartItems;
  readonly cartCount = this.cartService.cartCount;
  readonly subtotal = this.cartService.subtotal;
  readonly isEmpty = this.cartService.isEmpty;

  // Customer feedback
  readonly errorMessage = signal<string | null>(null);

  // Clear cart confirmation
  readonly showClearConfirmation = signal(false);

  // Track failed product images
  readonly failedImages = signal<Set<string>>(new Set());

  // Update product quantity
  updateQuantity(item: CartItem, quantity: number): void {
    this.errorMessage.set(null);

    const updated = this.cartService.updateQuantity(
      item.productId,
      quantity
    );

    if (!updated) {
      this.errorMessage.set(
        'Quantity exceeds available stock.'
      );
    }
  }

  // Remove individual product
  removeItem(productId: string): void {
    this.cartService.removeFromCart(productId);
    this.errorMessage.set(null);
  }

  // Request clear cart confirmation
  requestClearCart(): void {
    this.showClearConfirmation.set(true);
  }

  // Cancel clear cart
  cancelClearCart(): void {
    this.showClearConfirmation.set(false);
  }

  // Confirm and clear cart
  confirmClearCart(): void {
    this.cartService.clearCart();
    this.showClearConfirmation.set(false);
    this.errorMessage.set(null);
  }

  // Handle broken product images
  handleImageError(productId: string): void {
    this.failedImages.update(images => {
      const updatedImages = new Set(images);
      updatedImages.add(productId);
      return updatedImages;
    });
  }

  // Check image availability
  hasImageError(productId: string): boolean {
    return this.failedImages().has(productId);
  }
}
