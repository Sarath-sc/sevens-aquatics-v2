
import { Component, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { CartService } from '../../core/services/cart';
import { CategoryService } from '../../core/services/category';

import { CategoryNode } from '../../shared/models/category';

// Recursive navigation structure
interface NavigationItem {
  label: string;
  route: string;
  children: NavigationItem[];
}

@Component({
  selector: 'app-header',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './header.html',
  styleUrl: './header.scss',
})
export class Header {

  private readonly cartService = inject(CartService);
  private readonly categoryService = inject(CategoryService);

  // Header state
  readonly isMenuOpen = signal(false);
  readonly isSearchOpen = signal(false);

  // Main mobile category
  readonly expandedCategory = signal<string | null>(null);

  // Nested mobile categories
  readonly expandedSubcategories = signal<string[]>([]);

  // Reactive cart item count
  readonly cartCount = this.cartService.cartCount;

  // Dynamic navigation items
  readonly navigationItems: NavigationItem[] = [

    {
      label: 'Home',
      route: '/',
      children: [],
    },

    ...this.categoryService
      .getNavigationTree()
      .map(category => this.createNavigationItem(category)),

    {
      label: 'Offers',
      route: '/offers',
      children: [],
    },

    {
      label: 'Contact',
      route: '/contact',
      children: [],
    },

  ];

  // Convert category tree into nested navigation items
  private createNavigationItem(
    category: CategoryNode
  ): NavigationItem {

    const route =
      this.categoryService.getCategoryUrl(category.id) ?? '/';

    return {
      label: category.name,
      route,
      children: category.children.map(child =>
        this.createNavigationItem(child)
      ),
    };

  }

  // Expand or collapse main mobile category
  toggleCategory(categoryRoute: string): void {

    this.expandedCategory.update(currentCategory =>
      currentCategory === categoryRoute
        ? null
        : categoryRoute
    );

    this.expandedSubcategories.set([]);

  }

  // Expand or collapse nested mobile categories
  toggleSubcategory(categoryRoute: string): void {

    this.expandedSubcategories.update(categories =>
      categories.includes(categoryRoute)
        ? categories.filter(route => route !== categoryRoute)
        : [...categories, categoryRoute]
    );

  }

  // Check nested category expansion
  isSubcategoryExpanded(categoryRoute: string): boolean {

    return this.expandedSubcategories()
      .includes(categoryRoute);

  }

  // Toggle mobile menu
  toggleMenu(): void {

    if (this.isMenuOpen()) {
      this.closeMenu();
    } else {
      this.isMenuOpen.set(true);
    }

  }

  // Close mobile menu and reset expanded categories
  closeMenu(): void {

    this.isMenuOpen.set(false);
    this.expandedCategory.set(null);
    this.expandedSubcategories.set([]);

  }

  // Toggle mobile search
  toggleSearch(): void {

    this.isSearchOpen.update(isOpen => !isOpen);

  }

}
