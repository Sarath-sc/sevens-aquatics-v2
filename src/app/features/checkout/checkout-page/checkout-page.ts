
import {
  Component,
  inject,
  signal,
  computed,
  DestroyRef,
  effect,
  untracked,
} from '@angular/core';

import { CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';

import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
  AbstractControl,
} from '@angular/forms';

import {
  distinctUntilChanged,
  switchMap,
  catchError,
  map,
  of,
  startWith,
  finalize,
} from 'rxjs';

import {
  takeUntilDestroyed,
  toSignal,
} from '@angular/core/rxjs-interop';

import { CartService } from '../../../core/services/cart';
import { PincodeService } from '../../../core/services/pincode';
import { ShippingService } from '../../../core/services/shipping';
import { WhatsAppService } from '../../../core/services/whatsapp';

import { CartItem } from '../../../shared/models/cart-item';

import {
  CartValidationResult,
} from '../../../shared/models/cart-validation';

import {
  CheckoutOrder,
} from '../../../shared/models/checkout';

import {
  INDIAN_STATES,
} from '../../../shared/constants/indian-states';

@Component({
  selector: 'app-checkout-page',
  imports: [
    CurrencyPipe,
    RouterLink,
    ReactiveFormsModule,
  ],
  templateUrl: './checkout-page.html',
  styleUrl: './checkout-page.scss',
})
export class CheckoutPage {

  private readonly formBuilder =
    inject(FormBuilder);

  private readonly cartService =
    inject(CartService);

  private readonly pincodeService =
    inject(PincodeService);

  private readonly shippingService =
    inject(ShippingService);

  private readonly whatsappService =
    inject(WhatsAppService);

  private readonly destroyRef =
    inject(DestroyRef);

  // Track customer form changes
  private formRevision = 0;

  // Initial checkout validation
  private initialValidationStarted = false;

  // Cart information
  readonly cartItems =
    this.cartService.cartItems;

  readonly cartCount =
    this.cartService.cartCount;

  readonly subtotal =
    this.cartService.subtotal;

  readonly isEmpty =
    this.cartService.isEmpty;

  readonly isReady =
    this.cartService.isReady;

  // Reactive cart validation information
  readonly validationStatus =
    this.cartService.validationStatus;

  readonly validationResult =
    this.cartService.latestValidationResult;

  readonly validationIssues =
    this.cartService.validationIssues;

  readonly isValidating =
    this.cartService.isValidating;

  readonly requiresReview =
    this.cartService.requiresReview;

  readonly hasValidationErrors =
    this.cartService.hasValidationErrors;

  // Order preparation status
  readonly isPreparingOrder = signal(false);

  // Individual product count
  readonly individualProductCount = computed(() =>

    this.cartItems()

      .filter(item => item.itemType !== 'combo')

      .reduce(
        (total, item) => total + item.quantity,
        0
      )

  );

  // Combo quantity
  readonly comboCount = computed(() =>

    this.cartItems()

      .filter(item => item.itemType === 'combo')

      .reduce(
        (total, item) => total + item.quantity,
        0
      )

  );

  // Calculate savings for a cart entry
  getItemSavings(item: CartItem): number {

    if (

      item.itemType !== 'combo' ||

      item.regularPrice === undefined ||

      !Number.isFinite(item.regularPrice)

    ) {

      return 0;

    }

    return Math.max(

      0,

      Math.round(

        (item.regularPrice - item.price) * 100

      ) * item.quantity / 100

    );

  }

  // Total combo savings
  readonly totalSavings = computed(() =>

    this.cartItems().reduce(

      (total, item) =>

        total +

        Math.round(
          this.getItemSavings(item) * 100
        ),

      0

    ) / 100

  );

  // Shared inventory validation
  readonly hasInventoryIssues = computed(() =>

    this.cartService.hasInventoryIssues() ||

    this.validationIssues().some(issue =>

      issue.type === 'insufficient-stock' ||

      issue.type === 'shared-stock-exceeded'

    )

  );

  // Blocking validation issues
  readonly blockingIssues = computed(() =>

    this.validationIssues().filter(issue =>

      issue.blocksCheckout ||

      issue.severity === 'error'

    )

  );

  // Issues requiring customer review
  readonly reviewIssues = computed(() =>

    this.validationIssues().filter(issue =>

      issue.requiresReview

    )

  );

  // Informational validation issues
  readonly informationalIssues = computed(() =>

    this.validationIssues().filter(issue =>

      issue.severity === 'info'

    )

  );

  // Current pricing comparison
  readonly validationPricing = computed(() =>

    this.validationResult()?.pricing ?? null

  );

  // Customer must return to cart
  readonly mustReturnToCart = computed(() =>

    this.requiresReview() ||

    this.hasInventoryIssues() ||

    (

      this.hasValidationErrors() &&

      this.validationStatus() !== 'error'

    )

  );

  // Checkout availability
  readonly canCheckout = computed(() =>

    this.isReady() &&

    !this.isEmpty() &&

    !this.isPreparingOrder() &&

    this.cartService.canCheckout()

  );

  // Display cart validation panel
  readonly showValidationPanel = computed(() =>

    this.isReady() &&

    !this.isEmpty() &&

    (

      this.isValidating() ||

      this.isPreparingOrder() ||

      this.validationStatus() !== 'valid' ||

      this.validationIssues().length > 0

    )

  );

  // Dynamic review order button label
  readonly reviewOrderButtonLabel = computed(() => {

    if (!this.isReady()) {

      return 'Loading Cart...';

    }

    if (

      this.isValidating() ||

      this.isPreparingOrder()

    ) {

      return 'Verifying Your Order...';

    }

    if (this.requiresReview()) {

      return 'Review Cart Changes';

    }

    if (this.mustReturnToCart()) {

      return 'Resolve Cart Issues';

    }

    if (this.validationStatus() === 'error') {

      return 'Cart Verification Required';

    }

    if (!this.canCheckout()) {

      return 'Verify Cart First';

    }

    return 'Review Order';

  });

  // Dropdown data
  readonly states = INDIAN_STATES;

  readonly postOffices = signal<string[]>([]);

  // PIN code lookup status
  readonly pincodeLoading = signal(false);

  readonly pincodeMessage = signal('');

  readonly pincodeError = signal('');

  // Checkout status
  readonly checkoutError = signal('');

  readonly copyMessage = signal('');

  readonly orderReference = signal('');

  readonly preparedOrder =
    signal<CheckoutOrder | null>(null);

  readonly whatsappConfigured =
    this.whatsappService.isConfigured();

  // Customer checkout form
  readonly checkoutForm =
    this.formBuilder.nonNullable.group({

      fullName: [
        '',
        [
          Validators.required,
          Validators.minLength(2),
          Validators.maxLength(100),
          Validators.pattern(/\S/),
        ],
      ],

      mobileNumber: [
        '',
        [
          Validators.required,
          Validators.pattern(/^[6-9]\d{9}$/),
        ],
      ],

      alternativeMobile: [
        '',
        Validators.pattern(/^[6-9]\d{9}$/),
      ],

      pincode: [
        '',
        [
          Validators.required,
          Validators.pattern(/^[1-9]\d{5}$/),
        ],
      ],

      state: [
        '',
        [
          Validators.required,

          (control: AbstractControl) =>

            this.states.some(

              state => state === control.value

            )

              ? null

              : { invalidState: true },
        ],
      ],

      district: [
        '',
        [
          Validators.required,
          Validators.maxLength(100),
          Validators.pattern(/\S/),
        ],
      ],

      city: [
        '',
        [
          Validators.required,
          Validators.maxLength(100),
          Validators.pattern(/\S/),
        ],
      ],

      postOffice: [
        '',
        Validators.maxLength(100),
      ],

      address: [
        '',
        [
          Validators.required,
          Validators.minLength(5),
          Validators.maxLength(500),
          Validators.pattern(/\S/),
        ],
      ],

      landmark: [
        '',
        Validators.maxLength(150),
      ],

      orderNotes: [
        '',
        Validators.maxLength(500),
      ],

      consent: [
        false,
        Validators.requiredTrue,
      ],

    });

  // Convert selected state into a signal
  private readonly selectedState = toSignal(

    this.checkoutForm.controls.state.valueChanges.pipe(

      startWith(
        this.checkoutForm.controls.state.value
      )

    ),

    { initialValue: '' }

  );

  // Reactive delivery and packing charges
  readonly orderCharges = computed(() =>

    this.shippingService.calculateCharges(

      this.subtotal(),

      this.selectedState()

    )

  );

  // Check whether prepared order is still valid
  readonly isPreparedOrderValid = computed(() => {

    const order = this.preparedOrder();

    if (

      !order ||

      !this.cartService.canCheckout() ||

      this.isPreparingOrder()

    ) {

      return false;

    }

    const cartMatches =

      JSON.stringify(this.cartItems()) ===

      JSON.stringify(order.items);

    const chargesMatch =

      JSON.stringify(this.orderCharges()) ===

      JSON.stringify(order.charges);

    return cartMatches && chargesMatch;

  });

  // WhatsApp URL for the prepared order
  readonly whatsappUrl = computed(() => {

    const order = this.preparedOrder();

    if (

      !order ||

      !this.whatsappConfigured ||

      !this.isPreparedOrderValid()

    ) {

      return null;

    }

    return this.whatsappService.generateCheckoutUrl(

      order

    );

  });

  // Display order message for manual copying
  readonly orderMessage = computed(() => {

    const order = this.preparedOrder();

    return order && this.isPreparedOrderValid()

      ? this.whatsappService.generateOrderMessage(
          order
        )

      : '';

  });

  constructor() {

    this.initializePincodeLookup();

    // Validate checkout when browser cart is ready
    // and whenever cart changes invalidate validation.
    effect(() => {

      const ready = this.isReady();

      const empty = this.isEmpty();

      const status = this.validationStatus();

      const preparing = this.isPreparingOrder();

      if (!ready || empty || preparing) {

        return;

      }

      if (

        !this.initialValidationStarted ||

        status === 'idle'

      ) {

        if (status === 'validating') {

          return;

        }

        this.initialValidationStarted = true;

        untracked(() => {

          this.validateCheckoutCart();

        });

      }

    });

    // Invalidate prepared order when cart,
    // charges or validation status changes.
    effect(() => {

      const order = this.preparedOrder();

      if (!order) {

        return;

      }

      if (!this.isPreparedOrderValid()) {

        this.preparedOrder.set(null);

        this.copyMessage.set('');

        this.checkoutError.set(

          'Your cart or order information has changed. ' +

          'Please review your order again.'

        );

      }

    });

    // Invalidate prepared orders when customer
    // information changes.
    this.checkoutForm.valueChanges

      .pipe(
        takeUntilDestroyed(this.destroyRef)
      )

      .subscribe(() => {

        this.formRevision++;

        this.preparedOrder.set(null);

        this.checkoutError.set('');

        this.copyMessage.set('');

      });

  }

  // Validate checkout against current catalogue data
  validateCheckoutCart(): void {

    if (

      !this.isReady() ||

      this.isEmpty() ||

      this.isValidating() ||

      this.isPreparingOrder()

    ) {

      return;

    }

    this.checkoutError.set('');

    this.copyMessage.set('');

    this.preparedOrder.set(null);

    this.cartService.validateCart()

      .pipe(

        takeUntilDestroyed(this.destroyRef)

      )

      .subscribe({

        next: result => {

          if (!result) {

            return;

          }

          this.handleValidationResult(result);

        },

        error: () => {

          this.checkoutError.set(

            'Unable to verify your cart. Please try again.'

          );

        },

      });

  }

  // Process validation outcome
  private handleValidationResult(

    result: CartValidationResult

  ): boolean {

    if (result.status === 'error') {

      this.checkoutError.set(

        'Unable to verify current prices and stock. ' +

        'Please try again.'

      );

      return false;

    }

    if (result.requiresReview) {

      this.checkoutError.set(

        'Product prices or combo contents have changed. ' +

        'Please return to your cart to review and ' +

        'accept the updated details.'

      );

      return false;

    }

    if (

      result.hasErrors ||

      !result.canCheckout ||

      !this.cartService.canCheckout()

    ) {

      this.checkoutError.set(

        'Some cart items are unavailable or exceed ' +

        'available stock. Please return to your cart ' +

        'and resolve these issues.'

      );

      return false;

    }

    return true;

  }

  // Retry checkout validation
  retryValidation(): void {

    this.validateCheckoutCart();

  }

  // Automatic PIN code lookup
  private initializePincodeLookup(): void {

    this.checkoutForm.controls.pincode.valueChanges

      .pipe(

        map(value => value.trim()),

        distinctUntilChanged(),

        switchMap(pincode => {

          this.postOffices.set([]);

          this.pincodeMessage.set('');

          this.pincodeError.set('');

          this.pincodeLoading.set(false);

          this.checkoutForm.controls.postOffice
            .setValue('');

          if (!/^[1-9]\d{5}$/.test(pincode)) {

            return of(null);

          }

          this.pincodeLoading.set(true);

          return this.pincodeService

            .lookupPincode(pincode)

            .pipe(

              map(result => {

                if (!result) {

                  this.pincodeError.set(

                    'PIN code details unavailable. ' +

                    'Please enter your address manually.'

                  );

                }

                return result;

              }),

              catchError(() => {

                this.pincodeError.set(

                  'Unable to fetch PIN code details. ' +

                  'Please enter your address manually.'

                );

                return of(null);

              })

            );

        }),

        takeUntilDestroyed(this.destroyRef)

      )

      .subscribe(result => {

        this.pincodeLoading.set(false);

        if (!result) {

          return;

        }

        const matchedState = this.states.find(

          state =>

            state.toLowerCase() ===

            result.state.trim().toLowerCase()

        );

        this.checkoutForm.patchValue({

          state: matchedState ?? '',

          district: result.district,

        });

        this.postOffices.set(

          result.postOffices

        );

        if (result.postOffices.length === 1) {

          this.checkoutForm.controls.postOffice

            .setValue(result.postOffices[0]);

        }

        this.pincodeMessage.set(

          'Address details fetched successfully. ' +

          'Please verify them.'

        );

      });

  }

  // Check whether a form field is invalid
  isFieldInvalid(

    field: keyof typeof this.checkoutForm.controls

  ): boolean {

    const control =

      this.checkoutForm.controls[field];

    return control.invalid &&

      (control.touched || control.dirty);

  }

  // Generate a unique order reference
  private generateOrderReference(): string {

    return `SEV-${crypto.randomUUID().toUpperCase()}`;

  }

  // Prepare customer order after fresh validation
  prepareOrder(): void {

    // Prevent duplicate requests
    if (

      this.isPreparingOrder() ||

      this.isValidating()

    ) {

      return;

    }

    this.checkoutError.set('');

    this.copyMessage.set('');

    this.preparedOrder.set(null);

    // Ensure cart has been restored
    if (!this.isReady()) {

      this.checkoutError.set(

        'Your cart is still loading.'

      );

      return;

    }

    if (this.isEmpty()) {

      this.checkoutError.set(

        'Your cart is empty.'

      );

      return;

    }

    // Check customer review requirements
    if (this.mustReturnToCart()) {

      this.checkoutError.set(

        'Please return to your cart and resolve ' +

        'the pending cart issues.'

      );

      return;

    }

    // Check PIN code lookup
    if (this.pincodeLoading()) {

      this.checkoutError.set(

        'Please wait until the PIN code lookup is complete.'

      );

      return;

    }

    // Validate customer details
    if (this.checkoutForm.invalid) {

      this.checkoutForm.markAllAsTouched();

      this.checkoutError.set(

        'Please complete all required fields correctly.'

      );

      return;

    }

    // Prevent preparing an order if customer
    // information changes during validation.
    const currentFormRevision =
      this.formRevision;

    this.isPreparingOrder.set(true);

    // Always perform fresh validation before
    // creating the final order snapshot.
    this.cartService.validateCart()

      .pipe(

        takeUntilDestroyed(this.destroyRef),

        finalize(() => {

          this.isPreparingOrder.set(false);

        })

      )

      .subscribe({

        next: result => {

          // Cart changed while validating
          if (!result) {

            this.checkoutError.set(

              'Your cart has changed. ' +

              'Please review your order again.'

            );

            return;

          }

          // Check live validation outcome
          if (!this.handleValidationResult(result)) {

            return;

          }

          // Verify customer information again
          if (

            currentFormRevision !== this.formRevision ||

            this.checkoutForm.invalid ||

            this.pincodeLoading()

          ) {

            this.checkoutError.set(

              'Customer details have changed. ' +

              'Please review your information again.'

            );

            return;

          }

          // Build the order using validated cart data
          this.createPreparedOrder();

        },

        error: () => {

          this.checkoutError.set(

            'Unable to verify your order. ' +

            'Please try again.'

          );

        },

      });

  }

  // Create independent order snapshot
  private createPreparedOrder(): void {

    if (

      !this.cartService.canCheckout() ||

      this.isEmpty() ||

      this.checkoutForm.invalid ||

      this.pincodeLoading()

    ) {

      this.checkoutError.set(

        'Your order could not be verified. ' +

        'Please review your cart and customer details.'

      );

      return;

    }

    const {

      consent,

      ...customer

    } = this.checkoutForm.getRawValue();

    if (!consent) {

      return;

    }

    // Generate order reference
    if (!this.orderReference()) {

      try {

        this.orderReference.set(

          this.generateOrderReference()

        );

      } catch {

        this.checkoutError.set(

          'Unable to generate an order reference. ' +

          'Please try again using a secure connection.'

        );

        return;

      }

    }

    const order: CheckoutOrder = {

      orderId: this.orderReference(),

      customer,

      items: this.cartItems().map(item => ({

        ...item,

        ...(item.comboItems

          ? {

              comboItems: item.comboItems.map(

                component => ({ ...component })

              ),

            }

          : {}),

      })),

      totalQuantity: this.cartCount(),

      charges: {

        ...this.orderCharges(),

      },

      createdAt: new Date().toISOString(),

    };

    // Validation has completed
    this.isPreparingOrder.set(false);

    this.preparedOrder.set(order);

    this.checkoutError.set('');

  }

  // Return to editing customer details
  editDetails(): void {

    this.preparedOrder.set(null);

    this.checkoutError.set('');

    this.copyMessage.set('');

  }

  // Freshly validate an existing prepared order
  // before copying or opening WhatsApp.
  private async verifyPreparedOrder():
    Promise<CheckoutOrder | null> {

    const order = this.preparedOrder();

    if (

      !order ||

      !this.isPreparedOrderValid() ||

      this.isValidating() ||

      this.isPreparingOrder()

    ) {

      return null;

    }

    const formRevision = this.formRevision;

    // Hide previously generated checkout links
    this.preparedOrder.set(null);

    this.copyMessage.set('');

    this.checkoutError.set('');

    this.isPreparingOrder.set(true);

    return new Promise(resolve => {

      let completed = false;

      const finish = (
        value: CheckoutOrder | null
      ): void => {

        if (completed) {

          return;

        }

        completed = true;

        resolve(value);

      };

      this.cartService.validateCart()

        .pipe(

          takeUntilDestroyed(this.destroyRef),

          finalize(() => {

            this.isPreparingOrder.set(false);

            finish(null);

          })

        )

        .subscribe({

          next: result => {

            if (

              !result ||

              !this.handleValidationResult(result)

            ) {

              finish(null);

              return;

            }

            const cartMatches =

              JSON.stringify(this.cartItems()) ===

              JSON.stringify(order.items);

            const chargesMatch =

              JSON.stringify(this.orderCharges()) ===

              JSON.stringify(order.charges);

            if (

              !cartMatches ||

              !chargesMatch ||

              formRevision !== this.formRevision ||

              this.checkoutForm.invalid ||

              this.pincodeLoading()

            ) {

              this.checkoutError.set(

                'Order information has changed. ' +

                'Please review your order again.'

              );

              finish(null);

              return;

            }

            this.isPreparingOrder.set(false);

            this.preparedOrder.set(order);

            finish(order);

          },

          error: () => {

            this.checkoutError.set(

              'Unable to verify your order. ' +

              'Please try again.'

            );

            finish(null);

          },

        });

    });

  }

  // Open WhatsApp after final cart validation
  async openWhatsApp(): Promise<void> {

    if (!this.whatsappConfigured) {

      this.checkoutError.set(

        'WhatsApp ordering is currently unavailable.'

      );

      return;

    }

    const order = await this.verifyPreparedOrder();

    if (

      !order ||

      this.preparedOrder() !== order ||

      !this.isPreparedOrderValid()

    ) {

      return;

    }

    try {

      const url =

        this.whatsappService.generateCheckoutUrl(order);

      // Same-tab navigation avoids popup blockers
      // after asynchronous validation.
      window.location.assign(url);

    } catch {

      this.checkoutError.set(

        'Unable to open WhatsApp. ' +

        'Please copy your order details manually.'

      );

    }

  }

  // Copy order details after fresh validation
  async copyOrderDetails(): Promise<void> {

    const order = await this.verifyPreparedOrder();

    if (

      !order ||

      this.preparedOrder() !== order ||

      !this.isPreparedOrderValid()

    ) {

      return;

    }

    this.copyMessage.set('');

    try {

      const message =

        this.whatsappService.generateOrderMessage(

          order

        );

      await navigator.clipboard.writeText(message);

      if (this.preparedOrder() === order) {

        this.copyMessage.set(

          'Order details copied successfully.'

        );

      }

    } catch {

      this.copyMessage.set(

        'Unable to copy automatically. ' +

        'Please select and copy the order message manually.'

      );

    }

  }

}
