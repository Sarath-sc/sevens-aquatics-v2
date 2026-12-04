
import {
  Component,
  input,
  computed,
  inject,
  signal,
} from '@angular/core';

import { RouterLink } from '@angular/router';

import { Product } from '../../models/product';
import { CartService } from '../../../core/services/cart';

@Component({
  selector: 'app-product-card',
  imports: [RouterLink],
  templateUrl: './product-card.html',
  styleUrl: './product-card.scss',
})
export class ProductCard {

  private readonly cartService = inject(CartService);

  // Product input
  readonly product = input.required<Product>();

  // Optional Quick Add to Cart functionality
  readonly showQuickAdd = input(true);

  // Product image error handling
  readonly failedImageUrl = signal<string | null>(null);

  readonly hasImageError = computed(() =>
    this.failedImageUrl() === this.product().imageUrl
  );

  // Product stock availability
  readonly isInStock = computed(
    () => this.product().stockQuantity > 0
  );

  // Product details URL
  readonly productUrl = computed(
    () => `/products/${this.product().slug}`
  );

  // Current product quantity in the shopping cart
  readonly cartQuantity = computed(() =>
    this.cartService.getItemQuantity(
      this.product().id
    )
  );

  // Remaining quantity available to add
  readonly remainingStock = computed(() =>
    this.cartService.getRemainingStock(
      this.product().id,
      this.product().stockQuantity
    )
  );

  // Check whether Quick Add is available
  readonly canAddToCart = computed(() =>
    this.product().isPublished &&
    this.isInStock() &&
    this.remainingStock() > 0
  );

  // Dynamic button label
  readonly addToCartLabel = computed(() => {

    if (!this.isInStock()) {
      return 'Out of Stock';
    }

    if (!this.product().isPublished) {
      return 'Unavailable';
    }

    if (this.remainingStock() <= 0) {
      return 'Stock Limit Reached';
    }

    return 'Add to Cart';

  });

  // Cart feedback
  readonly cartMessage = signal<string | null>(null);
  readonly cartError = signal<string | null>(null);

  // Quick Add to Cart
  addToCart(): void {

    this.cartMessage.set(null);
    this.cartError.set(null);

    if (!this.canAddToCart()) {
      return;
    }

    const added = this.cartService.addToCart(
      this.product(),
      1
    );

    if (added) {

      this.cartMessage.set('Added to cart');

    } else {

      this.cartError.set(
        'Unable to add product. Please check available stock.'
      );

    }

  }

  // Handle unavailable product images
  handleImageError(): void {
    this.failedImageUrl.set(this.product().imageUrl);
  }

}
