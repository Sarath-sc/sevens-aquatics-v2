
import { AsyncPipe, CurrencyPipe } from '@angular/common';

import {
  Component,
  inject,
  signal,
  computed,
} from '@angular/core';

import { ActivatedRoute, RouterLink } from '@angular/router';

import {
  Observable,
  map,
  switchMap,
  catchError,
  startWith,
  defer,
  of,
  Subject,
  combineLatest,
  tap,
} from 'rxjs';

import { CartService } from '../../../core/services/cart';
import { ProductService } from '../../../core/services/product';
import { CategoryService } from '../../../core/services/category';

import { Product } from '../../../shared/models/product';
import { Category } from '../../../shared/models/category';
import { LoadingState } from '../../../shared/models/loading-state';

import { ProductGallery } from '../../../shared/components/product-gallery/product-gallery';
import { QuantitySelector } from '../../../shared/components/quantity-selector/quantity-selector';
import { ProductDetailSkeleton } from '../../../shared/components/product-detail-skeleton/product-detail-skeleton';

@Component({
  selector: 'app-product-detail',
  imports: [
    AsyncPipe,
    RouterLink,
    ProductDetailSkeleton,
    ProductGallery,
    CurrencyPipe,
    QuantitySelector,
  ],
  templateUrl: './product-detail.html',
  styleUrl: './product-detail.scss',
})
export class ProductDetail {

  private readonly categoryService =
    inject(CategoryService);

  private readonly cartService =
    inject(CartService);

  private readonly route =
    inject(ActivatedRoute);

  private readonly productService =
    inject(ProductService);

  // Current product
  private readonly currentProduct =
    signal<Product | null>(null);

  // Selected product quantity
  readonly selectedQuantity = signal(1);

  // Cart feedback
  readonly cartMessage = signal<string | null>(null);
  readonly cartError = signal<string | null>(null);

  // Retry trigger
  private readonly retry$ = new Subject<void>();

  // Individual product quantity in cart
  readonly cartQuantity = computed(() => {

    const product = this.currentProduct();

    return product
      ? this.cartService.getItemQuantity(product.id)
      : 0;

  });

  // Total stock used by individual products and combos
  readonly usedStock = computed(() => {

    const product = this.currentProduct();

    return product
      ? this.cartService.getUsedStock(product.id)
      : 0;

  });

  // Remaining inventory available to add
  readonly remainingStock = computed(() => {

    const product = this.currentProduct();

    if (!product) {
      return 0;
    }

    return this.cartService.getRemainingStock(
      product.id,
      product.stockQuantity
    );

  });

  // Keep selected quantity within available stock
  readonly effectiveQuantity = computed(() => {

    const remaining = this.remainingStock();

    if (remaining <= 0) {
      return 0;
    }

    return Math.min(
      Math.max(1, this.selectedQuantity()),
      remaining
    );

  });

  // Add to Cart availability
  readonly canAddToCart = computed(() => {

    const product = this.currentProduct();

    return (
      !!product &&
      product.isPublished &&
      this.remainingStock() > 0 &&
      this.effectiveQuantity() > 0
    );

  });

  // Dynamic Add to Cart button label
  readonly addToCartLabel = computed(() => {

    const product = this.currentProduct();

    if (!product || !product.isPublished) {
      return 'Unavailable';
    }

    if (product.stockQuantity <= 0) {
      return 'Out of Stock';
    }

    if (this.remainingStock() <= 0) {
      return 'Stock Limit Reached';
    }

    return 'Add to Cart';

  });

  // Read product slug from URL
  readonly productSlug$ = this.route.paramMap.pipe(

    map(params => params.get('slug') ?? '')

  );

  // Fetch product details and manage loading state
  readonly productState$: Observable<LoadingState<Product>> =
    combineLatest([

      this.productSlug$,

      this.retry$.pipe(startWith(undefined)),

    ]).pipe(

      switchMap(([slug]) =>

        defer(() => {

          // Reset previous product state
          this.currentProduct.set(null);
          this.cartMessage.set(null);
          this.cartError.set(null);

          return this.productService
            .getProductBySlug(slug);

        }).pipe(

          tap(product => {

            this.currentProduct.set(product ?? null);

            this.selectedQuantity.set(
              this.remainingStock() > 0 ? 1 : 0
            );

          }),

          map((product): LoadingState<Product> =>

            product
              ? {
                  status: 'success',
                  data: product,
                }
              : {
                  status: 'empty',
                }

          ),

          catchError(() =>

            of<LoadingState<Product>>({
              status: 'error',
              message:
                'Unable to load product details. Please try again.',
            })

          ),

          startWith<LoadingState<Product>>({
            status: 'loading',
          })

        )

      )

    );

  // Retry failed product requests
  retryProduct(): void {
    this.retry$.next();
  }

  // Update quantity within shared available stock
  updateQuantity(
    quantity: number,
    stockQuantity: number
  ): void {

    const maximum = Math.min(
      stockQuantity,
      this.remainingStock()
    );

    if (
      Number.isSafeInteger(quantity) &&
      quantity >= 1 &&
      quantity <= maximum
    ) {

      this.selectedQuantity.set(quantity);

      this.cartMessage.set(null);
      this.cartError.set(null);

    }

  }

  // Add selected product to shopping cart
  addToCart(product: Product): void {

    this.cartMessage.set(null);
    this.cartError.set(null);

    if (
      this.currentProduct()?.id !== product.id ||
      !this.canAddToCart()
    ) {

      this.cartError.set(
        'No additional stock is available to add.'
      );

      return;

    }

    const quantity = this.effectiveQuantity();

    const added = this.cartService.addToCart(
      product,
      quantity
    );

    if (added) {

      this.cartMessage.set(
        'Product added to your cart successfully.'
      );

      // Reset quantity after successful addition
      this.selectedQuantity.set(
        this.remainingStock() > 0 ? 1 : 0
      );

    } else {

      this.cartError.set(
        'Unable to add product. Please check available stock.'
      );

    }

  }

  // Get complete product category hierarchy
  getProductCategoryPath(
    product: Product
  ): Category[] {

    if (product.categoryId) {

      return this.categoryService.getCategoryPath(
        product.categoryId
      );

    }

    // Backward compatibility for existing products
    const categories =
      this.categoryService.getCategories();

    const parentCategory = categories.find(

      category =>
        category.slug === product.category

    );

    if (!parentCategory) {
      return [];
    }

    const subcategory = categories.find(

      category =>
        category.slug === product.subcategory &&
        category.parentId === parentCategory.id

    );

    return this.categoryService.getCategoryPath(
      subcategory?.id ?? parentCategory.id
    );

  }

  // Get category navigation URL
  getCategoryUrl(categoryId: string): string | null {

    return this.categoryService.getCategoryUrl(
      categoryId
    );

  }

}
