
import {
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';

import {
  AsyncPipe,
  CurrencyPipe,
} from '@angular/common';

import {
  ActivatedRoute,
  RouterLink,
} from '@angular/router';

import {
  Observable,
  Subject,
  combineLatest,
  startWith,
  switchMap,
  map,
  tap,
  catchError,
  distinctUntilChanged,
  of,
} from 'rxjs';

import { ComboService } from '../../../core/services/combo';
import { CartService } from '../../../core/services/cart';

import { ResolvedCombo } from '../../../shared/models/combo';
import { LoadingState } from '../../../shared/models/loading-state';

import { QuantitySelector } from '../../../shared/components/quantity-selector/quantity-selector';

@Component({
  selector: 'app-combo-detail',
  imports: [
    AsyncPipe,
    CurrencyPipe,
    RouterLink,
    QuantitySelector,
  ],
  templateUrl: './combo-detail.html',
  styleUrl: './combo-detail.scss',
})
export class ComboDetail {

  private readonly route = inject(ActivatedRoute);

  private readonly comboService =
    inject(ComboService);

  private readonly cartService =
    inject(CartService);

  // Retry trigger
  private readonly retry$ = new Subject<void>();

  // Current combo
  readonly currentCombo =
    signal<ResolvedCombo | null>(null);

  // Selected combo quantity
  readonly selectedQuantity = signal(1);

  // Customer feedback
  readonly cartMessage = signal<string | null>(null);

  readonly cartError = signal<string | null>(null);

  // Image gallery
  readonly selectedImage = signal<string | null>(null);

  readonly failedImages =
    signal<Set<string>>(new Set());

  // Current combo route slug
  private readonly slug$ = this.route.paramMap.pipe(

    map(params => params.get('slug') ?? ''),

    distinctUntilChanged()

  );

  // Combo details loading state
  readonly comboState$:
    Observable<LoadingState<ResolvedCombo>> =

    combineLatest([

      this.slug$,

      this.retry$.pipe(
        startWith(undefined)
      ),

    ]).pipe(

      switchMap(([slug]) => {

        this.resetPage();

        return this.comboService
          .getComboBySlug(slug)
          .pipe(

            tap(combo => {

              this.currentCombo.set(combo);

              if (
                this.selectedImage() &&
                !this.galleryImages().includes(
                  this.selectedImage()!
                )
              ) {

                this.selectedImage.set(null);

              }

            }),

            map((combo): LoadingState<ResolvedCombo> =>

              combo

                ? {
                    status: 'success',
                    data: combo,
                  }

                : {
                    status: 'empty',
                  }

            ),

            catchError(() => {

              this.currentCombo.set(null);

              return of<LoadingState<ResolvedCombo>>({

                status: 'error',

                message:
                  'Unable to load combo details. Please try again.',

              });

            }),

            startWith<LoadingState<ResolvedCombo>>({

              status: 'loading',

            })

          );

      })

    );

  // Available combo gallery images
  readonly galleryImages = computed(() => {

    const combo = this.currentCombo();

    if (!combo) {
      return [];
    }

    const images = [

      combo.imageUrl,

      ...(combo.galleryImages ?? []),

    ].filter(
      (image): image is string =>
        typeof image === 'string' &&
        image.trim().length > 0
    );

    return [...new Set(images)];

  });

  // Main display image
  readonly activeImage = computed(() => {

    const validImages = this.galleryImages().filter(
      image => !this.failedImages().has(image)
    );

    const selected = this.selectedImage();

    if (selected && validImages.includes(selected)) {

      return selected;

    }

    return validImages[0] ?? null;

  });

  // Quantity already added to cart
  readonly cartQuantity = computed(() => {

    const combo = this.currentCombo();

    return combo

      ? this.cartService.getComboQuantity(
          combo.id
        )

      : 0;

  });

  // Remaining stock after shared inventory usage
  readonly remainingStock = computed(() => {

    const combo = this.currentCombo();

    return combo

      ? this.cartService.getAvailableComboQuantity(
          combo
        )

      : 0;

  });

  // Effective quantity within available stock
  readonly effectiveQuantity = computed(() => {

    const remaining = this.remainingStock();

    if (remaining <= 0) {

      return 0;

    }

    return Math.max(

      1,

      Math.min(
        this.selectedQuantity(),
        remaining
      )

    );

  });

  // Number of product units included per combo
  readonly totalProductQuantity = computed(() => {

    const combo = this.currentCombo();

    return combo?.resolvedItems.reduce(

      (total, item) => total + item.quantity,

      0

    ) ?? 0;

  });

  // Total component units for selected quantity
  readonly selectedProductQuantity = computed(() =>

    this.totalProductQuantity() *
    this.effectiveQuantity()

  );

  // Check discount availability
  readonly hasDiscount = computed(() =>

    (this.currentCombo()?.savingsAmount ?? 0) > 0

  );

  // Selected quantity offer subtotal
  readonly selectedSubtotal = computed(() => {

    const combo = this.currentCombo();

    if (!combo) {
      return 0;
    }

    return (

      Math.round(combo.price * 100) *
      this.effectiveQuantity()

    ) / 100;

  });

  // Selected quantity regular subtotal
  readonly selectedRegularSubtotal = computed(() => {

    const combo = this.currentCombo();

    if (!combo) {
      return 0;
    }

    return (

      Math.round(combo.regularPrice * 100) *
      this.effectiveQuantity()

    ) / 100;

  });

  // Total savings for selected quantity
  readonly selectedSavings = computed(() => {

    const combo = this.currentCombo();

    if (!combo) {
      return 0;
    }

    return (

      Math.round(combo.savingsAmount * 100) *
      this.effectiveQuantity()

    ) / 100;

  });

  // Validate Add to Cart availability
  readonly canAddToCart = computed(() => {

    const combo = this.currentCombo();

    return !!combo &&

      combo.isPublished &&

      combo.isActive &&

      combo.isAvailable &&

      combo.isInStock &&

      this.effectiveQuantity() > 0 &&

      this.effectiveQuantity() <=
        this.remainingStock();

  });

  // Dynamic Add to Cart button label
  readonly addToCartLabel = computed(() => {

    const combo = this.currentCombo();

    if (!combo || !combo.isAvailable) {

      return 'Currently Unavailable';

    }

    if (!combo.isInStock) {

      return 'Out of Stock';

    }

    if (this.remainingStock() <= 0) {

      return 'Stock Limit Reached';

    }

    return 'Add Combo to Cart';

  });

  // Update selected combo quantity
  updateQuantity(quantity: number): void {

    this.cartMessage.set(null);

    this.cartError.set(null);

    if (!Number.isSafeInteger(quantity)) {

      return;

    }

    const remaining = this.remainingStock();

    if (remaining <= 0) {

      this.selectedQuantity.set(1);

      return;

    }

    this.selectedQuantity.set(

      Math.max(
        1,
        Math.min(quantity, remaining)
      )

    );

  }

  // Add selected combo quantity to cart
  addToCart(): void {

    this.cartMessage.set(null);

    this.cartError.set(null);

    const combo = this.currentCombo();

    const quantity = this.effectiveQuantity();

    if (!combo || !this.canAddToCart()) {

      this.cartError.set(
        'The selected combo quantity is not available.'
      );

      return;

    }

    const added = this.cartService.addComboToCart(

      combo,

      quantity

    );

    if (added) {

      this.cartMessage.set(

        quantity === 1

          ? 'Combo added to your cart.'

          : `${quantity} combos added to your cart.`

      );

      this.selectedQuantity.set(1);

    } else {

      this.cartError.set(

        'Unable to add combo. Please check available stock.'

      );

    }

  }

  // Select gallery image
  selectImage(imageUrl: string): void {

    if (

      this.galleryImages().includes(imageUrl) &&

      !this.failedImages().has(imageUrl)

    ) {

      this.selectedImage.set(imageUrl);

    }

  }

  // Handle broken images
  handleImageError(imageUrl: string): void {

    this.failedImages.update(images => {

      const updatedImages = new Set(images);

      updatedImages.add(imageUrl);

      return updatedImages;

    });

  }

  // Check whether image failed
  hasImageError(imageUrl: string | null): boolean {

    return !imageUrl ||
      this.failedImages().has(imageUrl);

  }

  // Retry loading combo details
  retryCombo(): void {

    this.retry$.next();

  }

  // Reset page when navigating between combos
  private resetPage(): void {

    this.currentCombo.set(null);

    this.selectedQuantity.set(1);

    this.selectedImage.set(null);

    this.failedImages.set(new Set());

    this.cartMessage.set(null);

    this.cartError.set(null);

  }

}
