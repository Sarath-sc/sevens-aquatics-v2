
import { Component, inject } from '@angular/core';
import { AsyncPipe } from '@angular/common';
import { RouterLink } from '@angular/router';

import {
  Observable,
  Subject,
  startWith,
  switchMap,
  defer,
  map,
  catchError,
  of,
} from 'rxjs';

import { ProductService } from '../../../core/services/product';

import { Product } from '../../../shared/models/product';
import { LoadingState } from '../../../shared/models/loading-state';

import { ProductCard } from '../../../shared/components/product-card/product-card';

import { ProductCardSkeleton } from '../../../shared/components/product-card-skeleton/product-card-skeleton';

@Component({
  selector: 'app-featured-products',
  imports: [
    AsyncPipe,
    RouterLink,
    ProductCard,
    ProductCardSkeleton,
  ],
  templateUrl: './featured-products.html',
  styleUrl: './featured-products.scss',
})
export class FeaturedProducts {

  private readonly productService = inject(ProductService);

  private readonly retry$ = new Subject<void>();

  // Maximum number of featured products
  private readonly featuredProductLimit = 8;

  // Featured products and loading state
  readonly productState$: Observable<LoadingState<Product[]>> =
    this.retry$.pipe(

      startWith(undefined),

      switchMap(() =>

        defer(() =>
          this.productService.getFeaturedProducts(
            this.featuredProductLimit
          )
        ).pipe(

          map((products): LoadingState<Product[]> =>
            products.length > 0
              ? {
                  status: 'success',
                  data: products,
                }
              : {
                  status: 'empty',
                }
          ),

          catchError(() =>
            of<LoadingState<Product[]>>({
              status: 'error',
              message:
                'Unable to load featured products. Please try again.',
            })
          ),

          startWith<LoadingState<Product[]>>({
            status: 'loading',
          })

        )

      )

    );

  // Retry failed product requests
  retryProducts(): void {
    this.retry$.next();
  }

}
