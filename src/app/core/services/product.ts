
import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';

import { Product } from '../../shared/models/product';
import { CategoryService } from './category';

@Injectable({
  providedIn: 'root',
})
export class ProductService {

  private readonly categoryService = inject(CategoryService);

  // Temporary data source until Supabase integration
  private readonly products: Product[] = [
    {
      id: 'test-001',
      name: 'Blue Mosaic Guppy (Demo)',
      slug: 'blue-mosaic-guppy',

      // New hierarchical category relationship
      categoryId: 'guppies',

      // Existing category fields for backward compatibility
      category: 'fish',
      subcategory: 'guppies',

      description: 'Temporary product for testing the website.',
      careInformation: 'Sample care information for layout testing.',

      price: 150,
      stockQuantity: 10,
      isFeatured: true,
      featuredDisplayOrder: 1,
      imageUrl: 'demo-products/guppy-1.webp',

      galleryImages: [
        'demo-products/guppy-2.webp',
        'demo-products/guppy-3.webp',
      ],

      isPublished: true,
    },
  ];

  // Resolve category ID for new and existing products
  private resolveCategoryId(product: Product): string | null {

    if (product.categoryId) {
      return product.categoryId;
    }

    const categories = this.categoryService.getCategories();

    const parentCategory = categories.find(
      category => category.slug === product.category
    );

    if (!parentCategory) {
      return null;
    }

    if (product.subcategory) {

      const subcategory = categories.find(
        category =>
          category.slug === product.subcategory &&
          category.parentId === parentCategory.id
      );

      return subcategory?.id ?? null;
    }

    return parentCategory.id;
  }

  // Check product visibility
  private isProductAvailable(product: Product): boolean {

    if (!product.isPublished) {
      return false;
    }

    const categoryId = this.resolveCategoryId(product);

    return categoryId !== null &&
      this.categoryService.isCategoryAvailable(categoryId);
  }

  // Get all available products
  getProducts(): Observable<Product[]> {

    return of(
      this.products.filter(product =>
        this.isProductAvailable(product)
      )
    );
  }

  // Get products from a category and all its descendants
  getProductsByCategoryId(
    categoryId: string
  ): Observable<Product[]> {

    const descendantIds = new Set(
      this.categoryService.getDescendantIds(categoryId)
    );

    return of(
      this.products.filter(product => {

        const productCategoryId =
          this.resolveCategoryId(product);

        return this.isProductAvailable(product) &&
          productCategoryId !== null &&
          descendantIds.has(productCategoryId);

      })
    );
  }

  // Get products using nested category URL segments
  getProductsByCategoryPath(
    segments: string[]
  ): Observable<Product[]> {

    const category =
      this.categoryService.getCategoryByPath(segments);

    return category
      ? this.getProductsByCategoryId(category.id)
      : of([]);
  }

  // Existing category method - backward compatibility
  getProductsByCategory(
    category: string
  ): Observable<Product[]> {

    const matchedCategory =
      this.categoryService.getCategories().find(
        item => item.slug === category
      );

    return matchedCategory
      ? this.getProductsByCategoryId(matchedCategory.id)
      : of([]);
  }

  // Existing subcategory method - backward compatibility
  getProductsBySubcategory(
    category: string,
    subcategory: string
  ): Observable<Product[]> {

    const categories = this.categoryService.getCategories();

    const parentCategory = categories.find(
      item => item.slug === category
    );

    if (!parentCategory) {
      return of([]);
    }

    const matchedCategory = categories.find(
      item =>
        item.slug === subcategory &&
        item.parentId === parentCategory.id
    );

    return matchedCategory
      ? this.getProductsByCategoryId(matchedCategory.id)
      : of([]);
  }

  // Get individual product by slug
  getProductBySlug(
    slug: string
  ): Observable<Product | null> {

    return of(
      this.products.find(product =>
        this.isProductAvailable(product) &&
        product.slug === slug
      ) ?? null
    );
  }

  // Search available products and category hierarchy
  searchProducts(query: string): Observable<Product[]> {

    const searchTerm = query.trim().toLowerCase();

    return of(
      this.products.filter(product => {

        if (!this.isProductAvailable(product)) {
          return false;
        }

        const categoryId = this.resolveCategoryId(product);

        const categoryNames = categoryId
          ? this.categoryService
            .getCategoryPath(categoryId)
            .map(category => category.name)
            .join(' ')
          : '';

        const searchableText = [
          product.name,
          product.category,
          product.subcategory ?? '',
          product.description ?? '',
          categoryNames,
        ].join(' ').toLowerCase();

        return searchableText.includes(searchTerm);

      })
    );
  }



  // Get featured products for the homepage
  getFeaturedProducts(limit = 8): Observable<Product[]> {

    return of(
      this.products
        .filter(product =>
          this.isProductAvailable(product) &&
          product.isFeatured === true
        )
        .sort((a, b) =>
          (a.featuredDisplayOrder ?? Number.MAX_SAFE_INTEGER) -
          (b.featuredDisplayOrder ?? Number.MAX_SAFE_INTEGER)
        )
        .slice(0, limit)
    );

  }

}
