
import {
  Injectable,
  inject,
} from '@angular/core';

import {
  Observable,
  combineLatest,
  map,
  catchError,
  defer,
  of,
  take,
  timeout,
} from 'rxjs';

import { ProductService } from './product';
import { ComboService } from './combo';

import { Product } from '../../shared/models/product';
import { ResolvedCombo } from '../../shared/models/combo';
import { CartItem } from '../../shared/models/cart-item';

import {
  CartValidationIssue,
  CartItemValidationResult,
  CartInventoryValidation,
  CartValidationPricing,
  CartValidationResult,
  CartValidationStatus,
} from '../../shared/models/cart-validation';

@Injectable({
  providedIn: 'root',
})
export class CartValidationService {

  private readonly productService =
    inject(ProductService);

  private readonly comboService =
    inject(ComboService);

  // Convert currency to paise
  private toPaise(amount: number): number {

    return Math.round(amount * 100);

  }

  // Convert paise to currency
  private fromPaise(amount: number): number {

    return amount / 100;

  }

  // Create independent cart item copies
  private cloneItems(items: CartItem[]): CartItem[] {

    return items.map(item => ({

      ...item,

      ...(item.comboItems
        ? {
            comboItems: item.comboItems.map(
              component => ({ ...component })
            ),
          }
        : {}),

    }));

  }

  // Validate requested quantity
  private isValidQuantity(quantity: number): boolean {

    return Number.isSafeInteger(quantity) &&
      quantity > 0;

  }

  // Validate product price
  private isValidPrice(price: number): boolean {

    return Number.isFinite(price) &&
      price >= 0 &&
      Number.isSafeInteger(this.toPaise(price));

  }

  // Validate available stock
  private isValidStock(stock: number): boolean {

    return Number.isSafeInteger(stock) &&
      stock >= 0;

  }

  // Calculate subtotal
  private calculateSubtotal(items: CartItem[]): number {

    return this.fromPaise(

      items.reduce((total, item) => {

        if (
          !this.isValidPrice(item.price) ||
          !this.isValidQuantity(item.quantity)
        ) {

          return total;

        }

        return total +
          this.toPaise(item.price) * item.quantity;

      }, 0)

    );

  }

  // Calculate total combo savings
  private calculateSavings(items: CartItem[]): number {

    return this.fromPaise(

      items.reduce((total, item) => {

        if (
          item.itemType !== 'combo' ||
          item.regularPrice === undefined ||
          !this.isValidPrice(item.regularPrice) ||
          !this.isValidPrice(item.price) ||
          !this.isValidQuantity(item.quantity)
        ) {

          return total;

        }

        const savings = Math.max(

          0,

          this.toPaise(item.regularPrice) -
          this.toPaise(item.price)

        );

        return total +
          savings * item.quantity;

      }, 0)

    );

  }

  // Create pricing comparison
  private calculatePricing(

    originalItems: CartItem[],

    updatedItems: CartItem[]

  ): CartValidationPricing {

    const previousSubtotal =
      this.calculateSubtotal(originalItems);

    const currentSubtotal =
      this.calculateSubtotal(updatedItems);

    const previousSavings =
      this.calculateSavings(originalItems);

    const currentSavings =
      this.calculateSavings(updatedItems);

    const subtotalDifference = this.fromPaise(

      this.toPaise(currentSubtotal) -
      this.toPaise(previousSubtotal)

    );

    const savingsDifference = this.fromPaise(

      this.toPaise(currentSavings) -
      this.toPaise(previousSavings)

    );

    return {

      previousSubtotal,

      currentSubtotal,

      subtotalDifference,

      previousSavings,

      currentSavings,

      savingsDifference,

      hasPriceChanges:
        subtotalDifference !== 0 ||
        savingsDifference !== 0,

    };

  }

  // Validate complete cart using current service data
  validateCart(

    items: CartItem[]

  ): Observable<CartValidationResult> {

    const originalItems = this.cloneItems(items);

    // Empty cart
    if (originalItems.length === 0) {

      return of({

        status: 'valid',

        originalItems: [],

        updatedItems: [],

        itemResults: [],

        inventoryResults: [],

        issues: [],

        pricing: this.calculatePricing([], []),

        hasChanges: false,

        hasWarnings: false,

        hasErrors: false,

        requiresReview: false,

        canCheckout: false,

        validatedAt: new Date().toISOString(),

      });

    }

    return combineLatest([

      defer(() =>
        this.productService.getProducts()
      ),

      defer(() =>
        this.comboService.getCombos()
      ),

    ]).pipe(

      // Take the latest available data once
      take(1),

      // Prevent indefinite loading
      timeout(10000),

      map(([products, combos]) =>

        this.validateAgainstCurrentData(

          originalItems,

          products,

          combos

        )

      ),

      catchError(() =>

        of(
          this.createErrorResult(originalItems)
        )

      )

    );

  }

  // Validate individual cart entries
  private validateAgainstCurrentData(

    originalItems: CartItem[],

    products: Product[],

    combos: ResolvedCombo[]

  ): CartValidationResult {

    const productMap = new Map(

      products.map(product => [

        product.id,

        product,

      ] as const)

    );

    const comboMap = new Map(

      combos.map(combo => [

        combo.id,

        combo,

      ] as const)

    );

    const itemResults: CartItemValidationResult[] =
      originalItems.map(item => {

        if (item.itemType === 'combo') {

          return this.validateComboItem(

            item,

            comboMap

          );

        }

        return this.validateProductItem(

          item,

          productMap

        );

      });

    const issues: CartValidationIssue[] =
      itemResults.flatMap(result => result.issues);

    // Keep unavailable items visible in the cart
    // Customers must explicitly remove them
    const updatedItems = itemResults.map(result =>

      result.updatedItem ??
      result.originalItem

    );

    // Validate shared product inventory
    const inventoryResults =
      this.validateSharedInventory(

        itemResults,

        productMap

      );

    for (const inventory of inventoryResults) {

      if (!inventory.isValid) {

        issues.push({

          type: 'shared-stock-exceeded',

          severity: 'error',

          productId: inventory.productId,

          itemName: inventory.productName,

          requestedQuantity:
            inventory.totalRequiredQuantity,

          availableQuantity:
            inventory.availableStock,

          message:
            `Combined cart quantity for ${inventory.productName} ` +
            `exceeds available stock. ` +
            `Required: ${inventory.totalRequiredQuantity}, ` +
            `Available: ${inventory.availableStock}.`,

          requiresReview: false,

          blocksCheckout: true,

        });

      }

    }

    const pricing = this.calculatePricing(

      originalItems,

      updatedItems

    );

    // Detect individual price changes even when
    // multiple changes cancel out in the subtotal
    pricing.hasPriceChanges =
      pricing.hasPriceChanges ||

      issues.some(issue =>

        issue.type === 'price-changed' ||
        issue.type === 'combo-savings-changed'

      );

    const hasChanges = itemResults.some(
      result => result.hasChanges
    );

    const hasWarnings = issues.some(
      issue => issue.severity === 'warning'
    );

    const hasErrors = issues.some(
      issue => issue.severity === 'error'
    );

    const requiresReview = issues.some(
      issue => issue.requiresReview
    );

    const blocksCheckout = issues.some(
      issue => issue.blocksCheckout
    );

    let status: CartValidationStatus = 'valid';

    if (blocksCheckout || hasErrors) {

      status = 'invalid';

    } else if (requiresReview) {

      status = 'review-required';

    }

    return {

      status,

      originalItems,

      updatedItems,

      itemResults,

      inventoryResults,

      issues,

      pricing,

      hasChanges,

      hasWarnings,

      hasErrors,

      requiresReview,

      canCheckout:

        originalItems.length > 0 &&

        !hasErrors &&

        !blocksCheckout &&

        !requiresReview,

      validatedAt: new Date().toISOString(),

    };

  }

  // Validate individual product
  private validateProductItem(

    item: CartItem,

    productMap: Map<string, Product>

  ): CartItemValidationResult {

    const issues: CartValidationIssue[] = [];

    const product = productMap.get(
      item.productId
    );

    // Product missing or unpublished
    if (!product || !product.isPublished) {

      issues.push({

        type: 'product-unavailable',

        severity: 'error',

        cartItemId: item.productId,

        productId: item.productId,

        itemName: item.name,

        message:
          `${item.name} is no longer available. Please remove it from your cart.`,

        requiresReview: false,

        blocksCheckout: true,

      });

      return this.createItemResult(

        item,

        null,

        issues,

        false

      );

    }

    // Invalid current product data
    if (
      !this.isValidPrice(product.price) ||
      !this.isValidStock(product.stockQuantity)
    ) {

      issues.push({

        type: 'validation-failed',

        severity: 'error',

        cartItemId: item.productId,

        productId: item.productId,

        itemName: item.name,

        message:
          `Unable to verify current pricing or stock for ${item.name}.`,

        requiresReview: false,

        blocksCheckout: true,

      });

      return this.createItemResult(

        item,

        null,

        issues,

        false

      );

    }

    // Validate quantity
    this.validateItemQuantity(

      item,

      product.stockQuantity,

      issues

    );

    // Detect price change
    this.detectPriceChange(

      item,

      product.price,

      issues

    );

    // Detect stock change
    this.detectStockChange(

      item,

      product.stockQuantity,

      issues

    );

    // Detect product detail changes
    if (

      item.name !== product.name ||

      item.slug !== product.slug ||

      item.category !== product.category ||

      item.imageUrl !== product.imageUrl

    ) {

      issues.push({

        type: 'product-details-changed',

        severity: 'info',

        cartItemId: item.productId,

        productId: product.id,

        itemName: product.name,

        message:
          `Product information for ${product.name} has been updated.`,

        requiresReview: false,

        blocksCheckout: false,

      });

    }

    const updatedItem: CartItem = {

      ...item,

      name: product.name,

      slug: product.slug,

      category: product.category,

      imageUrl: product.imageUrl,

      price: this.fromPaise(
        this.toPaise(product.price)
      ),

      stockQuantity: product.stockQuantity,

    };

    return this.createItemResult(

      item,

      updatedItem,

      issues,

      true

    );

  }

  // Validate combo offer
  private validateComboItem(

    item: CartItem,

    comboMap: Map<string, ResolvedCombo>

  ): CartItemValidationResult {

    const issues: CartValidationIssue[] = [];

    const combo = item.comboId

      ? comboMap.get(item.comboId)

      : undefined;

    // Combo missing, expired or disabled
    if (

      !combo ||

      !combo.isAvailable ||

      !combo.isPublished ||

      !combo.isActive

    ) {

      issues.push({

        type: 'combo-unavailable',

        severity: 'error',

        cartItemId: item.productId,

        comboId: item.comboId,

        itemName: item.name,

        message:
          `${item.name} has expired or is no longer available. Please remove it from your cart.`,

        requiresReview: false,

        blocksCheckout: true,

      });

      return this.createItemResult(

        item,

        null,

        issues,

        false

      );

    }

    // Validate current combo data
    if (

      !this.isValidPrice(combo.price) ||

      !this.isValidPrice(combo.regularPrice) ||

      !this.isValidStock(combo.availableQuantity) ||

      !combo.resolvedItems.length

    ) {

      issues.push({

        type: 'validation-failed',

        severity: 'error',

        cartItemId: item.productId,

        comboId: combo.id,

        itemName: item.name,

        message:
          `Unable to verify current details for ${item.name}.`,

        requiresReview: false,

        blocksCheckout: true,

      });

      return this.createItemResult(

        item,

        null,

        issues,

        false

      );

    }

    // Validate combo quantity
    this.validateItemQuantity(

      item,

      combo.availableQuantity,

      issues

    );

    // Detect combo price change
    this.detectPriceChange(

      item,

      combo.price,

      issues

    );

    // Detect combo stock change
    this.detectStockChange(

      item,

      combo.availableQuantity,

      issues

    );

    // Compare combo contents
    const previousContents =

      (item.comboItems ?? [])

        .map(component => ({

          productId: component.productId,

          quantity: component.quantity,

        }))

        .sort((a, b) =>

          a.productId.localeCompare(b.productId)

        );

    const currentContents =

      combo.resolvedItems

        .map(component => ({

          productId: component.productId,

          quantity: component.quantity,

        }))

        .sort((a, b) =>

          a.productId.localeCompare(b.productId)

        );

    if (

      JSON.stringify(previousContents) !==

      JSON.stringify(currentContents)

    ) {

      issues.push({

        type: 'combo-content-changed',

        severity: 'warning',

        cartItemId: item.productId,

        comboId: combo.id,

        itemName: combo.name,

        message:
          `The products or quantities included in ${combo.name} have changed. Please review the updated combo.`,

        requiresReview: true,

        blocksCheckout: false,

      });

    }

    // Detect savings changes
    const previousSavings = Math.max(

      0,

      this.toPaise(item.regularPrice ?? item.price) -

      this.toPaise(item.price)

    );

    const currentSavings =
      this.toPaise(combo.savingsAmount);

    if (previousSavings !== currentSavings) {

      issues.push({

        type: 'combo-savings-changed',

        severity: 'warning',

        cartItemId: item.productId,

        comboId: combo.id,

        itemName: combo.name,

        message:
          `The savings for ${combo.name} have changed. Please review the updated offer.`,

        requiresReview: true,

        blocksCheckout: false,

      });

    }

    // Detect combo information changes
    if (

      item.name !== combo.name ||

      item.slug !== combo.slug ||

      item.imageUrl !== combo.imageUrl

    ) {

      issues.push({

        type: 'product-details-changed',

        severity: 'info',

        cartItemId: item.productId,

        comboId: combo.id,

        itemName: combo.name,

        message:
          `Information for ${combo.name} has been updated.`,

        requiresReview: false,

        blocksCheckout: false,

      });

    }

    // Create refreshed combo cart item
    const updatedItem: CartItem = {

      ...item,

      itemType: 'combo',

      comboId: combo.id,

      name: combo.name,

      slug: combo.slug,

      imageUrl: combo.imageUrl,

      price: combo.price,

      regularPrice: combo.regularPrice,

      savingsAmount: combo.savingsAmount,

      stockQuantity: combo.availableQuantity,

      comboItems: combo.resolvedItems.map(
        component => ({

          productId: component.productId,

          name: component.name,

          slug: component.slug,

          imageUrl: component.imageUrl,

          quantity: component.quantity,

          unitPrice: component.unitPrice,

          stockQuantity: component.stockQuantity,

        })
      ),

    };

    return this.createItemResult(

      item,

      updatedItem,

      issues,

      true

    );

  }

  // Validate cart item quantity
  private validateItemQuantity(

    item: CartItem,

    availableStock: number,

    issues: CartValidationIssue[]

  ): void {

    if (!this.isValidQuantity(item.quantity)) {

      issues.push({

        type: 'invalid-quantity',

        severity: 'error',

        cartItemId: item.productId,

        itemName: item.name,

        requestedQuantity: item.quantity,

        message:
          `Invalid quantity for ${item.name}. Please update your cart.`,

        requiresReview: false,

        blocksCheckout: true,

      });

      return;

    }

    if (item.quantity > availableStock) {

      issues.push({

        type: 'insufficient-stock',

        severity: 'error',

        cartItemId: item.productId,

        itemName: item.name,

        requestedQuantity: item.quantity,

        availableQuantity: availableStock,

        message:

          availableStock === 0

            ? `${item.name} is currently out of stock.`

            : `Only ${availableStock} units of ${item.name} are available. Please reduce the quantity.`,

        requiresReview: false,

        blocksCheckout: true,

      });

    }

  }

  // Detect changed selling price
  private detectPriceChange(

    item: CartItem,

    currentPrice: number,

    issues: CartValidationIssue[]

  ): void {

    if (

      this.toPaise(item.price) ===

      this.toPaise(currentPrice)

    ) {

      return;

    }

    issues.push({

      type: 'price-changed',

      severity: 'warning',

      cartItemId: item.productId,

      itemName: item.name,

      previousPrice: item.price,

      currentPrice,

      message:
        `The price of ${item.name} has changed. Please review the updated price.`,

      requiresReview: true,

      blocksCheckout: false,

    });

  }

  // Detect changed stock information
  private detectStockChange(

    item: CartItem,

    currentStock: number,

    issues: CartValidationIssue[]

  ): void {

    if (item.stockQuantity === currentStock) {

      return;

    }

    issues.push({

      type: 'stock-changed',

      severity: 'info',

      cartItemId: item.productId,

      itemName: item.name,

      previousStock: item.stockQuantity,

      currentStock,

      message:
        `Stock information for ${item.name} has been updated.`,

      requiresReview: false,

      blocksCheckout: false,

    });

  }

  // Validate shared inventory across products and combos
  private validateSharedInventory(

    itemResults: CartItemValidationResult[],

    productMap: Map<string, Product>

  ): CartInventoryValidation[] {

    const inventory = new Map<

      string,

      {
        individualQuantity: number;
        comboQuantity: number;
      }

    >();

    for (const result of itemResults) {

      const item = result.updatedItem;

      // Unavailable items already block checkout
      if (

        !item ||

        !this.isValidQuantity(item.quantity)

      ) {

        continue;

      }

      // Combo component inventory
      if (item.itemType === 'combo') {

        for (const component of item.comboItems ?? []) {

          const usage = inventory.get(
            component.productId
          ) ?? {

            individualQuantity: 0,

            comboQuantity: 0,

          };

          usage.comboQuantity +=

            component.quantity *

            item.quantity;

          inventory.set(

            component.productId,

            usage

          );

        }

      } else {

        // Individual product inventory
        const usage = inventory.get(
          item.productId
        ) ?? {

          individualQuantity: 0,

          comboQuantity: 0,

        };

        usage.individualQuantity += item.quantity;

        inventory.set(

          item.productId,

          usage

        );

      }

    }

    return Array.from(inventory.entries()).map(

      ([productId, usage]) => {

        const product = productMap.get(productId);

        const availableStock =

          product &&

          product.isPublished &&

          this.isValidStock(product.stockQuantity)

            ? product.stockQuantity

            : 0;

        const totalRequiredQuantity =

          usage.individualQuantity +

          usage.comboQuantity;

        return {

          productId,

          productName:
            product?.name ?? productId,

          availableStock,

          individualQuantity:
            usage.individualQuantity,

          comboQuantity:
            usage.comboQuantity,

          totalRequiredQuantity,

          remainingStock: Math.max(

            0,

            availableStock -
            totalRequiredQuantity

          ),

          isValid:

            Number.isSafeInteger(
              totalRequiredQuantity
            ) &&

            totalRequiredQuantity <=
              availableStock,

        };

      }

    );

  }

  // Create individual item validation result
  private createItemResult(

    originalItem: CartItem,

    updatedItem: CartItem | null,

    issues: CartValidationIssue[],

    isAvailable: boolean

  ): CartItemValidationResult {

    const requiresReview = issues.some(
      issue => issue.requiresReview
    );

    const blocksCheckout = issues.some(
      issue => issue.blocksCheckout
    );

    return {

      cartItemId: originalItem.productId,

      originalItem,

      updatedItem,

      issues,

      isAvailable,

      isValid:

        isAvailable &&

        !blocksCheckout &&

        !requiresReview &&

        !issues.some(
          issue => issue.severity === 'error'
        ),

      hasChanges:

        updatedItem !== null &&

        JSON.stringify(originalItem) !==

        JSON.stringify(updatedItem),

      requiresReview,

      blocksCheckout,

    };

  }

  // Handle failed validation requests
  private createErrorResult(

    items: CartItem[]

  ): CartValidationResult {

    const issue: CartValidationIssue = {

      type: 'validation-failed',

      severity: 'error',

      message:
        'Unable to verify current prices and stock. Please try again before checkout.',

      requiresReview: false,

      blocksCheckout: true,

    };

    return {

      status: 'error',

      originalItems: items,

      updatedItems: this.cloneItems(items),

      itemResults: [],

      inventoryResults: [],

      issues: [issue],

      pricing: this.calculatePricing(

        items,

        items

      ),

      hasChanges: false,

      hasWarnings: false,

      hasErrors: true,

      requiresReview: false,

      canCheckout: false,

      validatedAt: null,

    };

  }

}
