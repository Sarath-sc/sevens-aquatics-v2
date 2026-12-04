
import {
  Injectable,
  inject,
  signal,
  afterNextRender,
  DestroyRef,
} from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import {
  Observable,
  map,
  combineLatest,
  distinctUntilChanged,
} from 'rxjs';
import { ProductService } from './product';

import {
  Combo,
  ComboStatus,
  ResolvedCombo,
  ResolvedComboItem,
} from '../../shared/models/combo';

import { Product } from '../../shared/models/product';

@Injectable({
  providedIn: 'root',
})
export class ComboService {

  private readonly productService =
    inject(ProductService);

  private readonly destroyRef = inject(DestroyRef);

  private readonly currentTime = signal(Date.now());

  // Temporary combo data
  // Will be managed through Supabase later
  // private readonly combos = signal<Combo[]>([]);

  // Temporary combo data for development and testing
  // Remove demo data during Supabase integration

  private readonly combos = signal<Combo[]>([

    {
      id: 'demo-combo-001',

      name: 'Blue Mosaic Guppy Combo (Demo)',

      slug: 'blue-mosaic-guppy-combo',

      description:
        'Temporary combo offer for testing pricing, shared inventory, cart and checkout.',

      imageUrl: 'demo-products/guppy-1.webp',

      galleryImages: [
        'demo-products/guppy-2.webp',
        'demo-products/guppy-3.webp',
      ],

      items: [
        {
          productId: 'test-001',
          quantity: 2 ,
        },
      ],

      price: 250,

      startDate: null,
      endDate: null,

      isPublished: true,
      isActive: true,
      showOnHomepage: true,

      displayOrder: 1,
    },

  ]);


  readonly allCombos = this.combos.asReadonly();
  private readonly combos$ = toObservable(this.combos);

  private readonly currentTime$ = toObservable(
    this.currentTime
  );
  constructor() {

    afterNextRender(() => {

      this.currentTime.set(Date.now());

      const timer = setInterval(() => {
        this.currentTime.set(Date.now());
      }, 1000);

      this.destroyRef.onDestroy(() => {
        clearInterval(timer);
      });

    });

  }

  // Determine combo status
  getComboStatus(combo: Combo): ComboStatus {

    if (!combo.isPublished) {
      return 'draft';
    }

    if (!combo.isActive) {
      return 'disabled';
    }

    const now = this.currentTime();

    const start = combo.startDate
      ? Date.parse(combo.startDate)
      : null;

    const end = combo.endDate
      ? Date.parse(combo.endDate)
      : null;

    // Validate scheduling dates
    if (
      (start !== null && !Number.isFinite(start)) ||
      (end !== null && !Number.isFinite(end))
    ) {
      return 'disabled';
    }

    if (
      start !== null &&
      end !== null &&
      end <= start
    ) {
      return 'disabled';
    }

    if (start !== null && now < start) {
      return 'scheduled';
    }

    if (end !== null && now >= end) {
      return 'expired';
    }

    return 'active';

  }

  // Resolve combo products, pricing and stock
  private resolveCombo(
    combo: Combo,
    products: Product[]
  ): ResolvedCombo | null {

    if (
      !combo.items.length ||
      !Number.isFinite(combo.price) ||
      combo.price <= 0
    ) {
      return null;
    }

    // Combine duplicate product entries
    const quantities = new Map<string, number>();

    for (const item of combo.items) {

      if (
        !item.productId ||
        !Number.isSafeInteger(item.quantity) ||
        item.quantity <= 0
      ) {
        return null;
      }

      const quantity =
        (quantities.get(item.productId) ?? 0) +
        item.quantity;

      if (!Number.isSafeInteger(quantity)) {
        return null;
      }

      quantities.set(item.productId, quantity);

    }

    const resolvedItems: ResolvedComboItem[] = [];

    let regularPriceInPaise = 0;
    let availableQuantity = Number.MAX_SAFE_INTEGER;

    for (const [productId, quantity] of quantities) {

      const product = products.find(
        item => item.id === productId
      );

      // Missing or unpublished product
      if (!product || !product.isPublished) {
        return null;
      }

      if (
        !Number.isFinite(product.price) ||
        product.price < 0 ||
        !Number.isSafeInteger(product.stockQuantity) ||
        product.stockQuantity < 0
      ) {
        return null;
      }

      const unitPriceInPaise =
        Math.round(product.price * 100);

      const totalPriceInPaise =
        unitPriceInPaise * quantity;

      regularPriceInPaise += totalPriceInPaise;

      if (!Number.isSafeInteger(regularPriceInPaise)) {
        return null;
      }

      // Maximum combos supported by this product
      const possibleCombos = Math.floor(
        product.stockQuantity / quantity
      );

      availableQuantity = Math.min(
        availableQuantity,
        possibleCombos
      );

      resolvedItems.push({

        productId: product.id,
        name: product.name,
        slug: product.slug,
        imageUrl: product.imageUrl,

        quantity,
        unitPrice: unitPriceInPaise / 100,
        totalPrice: totalPriceInPaise / 100,
        stockQuantity: product.stockQuantity,

      });

    }

    const comboPriceInPaise =
      Math.round(combo.price * 100);

    // Combo must provide a valid discount
    if (
      comboPriceInPaise <= 0 ||
      comboPriceInPaise >= regularPriceInPaise
    ) {
      return null;
    }

    const savingsInPaise =
      regularPriceInPaise - comboPriceInPaise;

    const savingsPercentage = Math.round(
      (savingsInPaise / regularPriceInPaise) * 100
    );

    const isAvailable =
      this.getComboStatus(combo) === 'active';

    return {

      ...combo,

      price: comboPriceInPaise / 100,

      resolvedItems,

      regularPrice: regularPriceInPaise / 100,

      savingsAmount: savingsInPaise / 100,

      savingsPercentage,

      availableQuantity: isAvailable
        ? availableQuantity
        : 0,

      isInStock:
        isAvailable && availableQuantity > 0,

      isAvailable,

    };

  }

  // Get all active and valid combos

  // Get active combos with reactive scheduling updates
  getCombos(): Observable<ResolvedCombo[]> {

    return combineLatest([

      this.productService.getProducts(),

      this.combos$,

      this.currentTime$,

    ]).pipe(

      map(([products, combos]) =>

        combos

          .filter(combo =>
            this.getComboStatus(combo) === 'active'
          )

          .map(combo =>
            this.resolveCombo(combo, products)
          )

          .filter(
            (combo): combo is ResolvedCombo =>
              combo !== null
          )

          .sort(
            (a, b) => a.displayOrder - b.displayOrder
          )

      ),

      // Avoid unnecessary UI updates
      distinctUntilChanged(
        (previous, current) =>
          JSON.stringify(previous) ===
          JSON.stringify(current)
      )

    );

  }


  // Get homepage combo offers
  getHomepageCombos(
    limit = 4
  ): Observable<ResolvedCombo[]> {

    return this.getCombos().pipe(

      map(combos =>
        combos
          .filter(combo => combo.showOnHomepage)
          .slice(0, Math.max(0, limit))
      )

    );

  }

  // Get combo details by slug
  getComboBySlug(
    slug: string
  ): Observable<ResolvedCombo | null> {

    return this.getCombos().pipe(

      map(combos =>
        combos.find(combo => combo.slug === slug)
        ?? null
      )

    );

  }

  // Get combo by ID
  getComboById(
    id: string
  ): Observable<ResolvedCombo | null> {

    return this.getCombos().pipe(

      map(combos =>
        combos.find(combo => combo.id === id)
        ?? null
      )

    );

  }

  // Update combo data
  // Future Supabase integration
  setCombos(combos: Combo[]): void {

    this.combos.set([...combos]);

  }

}
