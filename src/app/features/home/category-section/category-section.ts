import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { CategoryService } from '../../../core/services/category';

interface HomepageCategory {
  id: string;
  name: string;
  description: string;
  imageUrl: string;
  route: string;
}

@Component({
  selector: 'app-category-section',
  imports: [RouterLink],
  templateUrl: './category-section.html',
  styleUrl: './category-section.scss',
})
export class CategorySection {

  // Track unavailable category images
  readonly failedImages = signal<Set<string>>(new Set());

  private readonly categoryService = inject(CategoryService);

  // Temporary fallback images and descriptions
  private readonly categoryContent: Record<
    string,
    { description: string; imageUrl: string }
  > = {
      livestock: {
        description: 'Fish, shrimp, snails & more',
        imageUrl: 'categories/livestock.webp',
      },
      plants: {
        description: 'Beautiful aquatic plants',
        imageUrl: 'categories/plants.webp',
      },
      mosses: {
        description: 'Premium aquarium mosses',
        imageUrl: 'categories/mosses.webp',
      },
      supplies: {
        description: 'Food, tools & accessories',
        imageUrl: 'categories/supplies.webp',
      },
    };

  // Dynamic homepage categories
  readonly categories: HomepageCategory[] = [

    ...this.categoryService
      .getHomepageCategories()
      .map(category => ({
        id: category.id,
        name: category.name,

        description:
          category.description ||
          this.categoryContent[category.slug]?.description ||
          'Explore our collection',

        imageUrl:
          category.imageUrl ||
          this.categoryContent[category.slug]?.imageUrl ||
          '',

        route:
          this.categoryService.getCategoryUrl(category.id) ||
          '/',
      })),

    // Offers - managed separately by our marketing system
    {
      id: 'offers',
      name: 'Offers',
      description: 'Special deals & combos',
      imageUrl: 'categories/offers.webp',
      route: '/offers',
    },

  ];

  // Handle image loading errors
  handleImageError(categoryId: string): void {
    this.failedImages.update(images => {
      const updatedImages = new Set(images);

      updatedImages.add(categoryId);

      return updatedImages;
    });
  }

  // Check whether an image failed to load
  hasImageError(categoryId: string): boolean {
    return this.failedImages().has(categoryId);
  }

}
