
import {
  Injectable,
  signal,
  computed,
  inject,
  afterNextRender,
} from '@angular/core';

import {
  Observable,
  defer,
  map,
  of,
  tap,
  finalize,
} from 'rxjs';

import { CartValidationService } from './cart-validation';

import { Product } from '../../shared/models/product';

import {
  CartItem,
  CartComboItem,
  CartStockUsage,
} from '../../shared/models/cart-item';

import {
  ResolvedCombo,
} from '../../shared/models/combo';

import {
  CartValidationResult,
  CartValidationStatus,
} from '../../shared/models/cart-validation';

const CART_STORAGE_KEY = 'sevens-aquatics-cart';

@Injectable({
  providedIn: 'root',
})
export class CartService {

  private readonly cartValidationService =
    inject(CartValidationService);

  // Private cart state
  private readonly items = signal<CartItem[]>([]);

  private readonly storageReady = signal(false);

  // Cart revision tracking
  private cartRevision = 0;

  private validationRequestId = 0;

  // Private validation state
  private readonly validationState =
    signal<CartValidationStatus>('idle');

  private readonly validationResult =
    signal<CartValidationResult | null>(null);

  // Public cart state
  readonly cartItems = this.items.asReadonly();

  readonly isReady =
    this.storageReady.asReadonly();

  // Public validation state
  readonly validationStatus =
    this.validationState.asReadonly();

  readonly latestValidationResult =
    this.validationResult.asReadonly();

  readonly isValidating = computed(() =>
    this.validationState() === 'validating'
  );

  readonly requiresReview = computed(() =>
    this.validationResult()?.requiresReview ?? false
  );

  readonly validationIssues = computed(() =>
    this.validationResult()?.issues ?? []
  );

  readonly hasValidationErrors = computed(() =>
    this.validationResult()?.hasErrors ?? false
  );

  // Total number of cart units
  readonly cartCount = computed(() =>
    this.items().reduce(
      (total, item) => total + item.quantity,
      0
    )
  );

  // Cart subtotal
  readonly subtotal = computed(() =>
    this.items().reduce(
      (total, item) =>
        total +
        Math.round(item.price * 100) *
        item.quantity,
      0
    ) / 100
  );

  readonly isEmpty = computed(() =>
    this.items().length === 0
  );

  // Shared inventory usage
  readonly stockUsage = computed(() =>
    this.calculateStockUsage(this.items())
  );

  // Current snapshot inventory validity
  readonly hasInventoryIssues = computed(() =>
    !this.validateInventory(this.items())
  );

  // Checkout permission after successful validation
  readonly canCheckout = computed(() =>

    this.storageReady() &&

    !this.isEmpty() &&

    !this.isValidating() &&

    this.validationState() === 'valid' &&

    this.validationResult()?.canCheckout === true &&

    !this.hasInventoryIssues()

  );

  constructor() {

    afterNextRender(() => {

      this.loadCart();

      this.storageReady.set(true);

    });

  }

  // Create independent item copies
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

  // Invalidate previous validation results
  private invalidateValidation(): void {

    this.cartRevision++;

    this.validationRequestId++;

    this.validationState.set('idle');

    this.validationResult.set(null);

  }

  // Update cart and invalidate previous validation
  private commitCart(items: CartItem[]): void {

    this.invalidateValidation();

    this.items.set(
      this.cloneItems(items)
    );

    this.saveCart();

  }

  // Check whether cart has changed since validation
  private matchesCurrentCart(
    items: CartItem[]
  ): boolean {

    return JSON.stringify(this.items()) ===
      JSON.stringify(items);

  }

  // Validate cart against current service data
  validateCart():
    Observable<CartValidationResult | null> {

    return defer(() => {

      if (!this.storageReady()) {

        return of(null);

      }

      const requestId =
        ++this.validationRequestId;

      const revision = this.cartRevision;

      const originalItems =
        this.cloneItems(this.items());

      this.validationResult.set(null);

      this.validationState.set('validating');

      return this.cartValidationService
        .validateCart(originalItems)
        .pipe(

          map(result => {

            // Ignore outdated validation responses
            if (

              requestId !==
                this.validationRequestId ||

              revision !== this.cartRevision ||

              !this.matchesCurrentCart(
                originalItems
              )

            ) {

              return null;

            }

            return result;

          }),

          tap(result => {

            if (!result) {

              return;

            }

            // Automatically refresh non-sensitive changes
            // only when customer review is not required.
            if (

              result.status !== 'error' &&

              !result.requiresReview &&

              result.hasChanges

            ) {

              this.items.set(
                this.cloneItems(
                  result.updatedItems
                )
              );

              this.cartRevision++;

              this.saveCart();

            }

            this.validationResult.set(result);

            this.validationState.set(
              result.status
            );

          }),

          finalize(() => {

            // Reset loading state if request is cancelled
            if (

              requestId ===
                this.validationRequestId &&

              this.validationState() ===
                'validating'

            ) {

              this.validationState.set('idle');

            }

          })

        );

    });

  }

  // Accept updated prices and combo contents
  acceptValidationChanges(): boolean {

    const result = this.validationResult();

    if (

      !this.storageReady() ||

      this.isValidating() ||

      !result ||

      !result.requiresReview ||

      result.status === 'error' ||

      !this.matchesCurrentCart(
        result.originalItems
      )

    ) {

      return false;

    }

    // Preserve quantities and unavailable items.
    // Customer must resolve remaining stock issues.
    const updatedItems = this.cloneItems(
      result.updatedItems
    );

    this.commitCart(updatedItems);

    // A fresh validation must succeed before checkout.
    return true;

  }

  // Dismiss previous validation result
  dismissValidation(): void {

    this.invalidateValidation();

  }

  // Generate unique combo cart identifier
  getComboCartId(comboId: string): string {

    return `combo:${comboId}`;

  }

  // Calculate shared inventory usage
  private calculateStockUsage(

    items: CartItem[]

  ): Map<string, CartStockUsage> {

    const usage =
      new Map<string, CartStockUsage>();

    const addUsage = (

      productId: string,

      quantity: number,

      isCombo: boolean

    ): void => {

      const current = usage.get(productId) ?? {

        productId,

        individualQuantity: 0,

        comboQuantity: 0,

        totalQuantity: 0,

      };

      if (isCombo) {

        current.comboQuantity += quantity;

      } else {

        current.individualQuantity += quantity;

      }

      current.totalQuantity =

        current.individualQuantity +

        current.comboQuantity;

      usage.set(productId, current);

    };

    for (const item of items) {

      if (item.itemType === 'combo') {

        for (
          const component of item.comboItems ?? []
        ) {

          addUsage(

            component.productId,

            component.quantity * item.quantity,

            true

          );

        }

      } else {

        addUsage(

          item.productId,

          item.quantity,

          false

        );

      }

    }

    return usage;

  }

  // Total product units used by cart
  getUsedStock(productId: string): number {

    return this.stockUsage().get(productId)
      ?.totalQuantity ?? 0;

  }

  // Remaining product stock
  getRemainingStock(

    productId: string,

    stockQuantity: number

  ): number {

    return Math.max(

      0,

      stockQuantity -
        this.getUsedStock(productId)

    );

  }

  // Remaining combos that can be added
  getAvailableComboQuantity(

    combo: ResolvedCombo

  ): number {

    if (

      !combo.isAvailable ||

      !combo.isInStock ||

      !combo.resolvedItems.length

    ) {

      return 0;

    }

    let available = combo.availableQuantity;

    for (const component of combo.resolvedItems) {

      if (

        !Number.isSafeInteger(
          component.quantity
        ) ||

        component.quantity < 1

      ) {

        return 0;

      }

      const remaining = this.getRemainingStock(

        component.productId,

        component.stockQuantity

      );

      available = Math.min(

        available,

        Math.floor(
          remaining / component.quantity
        )

      );

    }

    return Math.max(0, available);

  }

  // Add individual product
  addToCart(

    product: Product,

    quantity: number = 1

  ): boolean {

    if (

      !this.storageReady() ||

      !product.isPublished ||

      !Number.isSafeInteger(quantity) ||

      quantity < 1 ||

      !Number.isFinite(product.price) ||

      product.price < 0 ||

      !Number.isSafeInteger(
        product.stockQuantity
      ) ||

      product.stockQuantity < 0

    ) {

      return false;

    }

    const remaining = this.getRemainingStock(

      product.id,

      product.stockQuantity

    );

    if (quantity > remaining) {

      return false;

    }

    const existingItem = this.items().find(

      item => item.productId === product.id

    );

    // Preserve existing price until customer review
    const cartItem: CartItem = {

      itemType: 'product',

      productId: product.id,

      name: product.name,

      slug: product.slug,

      category: product.category,

      imageUrl: product.imageUrl,

      price: existingItem?.price ?? product.price,

      quantity:

        (existingItem?.quantity ?? 0) +
        quantity,

      stockQuantity: product.stockQuantity,

    };

    return this.upsertItem(cartItem);

  }

  // Add combo offer
  addComboToCart(

    combo: ResolvedCombo,

    quantity: number = 1

  ): boolean {

    if (

      !this.storageReady() ||

      !combo.isPublished ||

      !combo.isActive ||

      !combo.isAvailable ||

      !Number.isSafeInteger(quantity) ||

      quantity < 1 ||

      !Number.isFinite(combo.price) ||

      combo.price <= 0 ||

      !combo.resolvedItems.length

    ) {

      return false;

    }

    if (

      quantity >
      this.getAvailableComboQuantity(combo)

    ) {

      return false;

    }

    const cartId =
      this.getComboCartId(combo.id);

    const existingItem = this.items().find(

      item => item.productId === cartId

    );

    const comboItems: CartComboItem[] =
      combo.resolvedItems.map(component => ({

        productId: component.productId,

        name: component.name,

        slug: component.slug,

        imageUrl: component.imageUrl,

        quantity: component.quantity,

        unitPrice: component.unitPrice,

        stockQuantity: component.stockQuantity,

      }));

    // Existing combo changes must be reviewed
    if (existingItem) {

      const previousContents =

        (existingItem.comboItems ?? [])

          .map(component => ({

            productId: component.productId,

            quantity: component.quantity,

          }))

          .sort((a, b) =>
            a.productId.localeCompare(b.productId)
          );

      const currentContents =

        comboItems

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

        return false;

      }

    }

    const cartItem: CartItem = {

      itemType: 'combo',

      productId: cartId,

      comboId: combo.id,

      name: combo.name,

      slug: combo.slug,

      category: 'Combos',

      imageUrl: combo.imageUrl,

      price:

        existingItem?.price ??
        combo.price,

      regularPrice:

        existingItem?.regularPrice ??
        combo.regularPrice,

      savingsAmount:

        existingItem?.savingsAmount ??
        combo.savingsAmount,

      quantity:

        (existingItem?.quantity ?? 0) +
        quantity,

      stockQuantity: combo.availableQuantity,

      comboItems,

    };

    return this.upsertItem(cartItem);

  }

  // Insert or replace cart item
  private upsertItem(

    cartItem: CartItem

  ): boolean {

    const exists = this.items().some(

      item =>
        item.productId === cartItem.productId

    );

    const updatedItems = exists

      ? this.items().map(item =>

          item.productId === cartItem.productId

            ? cartItem

            : item

        )

      : [...this.items(), cartItem];

    if (!this.validateInventory(updatedItems)) {

      return false;

    }

    this.commitCart(updatedItems);

    return true;

  }

  // Validate shared product inventory
  private validateInventory(

    items: CartItem[]

  ): boolean {

    const usage =
      this.calculateStockUsage(items);

    const stockLimits =
      new Map<string, number>();

    const registerStock = (

      productId: string,

      stockQuantity: number

    ): void => {

      const currentLimit =
        stockLimits.get(productId);

      stockLimits.set(

        productId,

        currentLimit === undefined

          ? stockQuantity

          : Math.min(
              currentLimit,
              stockQuantity
            )

      );

    };

    for (const item of items) {

      if (

        !Number.isSafeInteger(item.quantity) ||

        item.quantity < 1 ||

        !Number.isSafeInteger(
          item.stockQuantity
        ) ||

        item.stockQuantity < item.quantity

      ) {

        return false;

      }

      if (item.itemType === 'combo') {

        if (!item.comboItems?.length) {

          return false;

        }

        for (const component of item.comboItems) {

          if (

            !Number.isSafeInteger(
              component.quantity
            ) ||

            component.quantity < 1 ||

            !Number.isSafeInteger(
              component.stockQuantity
            ) ||

            component.stockQuantity < 0

          ) {

            return false;

          }

          registerStock(

            component.productId,

            component.stockQuantity

          );

        }

      } else {

        registerStock(

          item.productId,

          item.stockQuantity

        );

      }

    }

    for (const [productId, stock] of usage) {

      const limit = stockLimits.get(productId);

      if (

        limit === undefined ||

        !Number.isSafeInteger(
          stock.totalQuantity
        ) ||

        stock.totalQuantity > limit

      ) {

        return false;

      }

    }

    return true;

  }

  // Maximum allowed quantity for existing cart item
  getMaxItemQuantity(

    productId: string

  ): number {

    const item = this.items().find(

      entry => entry.productId === productId

    );

    if (!item) {

      return 0;

    }

    const otherItems = this.items().filter(

      entry => entry.productId !== productId

    );

    const otherUsage =
      this.calculateStockUsage(otherItems);

    const available = (

      id: string,

      stock: number

    ): number => {

      let limit = stock;

      for (const entry of otherItems) {

        if (entry.itemType === 'combo') {

          for (
            const component of entry.comboItems ?? []
          ) {

            if (component.productId === id) {

              limit = Math.min(

                limit,

                component.stockQuantity

              );

            }

          }

        } else if (entry.productId === id) {

          limit = Math.min(

            limit,

            entry.stockQuantity

          );

        }

      }

      return Math.max(

        0,

        limit -

        (otherUsage.get(id)?.totalQuantity ?? 0)

      );

    };

    if (item.itemType !== 'combo') {

      return available(

        item.productId,

        item.stockQuantity

      );

    }

    if (!item.comboItems?.length) {

      return 0;

    }

    // Aggregate duplicate component requirements
    const requirements = new Map<

      string,

      {
        quantity: number;
        stock: number;
      }

    >();

    for (const component of item.comboItems) {

      const existing =
        requirements.get(component.productId);

      requirements.set(

        component.productId,

        {

          quantity:

            (existing?.quantity ?? 0) +

            component.quantity,

          stock: Math.min(

            existing?.stock ??
              component.stockQuantity,

            component.stockQuantity

          ),

        }

      );

    }

    let maximum = item.stockQuantity;

    for (const [id, requirement] of requirements) {

      maximum = Math.min(

        maximum,

        Math.floor(

          available(
            id,
            requirement.stock
          ) /

          requirement.quantity

        )

      );

    }

    return Math.max(0, maximum);

  }

  // Update individual or combo quantity
  updateQuantity(

    productId: string,

    quantity: number

  ): boolean {

    if (

      !this.storageReady() ||

      !Number.isSafeInteger(quantity) ||

      quantity < 1

    ) {

      return false;

    }

    const item = this.items().find(

      entry => entry.productId === productId

    );

    if (!item) {

      return false;

    }

    if (quantity === item.quantity) {

      return true;

    }

    if (

      quantity > item.quantity &&

      quantity > this.getMaxItemQuantity(
        productId
      )

    ) {

      return false;

    }

    const updatedItems = this.items().map(

      entry => entry.productId === productId

        ? { ...entry, quantity }

        : entry

    );

    // Allow reductions to resolve stock issues
    if (

      quantity > item.quantity &&

      !this.validateInventory(updatedItems)

    ) {

      return false;

    }

    this.commitCart(updatedItems);

    return true;

  }

  // Remove product or combo
  removeFromCart(productId: string): void {

    if (!this.storageReady()) {

      return;

    }

    const updatedItems = this.items().filter(

      item => item.productId !== productId

    );

    if (
      updatedItems.length === this.items().length
    ) {

      return;

    }

    this.commitCart(updatedItems);

  }

  // Clear shopping cart
  clearCart(): void {

    if (!this.storageReady()) {

      return;

    }

    this.commitCart([]);

  }

  // Existing cart item quantity
  getItemQuantity(productId: string): number {

    return this.items().find(

      item => item.productId === productId

    )?.quantity ?? 0;

  }

  // Existing combo quantity
  getComboQuantity(comboId: string): number {

    return this.getItemQuantity(

      this.getComboCartId(comboId)

    );

  }

  // Validate saved combo component structure
  private isValidComboComponent(

    value: unknown

  ): value is CartComboItem {

    if (!value || typeof value !== 'object') {

      return false;

    }

    const item = value as CartComboItem;

    return (

      typeof item.productId === 'string' &&

      item.productId.length > 0 &&

      typeof item.name === 'string' &&

      typeof item.slug === 'string' &&

      (

        item.imageUrl === null ||

        typeof item.imageUrl === 'string'

      ) &&

      Number.isSafeInteger(item.quantity) &&

      item.quantity > 0 &&

      Number.isFinite(item.unitPrice) &&

      item.unitPrice >= 0 &&

      Number.isSafeInteger(
        item.stockQuantity
      ) &&

      item.stockQuantity >= 0

    );

  }

  // Validate saved cart item structure
  private isValidCartItem(

    value: unknown

  ): value is CartItem {

    if (!value || typeof value !== 'object') {

      return false;

    }

    const item = value as CartItem;

    const isValidBase = (

      typeof item.productId === 'string' &&

      item.productId.length > 0 &&

      typeof item.name === 'string' &&

      typeof item.slug === 'string' &&

      typeof item.category === 'string' &&

      (

        item.imageUrl === null ||

        typeof item.imageUrl === 'string'

      ) &&

      Number.isFinite(item.price) &&

      item.price >= 0 &&

      Number.isSafeInteger(item.quantity) &&

      item.quantity > 0 &&

      Number.isSafeInteger(
        item.stockQuantity
      ) &&

      item.stockQuantity >= 0

    );

    if (!isValidBase) {

      return false;

    }

    // Do not reject items simply because stock
    // has decreased since they were added.

    if (item.itemType === 'combo') {

      return (

        typeof item.comboId === 'string' &&

        item.comboId.length > 0 &&

        item.productId ===
          this.getComboCartId(item.comboId) &&

        item.price > 0 &&

        (

          item.regularPrice === undefined ||

          (

            Number.isFinite(item.regularPrice) &&

            item.regularPrice >= 0

          )

        ) &&

        (

          item.savingsAmount === undefined ||

          (

            Number.isFinite(item.savingsAmount) &&

            item.savingsAmount >= 0

          )

        ) &&

        Array.isArray(item.comboItems) &&

        item.comboItems.length > 0 &&

        item.comboItems.every(component =>

          this.isValidComboComponent(component)

        )

      );

    }

    return (

      (

        item.itemType === undefined ||

        item.itemType === 'product'

      ) &&

      !item.productId.startsWith('combo:')

    );

  }

  // Save cart to browser storage
  private saveCart(): void {

    if (!this.storageReady()) {

      return;

    }

    try {

      localStorage.setItem(

        CART_STORAGE_KEY,

        JSON.stringify(this.items())

      );

    } catch {

      console.warn(
        'Unable to save shopping cart.'
      );

    }

  }

  // Restore saved cart
  private loadCart(): void {

    try {

      const savedCart = localStorage.getItem(
        CART_STORAGE_KEY
      );

      if (!savedCart) {

        return;

      }

      const parsedCart: unknown =
        JSON.parse(savedCart);

      if (!Array.isArray(parsedCart)) {

        return;

      }

      const validItems: CartItem[] = [];

      for (const item of parsedCart) {

        if (!this.isValidCartItem(item)) {

          continue;

        }

        // Prevent duplicate cart identifiers
        if (

          validItems.some(

            entry =>
              entry.productId === item.productId

          )

        ) {

          continue;

        }

        const normalizedItem: CartItem = {

          ...item,

          itemType:
            item.itemType ?? 'product',

        };

        // Retain structurally valid cart entries.
        // Live validation will identify stock issues.
        validItems.push(normalizedItem);

      }

      this.invalidateValidation();

      this.items.set(validItems);

    } catch {

      console.warn(
        'Unable to restore shopping cart.'
      );

    }

  }

}
