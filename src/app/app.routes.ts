
import { Routes } from '@angular/router';

// Reusable catalogue component loader
const loadProductList = () =>
  import('./features/catalog/product-list/product-list')
    .then((m) => m.ProductList);

export const routes: Routes = [

  // Homepage
  {
    path: '',
    pathMatch: 'full',
    title: 'Home | SEVENS Aquatics & Pets',
    loadComponent: () =>
      import('./features/home/home')
        .then((m) => m.Home),
  },

  // Backward compatibility - existing Fish URLs
  {
    path: 'fish',
    pathMatch: 'full',
    redirectTo: 'livestock/fish',
  },
  {
    path: 'fish/:subcategory',
    pathMatch: 'full',
    redirectTo: 'livestock/fish/:subcategory',
  },

  // Livestock catalogue
  {
    path: 'livestock',
    loadComponent: loadProductList,
  },
  {
    path: 'livestock/:subcategory',
    loadComponent: loadProductList,
  },
  {
    path: 'livestock/:subcategory/:variety',
    loadComponent: loadProductList,
  },

  // Plants catalogue
  {
    path: 'plants',
    loadComponent: loadProductList,
  },
  {
    path: 'plants/:subcategory',
    loadComponent: loadProductList,
  },

  // Mosses catalogue
  {
    path: 'mosses',
    loadComponent: loadProductList,
  },
  {
    path: 'mosses/:subcategory',
    loadComponent: loadProductList,
  },

  // Supplies catalogue
  {
    path: 'supplies',
    loadComponent: loadProductList,
  },
  {
    path: 'supplies/:subcategory',
    loadComponent: loadProductList,
  },

  // Product details
  {
    path: 'products/:slug',
    loadComponent: () =>
      import('./features/catalog/product-detail/product-detail')
        .then((m) => m.ProductDetail),
  },

  // Shopping Cart
  {
    path: 'cart',
    loadComponent: () =>
      import('./features/cart/cart-page/cart-page')
        .then((m) => m.CartPage),
  },

  // Checkout
  {
    path: 'checkout',
    loadComponent: () =>
      import('./features/checkout/checkout-page/checkout-page')
        .then((m) => m.CheckoutPage),
  },

  // Unknown routes
  {
    path: '**',
    redirectTo: '',
  },

];
