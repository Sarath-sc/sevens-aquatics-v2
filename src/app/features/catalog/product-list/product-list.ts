
import { AsyncPipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

import {
  map,
  switchMap,
  catchError,
  startWith,
  of,
  defer,
  Observable,
  Subject,
  combineLatest,
} from 'rxjs';

import {
  Breadcrumb,
  BreadcrumbItem,
} from '../../../shared/components/breadcrumb/breadcrumb';

import { ProductCard } from '../../../shared/components/product-card/product-card';
import { ProductCardSkeleton } from '../../../shared/components/product-card-skeleton/product-card-skeleton';

import { Product } from '../../../shared/models/product';
import { LoadingState } from '../../../shared/models/loading-state';

import { ProductService } from '../../../core/services/product';
import { CategoryService } from '../../../core/services/category';

@Component({
  selector: 'app-product-list',
  imports: [
    AsyncPipe,
    Breadcrumb,
    ProductCard,
    ProductCardSkeleton,
  ],
  templateUrl: './product-list.html',
  styleUrl: './product-list.scss',
})
export class ProductList {

  private readonly retry$ = new Subject<void>();

  private readonly route = inject(ActivatedRoute);
  private readonly productService = inject(ProductService);
  private readonly categoryService = inject(CategoryService);

  // Read and normalize category URL segments
  private readonly categoryPath$ = this.route.url.pipe(

    map(segments => {

      const paths = segments.map(segment => segment.path);

      // Backward compatibility for old Fish URLs
      if (paths[0] === 'fish') {
        return ['livestock', ...paths];
      }

      return paths;

    })

  );

  // Check whether the All Products route is active
  private isAllProducts(segments: string[]): boolean {

    return segments.length === 1 &&
      segments[0] === 'products';

  }

  // Resolve selected category
  readonly selectedCategory$ = this.categoryPath$.pipe(

    map(segments =>
      this.isAllProducts(segments)
        ? null
        : this.categoryService.getCategoryByPath(segments)
    )

  );

  // Root category
  readonly category$ = this.categoryPath$.pipe(

    map(segments => segments[0] ?? '')

  );

  // Selected subcategory
  readonly subcategory$ = this.categoryPath$.pipe(

    map(segments =>
      segments.length > 1
        ? segments[segments.length - 1]
        : null
    )

  );

  // Dynamic catalogue heading
  readonly categoryTitle$ = this.categoryPath$.pipe(

    map(segments => {

      if (this.isAllProducts(segments)) {
        return 'All Products';
      }

      return this.categoryService
        .getCategoryByPath(segments)?.name ?? 'Products';

    })

  );

  // Generate hierarchical breadcrumbs
  readonly breadcrumbs$ = this.categoryPath$.pipe(

    map((segments): BreadcrumbItem[] => {

      const items: BreadcrumbItem[] = [
        {
          label: 'Home',
          url: '/',
        },
      ];

      // All Products breadcrumb
      if (this.isAllProducts(segments)) {

        items.push({
          label: 'All Products',
        });

        return items;

      }

      const category =
        this.categoryService.getCategoryByPath(segments);

      if (!category) {

        items.push({
          label: 'Products',
        });

        return items;

      }

      const categoryPath =
        this.categoryService.getCategoryPath(category.id);

      categoryPath.forEach((item, index) => {

        const isLast =
          index === categoryPath.length - 1;

        const url =
          this.categoryService.getCategoryUrl(item.id);

        items.push(
          isLast || !url
            ? { label: item.name }
            : { label: item.name, url }
        );

      });

      return items;

    })

  );

  // Product data and loading state
  readonly productState$: Observable<LoadingState<Product[]>> =
    combineLatest([
      this.categoryPath$,
      this.retry$.pipe(startWith(undefined)),
    ]).pipe(

      switchMap(([segments]) =>

        defer(() => {

          // All Products catalogue
          if (this.isAllProducts(segments)) {
            return this.productService.getProducts();
          }

          // Category-based catalogue
          return this.productService
            .getProductsByCategoryPath(segments);

        }).pipe(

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
                'Unable to load products. Please try again.',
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
