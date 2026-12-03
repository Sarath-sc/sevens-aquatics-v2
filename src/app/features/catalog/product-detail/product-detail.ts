
import { AsyncPipe, CurrencyPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { CartService } from '../../../core/services/cart';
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
  tap
} from 'rxjs';

import { ProductService } from '../../../core/services/product';
import { Product } from '../../../shared/models/product';
import { LoadingState } from '../../../shared/models/loading-state';

import { ProductGallery } from '../../../shared/components/product-gallery/product-gallery';


import { QuantitySelector } from '../../../shared/components/quantity-selector/quantity-selector';

import { ProductDetailSkeleton } from '../../../shared/components/product-detail-skeleton/product-detail-skeleton';
import { CategoryService } from '../../../core/services/category';
import { Category } from '../../../shared/models/category';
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
  private readonly categoryService = inject(CategoryService);
  private readonly cartService = inject(CartService);
  private readonly route = inject(ActivatedRoute);
  private readonly productService = inject(ProductService);

  // Selected product quantity
  readonly selectedQuantity = signal(1);

  readonly cartMessage = signal<string | null>(null);
  readonly cartError = signal<string | null>(null);
  // Retry trigger
  private readonly retry$ = new Subject<void>();

  // Read product slug from URL
  readonly productSlug$ = this.route.paramMap.pipe(
    map((params) => params.get('slug') ?? '')
  );

  // Fetch product details and manage loading state
  readonly productState$: Observable<LoadingState<Product>> =
    combineLatest([
      this.productSlug$,
      this.retry$.pipe(startWith(undefined)),
    ]).pipe(
      switchMap(([slug]) =>
        defer(() =>
          this.productService.getProductBySlug(slug)
        ).pipe(
          tap((product) => {
            this.selectedQuantity.set(
              product && product.stockQuantity > 0 ? 1 : 0
            );
          }),
          map((product): LoadingState<Product> =>
            product
              ? { status: 'success', data: product }
              : { status: 'empty' }
          ),

          catchError(() =>
            of<LoadingState<Product>>({
              status: 'error',
              message: 'Unable to load product details. Please try again.',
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


  // Update quantity within available stock
  updateQuantity(quantity: number, stockQuantity: number): void {
    if (
      Number.isInteger(quantity) &&
      quantity >= 1 &&
      quantity <= stockQuantity
    ) {
      this.selectedQuantity.set(quantity);
    }
  }


  // Add selected product to the shopping cart
  addToCart(product: Product): void {
    this.cartMessage.set(null);
    this.cartError.set(null);

    const quantity = this.selectedQuantity();

    const added = this.cartService.addToCart(
      product,
      quantity
    );

    if (added) {
      this.cartMessage.set(
        'Product added to your cart successfully.'
      );
    } else {
      this.cartError.set(
        'Unable to add product. Please check the available stock and cart quantity.'
      );
    }
  }



  // Get the complete product category hierarchy
  getProductCategoryPath(product: Product): Category[] {

    if (product.categoryId) {
      return this.categoryService.getCategoryPath(
        product.categoryId
      );
    }

    // Backward compatibility for existing products
    const categories = this.categoryService.getCategories();

    const parentCategory = categories.find(
      category => category.slug === product.category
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
    return this.categoryService.getCategoryUrl(categoryId);
  }


}
