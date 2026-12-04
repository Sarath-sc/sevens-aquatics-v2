
import {
  Component,
  input,
  computed,
  inject,
  signal,
} from '@angular/core';

import { CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';

import { CartService } from '../../../core/services/cart';
import { ResolvedCombo } from '../../models/combo';

@Component({
  selector: 'app-combo-card',
  imports: [
    CurrencyPipe,
    RouterLink,
  ],
  templateUrl: './combo-card.html',
  styleUrl: './combo-card.scss',
})
export class ComboCard {

  private readonly cartService = inject(CartService);

  // Required combo information
  readonly combo = input.required<ResolvedCombo>();

  // Optional Quick Add functionality
  readonly showQuickAdd = input(true);

  // Customer feedback
  readonly cartMessage = signal<string | null>(null);
  readonly cartError = signal<string | null>(null);

  // Failed image tracking
  readonly failedImages =
    signal<Set<string>>(new Set());

  // Combo details URL
  readonly comboUrl = computed(() =>
    `/combos/${this.combo().slug}`
  );

  // Combo quantity already in cart
  readonly cartQuantity = computed(() =>
    this.cartService.getComboQuantity(
      this.combo().id
    )
  );

  // Remaining combos available to add
  readonly remainingStock = computed(() =>
    this.cartService.getAvailableComboQuantity(
      this.combo()
    )
  );

  // Check combo availability
  readonly canAddToCart = computed(() => {

    const combo = this.combo();

    return (
      combo.isPublished &&
      combo.isActive &&
      combo.isAvailable &&
      combo.isInStock &&
      this.remainingStock() > 0
    );

  });

  // Check whether the combo has a discount
  readonly hasDiscount = computed(() =>
    this.combo().savingsAmount > 0
  );

  // Total products included per combo
  readonly totalProductQuantity = computed(() =>
    this.combo().resolvedItems.reduce(
      (total, item) => total + item.quantity,
      0
    )
  );

  // Dynamic button label
  readonly addToCartLabel = computed(() => {

    const combo = this.combo();

    if (
      !combo.isPublished ||
      !combo.isActive ||
      !combo.isAvailable
    ) {
      return 'Unavailable';
    }

    if (!combo.isInStock) {
      return 'Out of Stock';
    }

    if (this.remainingStock() <= 0) {
      return 'Stock Limit Reached';
    }

    return 'Add Combo to Cart';

  });

  // Quick Add Combo to Cart
  addToCart(): void {

    this.cartMessage.set(null);
    this.cartError.set(null);

    if (!this.canAddToCart()) {

      this.cartError.set(
        'No additional combos are available.'
      );

      return;

    }

    const added = this.cartService.addComboToCart(
      this.combo(),
      1
    );

    if (added) {

      this.cartMessage.set(
        'Combo added to your cart.'
      );

    } else {

      this.cartError.set(
        'Unable to add combo. Please check available stock.'
      );

    }

  }

  // Handle unavailable images
  handleImageError(imageUrl: string): void {

    this.failedImages.update(images => {

      const updatedImages = new Set(images);

      updatedImages.add(imageUrl);

      return updatedImages;

    });

  }

  // Check image availability
  hasImageError(imageUrl: string | null): boolean {

    return (
      !imageUrl ||
      this.failedImages().has(imageUrl)
    );

  }

}
