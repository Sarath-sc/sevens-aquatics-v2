
import { Injectable } from '@angular/core';

import {
  Category,
  CategoryNode,
} from '../../shared/models/category';

import { CATEGORIES } from '../../shared/constants/categories';

@Injectable({
  providedIn: 'root',
})
export class CategoryService {

  // Temporary data source until Supabase integration
  private readonly categories: Category[] = CATEGORIES;

  // Get all categories
  getCategories(): Category[] {
    return [...this.categories];
  }

  // Get category by ID
  getCategoryById(categoryId: string): Category | null {
    return this.categories.find(
      category => category.id === categoryId
    ) ?? null;
  }

  // Get active child categories
  getChildren(parentId: string | null): Category[] {
    return this.categories
      .filter(category =>
        category.parentId === parentId &&
        category.isActive
      )
      .sort((a, b) => a.displayOrder - b.displayOrder);
  }

  // Get category hierarchy from root to selected category
  getCategoryPath(categoryId: string): Category[] {

    const path: Category[] = [];
    const visited = new Set<string>();

    let currentCategory = this.getCategoryById(categoryId);

    while (currentCategory) {

      // Prevent circular category relationships
      if (visited.has(currentCategory.id)) {
        return [];
      }

      visited.add(currentCategory.id);
      path.unshift(currentCategory);

      if (currentCategory.parentId === null) {
        return path;
      }

      currentCategory = this.getCategoryById(
        currentCategory.parentId
      );
    }

    return [];
  }

  // Check whether a category and its parents are active
  isCategoryAvailable(categoryId: string): boolean {

    const path = this.getCategoryPath(categoryId);

    return path.length > 0 &&
      path.every(category => category.isActive);
  }

  // Generate nested category URL
  getCategoryUrl(categoryId: string): string | null {

    const path = this.getCategoryPath(categoryId);

    if (!path.length) {
      return null;
    }

    return '/' + path
      .map(category => category.slug)
      .join('/');
  }

  // Find category using URL segments
  getCategoryByPath(segments: string[]): Category | null {

    let parentId: string | null = null;
    let matchedCategory: Category | null = null;

    for (const slug of segments) {

      matchedCategory = this.categories.find(
        category =>
          category.slug === slug &&
          category.parentId === parentId &&
          category.isActive
      ) ?? null;

      if (!matchedCategory) {
        return null;
      }

      parentId = matchedCategory.id;
    }

    return matchedCategory;
  }

  // Get selected category and all active descendants
  getDescendantIds(categoryId: string): string[] {

    if (!this.isCategoryAvailable(categoryId)) {
      return [];
    }

    const visited = new Set<string>();

    const collect = (id: string): void => {

      if (visited.has(id)) {
        return;
      }

      visited.add(id);

      this.getChildren(id).forEach(child => {
        collect(child.id);
      });
    };

    collect(categoryId);

    return [...visited];
  }

  // Build recursive category tree
  private buildTree(
    parentId: string | null = null,
    navigationOnly = false,
    visited = new Set<string>()
  ): CategoryNode[] {

    return this.getChildren(parentId)
      .filter(category =>
        !visited.has(category.id) &&
        (!navigationOnly || category.showInNavigation)
      )
      .map(category => ({
        ...category,

        children: this.buildTree(
          category.id,
          navigationOnly,
          new Set([...visited, category.id])
        ),
      }));
  }

  // Get complete category tree
  getCategoryTree(): CategoryNode[] {
    return this.buildTree();
  }

  // Get navigation category tree
  getNavigationTree(): CategoryNode[] {
    return this.buildTree(null, true);
  }

  // Get categories selected for the homepage
  getHomepageCategories(): Category[] {

    return this.categories
      .filter(category =>
        category.showOnHomepage &&
        this.isCategoryAvailable(category.id)
      )
      .sort((a, b) => a.displayOrder - b.displayOrder);
  }
}
