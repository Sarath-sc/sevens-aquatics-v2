
import {
  Component,
  inject,
  signal,
  computed,
  effect,
  untracked,
  DestroyRef,
} from '@angular/core';

import { CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';

import {
  takeUntilDestroyed,
} from '@angular/core/rxjs-interop';

import { CartService } from '../../../core/services/cart';
import { CartItem } from '../../../shared/models/cart-item';

import {
  CartValidationIssue,
} from '../../../shared/models/cart-validation';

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

  private readonly cartService =
    inject(CartService);

  private readonly destroyRef =
    inject(DestroyRef);

  // Reactive shopping cart state
  readonly cartItems = this.cartService.cartItems;

  readonly cartCount = this.cartService.cartCount;

  readonly subtotal = this.cartService.subtotal;

  readonly isEmpty = this.cartService.isEmpty;

  readonly isReady = this.cartService.isReady;

  // Reactive validation state
  readonly validationStatus =
    this.cartService.validationStatus;

  readonly validationResult =
    this.cartService.latestValidationResult;

  readonly validationIssues =
    this.cartService.validationIssues;

  readonly isValidating =
    this.cartService.isValidating;

  readonly requiresReview =
    this.cartService.requiresReview;

  readonly hasValidationErrors =
    this.cartService.hasValidationErrors;

  // Customer feedback
  readonly errorMessage =
    signal<string | null>(null);

  readonly successMessage =
    signal<string | null>(null);

  // Clear cart confirmation
  readonly showClearConfirmation =
    signal(false);

  // Track failed product and combo images
  readonly failedImages =
    signal<Set<string>>(new Set());

  // Total individual product quantity
  readonly individualProductCount = computed(() =>

    this.cartItems()

      .filter(item => item.itemType !== 'combo')

      .reduce(
        (total, item) => total + item.quantity,
        0
      )

  );

  // Total combo quantity
  readonly comboCount = computed(() =>

    this.cartItems()

      .filter(item => item.itemType === 'combo')

      .reduce(
        (total, item) => total + item.quantity,
        0
      )

  );

  // Calculate total combo savings
  readonly totalSavings = computed(() =>

    this.cartItems()

      .filter(item => item.itemType === 'combo')

      .reduce(

        (total, item) =>

          total +

          Math.round(
            this.getItemSavings(item) * 100
          ) * item.quantity,

        0

      ) / 100

  );

  // Current pricing comparison
  readonly validationPricing = computed(() =>

    this.validationResult()?.pricing ?? null

  );

  // Updated subtotal after validation
  readonly updatedSubtotal = computed(() =>

    this.validationPricing()?.currentSubtotal ??

    this.subtotal()

  );

  // Updated savings after validation
  readonly updatedSavings = computed(() =>

    this.validationPricing()?.currentSavings ??

    this.totalSavings()

  );

  // Subtotal difference
  readonly subtotalDifference = computed(() =>

    this.validationPricing()?.subtotalDifference ?? 0

  );

  // Absolute subtotal difference for display
  readonly absoluteSubtotalDifference = computed(() =>

    Math.abs(this.subtotalDifference())

  );

  // Validation warnings
  readonly warningIssues = computed(() =>

    this.validationIssues().filter(

      issue => issue.severity === 'warning'

    )

  );

  // Blocking validation issues
  readonly blockingIssues = computed(() =>

    this.validationIssues().filter(

      issue =>
        issue.blocksCheckout ||
        issue.severity === 'error'

    )

  );

  // Informational validation messages
  readonly informationalIssues = computed(() =>

    this.validationIssues().filter(

      issue => issue.severity === 'info'

    )

  );

  // Cart items requiring customer review
  readonly reviewItems = computed(() =>

    this.validationResult()?.itemResults.filter(

      result => result.requiresReview

    ) ?? []

  );

  // Validation status visibility
  readonly showValidationPanel = computed(() =>

    this.isReady() &&

    !this.isEmpty() &&

    (

      this.isValidating() ||

      this.validationStatus() !== 'valid' ||

      this.validationIssues().length > 0

    )

  );

  // Check inventory issues across the cart
  readonly hasInventoryIssues = computed(() =>

    this.cartService.hasInventoryIssues() ||

    this.validationIssues().some(issue =>

      issue.type === 'insufficient-stock' ||

      issue.type === 'shared-stock-exceeded'

    )

  );

  // Checkout requires successful live validation
  readonly canCheckout =
    this.cartService.canCheckout;

  // Customer can accept changed prices and contents
  readonly canAcceptChanges = computed(() =>

    this.isReady() &&

    !this.isEmpty() &&

    !this.isValidating() &&

    this.requiresReview() &&

    this.validationStatus() !== 'error'

  );

  // Dynamic checkout button text
  readonly checkoutButtonLabel = computed(() => {

    if (!this.isReady()) {

      return 'Loading Cart...';

    }

    if (this.isValidating()) {

      return 'Checking Availability...';

    }

    if (this.requiresReview()) {

      return 'Review Cart Changes';

    }

    if (this.validationStatus() === 'error') {

      return 'Retry Cart Validation';

    }

    if (
      this.hasInventoryIssues() ||
      this.hasValidationErrors()
    ) {

      return 'Resolve Cart Issues';

    }

    if (!this.canCheckout()) {

      return 'Verify Cart';

    }

    return 'Proceed to Checkout';

  });

  constructor() {

    // Validate automatically after browser storage
    // has been restored and after cart changes.
    effect(() => {

      const ready = this.isReady();

      const empty = this.isEmpty();

      const status = this.validationStatus();

      if (

        !ready ||

        empty ||

        status !== 'idle'

      ) {

        return;

      }

      untracked(() => {

        this.validateCart();

      });

    });

  }

  // Validate cart against current service data
  validateCart(): void {

    if (

      !this.isReady() ||

      this.isEmpty() ||

      this.isValidating()

    ) {

      return;

    }

    this.errorMessage.set(null);

    this.cartService.validateCart()

      .pipe(

        takeUntilDestroyed(this.destroyRef)

      )

      .subscribe({

        next: result => {

          // Ignore outdated validation responses
          if (!result) {

            return;

          }

          if (result.status === 'error') {

            this.errorMessage.set(

              'Unable to verify current cart details. ' +
              'Please try again.'

            );

            return;

          }

          if (

            result.status === 'valid' &&

            result.hasChanges

          ) {

            this.successMessage.set(

              'Your cart information has been updated.'

            );

          }

        },

        error: () => {

          this.errorMessage.set(

            'Cart validation failed. Please try again.'

          );

        },

      });

  }

  // Retry failed validation
  retryValidation(): void {

    this.errorMessage.set(null);

    this.successMessage.set(null);

    this.validateCart();

  }

  // Accept updated pricing and combo contents
  acceptCartChanges(): void {

    if (!this.canAcceptChanges()) {

      return;

    }

    this.errorMessage.set(null);

    this.successMessage.set(null);

    const accepted =
      this.cartService.acceptValidationChanges();

    if (!accepted) {

      this.errorMessage.set(

        'Cart information has changed. ' +
        'Please verify your cart again.'

      );

      return;

    }

    this.successMessage.set(

      'Updated cart details accepted.'

    );

    // Fresh validation before enabling checkout
    this.validateCart();

  }

  // Check whether item is a combo
  isCombo(item: CartItem): boolean {

    return item.itemType === 'combo';

  }

  // Get product or combo details route
  getItemRoute(item: CartItem): string[] {

    return this.isCombo(item)

      ? ['/combos', item.slug]

      : ['/products', item.slug];

  }

  // Calculate savings per combo
  getItemSavings(item: CartItem): number {

    if (

      !this.isCombo(item) ||

      item.regularPrice === undefined ||

      !Number.isFinite(item.regularPrice)

    ) {

      return 0;

    }

    return Math.max(

      0,

      Math.round(

        (item.regularPrice - item.price) * 100

      ) / 100

    );

  }

  // Calculate total savings for cart entry
  getItemTotalSavings(item: CartItem): number {

    return (

      Math.round(this.getItemSavings(item) * 100)

      * item.quantity

    ) / 100;

  }

  // Get validation issues for a specific cart item
  getItemIssues(
    item: CartItem
  ): CartValidationIssue[] {

    return this.validationIssues().filter(issue => {

      if (issue.cartItemId === item.productId) {

        return true;

      }

      if (

        issue.type !== 'shared-stock-exceeded' ||

        !issue.productId

      ) {

        return false;

      }

      if (this.isCombo(item)) {

        return item.comboItems?.some(

          component =>

            component.productId === issue.productId

        ) ?? false;

      }

      return item.productId === issue.productId;

    });

  }

  // Check whether cart item is unavailable
  isItemUnavailable(item: CartItem): boolean {

    return this.getItemIssues(item).some(issue =>

      issue.type === 'product-unavailable' ||

      issue.type === 'combo-unavailable'

    );

  }

  // Check whether cart item requires review
  doesItemRequireReview(item: CartItem): boolean {

    return this.getItemIssues(item).some(

      issue => issue.requiresReview

    );

  }

  // Check whether item has blocking issues
  hasItemValidationErrors(item: CartItem): boolean {

    return this.getItemIssues(item).some(

      issue =>

        issue.blocksCheckout ||

        issue.severity === 'error'

    );

  }

  // Get proposed updated item
  getUpdatedItem(item: CartItem): CartItem | null {

    return this.validationResult()

      ?.itemResults.find(

        result => result.cartItemId === item.productId

      )

      ?.updatedItem ?? null;

  }

  // Maximum quantity based on shared inventory
  getMaxQuantity(item: CartItem): number {

    if (this.isItemUnavailable(item)) {

      return 0;

    }

    return this.cartService.getMaxItemQuantity(

      item.productId

    );

  }

  // Quantity selector maximum
  // Allow quantity reduction even if stock decreased
  getQuantitySelectorMax(item: CartItem): number {

    return Math.max(

      item.quantity,

      this.getMaxQuantity(item)

    );

  }

  // Check whether cart item exceeds available stock
  hasStockIssue(item: CartItem): boolean {

    return (

      item.quantity > this.getMaxQuantity(item) ||

      this.getItemIssues(item).some(issue =>

        issue.type === 'insufficient-stock' ||

        issue.type === 'shared-stock-exceeded'

      )

    );

  }

  // Update individual product or combo quantity
  updateQuantity(

    item: CartItem,

    quantity: number

  ): void {

    this.errorMessage.set(null);

    this.successMessage.set(null);

    // Prevent increasing unavailable items
    if (

      this.isItemUnavailable(item) &&

      quantity > item.quantity

    ) {

      this.errorMessage.set(

        'This item is no longer available. ' +
        'Please remove it from your cart.'

      );

      return;

    }

    const updated =

      this.cartService.updateQuantity(

        item.productId,

        quantity

      );

    if (!updated) {

      this.errorMessage.set(

        'Quantity exceeds available stock. ' +

        'Please check your products and combo quantities.'

      );

      return;

    }

    // CartService invalidates previous validation.
    // The constructor effect automatically revalidates.

  }

  // Remove individual product or combo
  removeItem(productId: string): void {

    this.errorMessage.set(null);

    this.successMessage.set(null);

    this.cartService.removeFromCart(productId);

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

    this.successMessage.set(null);

  }

  // Handle broken product or combo images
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
