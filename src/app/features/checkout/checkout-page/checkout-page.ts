
import {

  Component,
  inject,
  signal,
  computed,
  DestroyRef,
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
  debounceTime,
  distinctUntilChanged,
  switchMap,
  catchError,
  map,
  of,
  startWith,
} from 'rxjs';

import {
  takeUntilDestroyed,
  toSignal,
} from '@angular/core/rxjs-interop';

import { CartService } from '../../../core/services/cart';
import { PincodeService } from '../../../core/services/pincode';
import { ShippingService } from '../../../core/services/shipping';
import { WhatsAppService } from '../../../core/services/whatsapp';

import { INDIAN_STATES } from '../../../shared/constants/indian-states';

import {
  CheckoutOrder,
} from '../../../shared/models/checkout';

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

  private readonly formBuilder = inject(FormBuilder);
  private readonly cartService = inject(CartService);
  private readonly pincodeService = inject(PincodeService);
  private readonly shippingService = inject(ShippingService);
  private readonly whatsappService = inject(WhatsAppService);
  private readonly destroyRef = inject(DestroyRef);

  // Cart information
  readonly cartItems = this.cartService.cartItems;
  readonly cartCount = this.cartService.cartCount;
  readonly subtotal = this.cartService.subtotal;
  readonly isEmpty = this.cartService.isEmpty;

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
      startWith(this.checkoutForm.controls.state.value)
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

  // WhatsApp URL for the prepared order
  readonly whatsappUrl = computed(() => {

    const order = this.preparedOrder();

    if (!order || !this.whatsappConfigured) {
      return null;
    }

    return this.whatsappService.generateCheckoutUrl(order);

  });

  constructor() {

    this.initializePincodeLookup();

    // Invalidate the prepared order when customer details change
    this.checkoutForm.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.preparedOrder.set(null);
        this.checkoutError.set('');
        this.copyMessage.set('');
      });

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

          this.checkoutForm.controls.postOffice.setValue('');

          if (!/^[1-9]\d{5}$/.test(pincode)) {
            return of(null);
          }

          this.pincodeLoading.set(true);

          // Wait briefly before requesting the API
          return of(pincode).pipe(

            // Delay allows the user to finish entering the PIN
            switchMap(value =>
              this.pincodeService.lookupPincode(value)
            ),

            map(result => {

              if (!result) {
                this.pincodeError.set(
                  'PIN code details unavailable. Please enter your address manually.'
                );
              }

              return result;

            }),

            catchError(() => {

              this.pincodeError.set(
                'Unable to fetch PIN code details. Please enter your address manually.'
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

        this.postOffices.set(result.postOffices);

        if (result.postOffices.length === 1) {
          this.checkoutForm.controls.postOffice.setValue(
            result.postOffices[0]
          );
        }

        this.pincodeMessage.set(
          'Address details fetched successfully. Please verify them.'
        );

      });

  }

  // Check whether a form field is invalid
  isFieldInvalid(
    field: keyof typeof this.checkoutForm.controls
  ): boolean {

    const control = this.checkoutForm.controls[field];

    return control.invalid &&
      (control.touched || control.dirty);

  }

  // Generate a unique order reference
  private generateOrderReference(): string {

    return `SEV-${crypto.randomUUID().toUpperCase()}`;

  }

  // Prepare customer order for review
  prepareOrder(): void {

    this.checkoutError.set('');
    this.copyMessage.set('');

    if (this.isEmpty()) {
      this.checkoutError.set(
        'Your cart is empty.'
      );
      return;
    }

    if (this.pincodeLoading()) {
      this.checkoutError.set(
        'Please wait until the PIN code lookup is complete.'
      );
      return;
    }

    if (this.checkoutForm.invalid) {

      this.checkoutForm.markAllAsTouched();

      this.checkoutError.set(
        'Please complete all required fields correctly.'
      );

      return;

    }

    const {
      consent,
      ...customer
    } = this.checkoutForm.getRawValue();

    if (!this.orderReference()) {
      this.orderReference.set(
        this.generateOrderReference()
      );
    }

    const order: CheckoutOrder = {

      orderId: this.orderReference(),

      customer,

      items: this.cartItems().map(item => ({
        ...item,
      })),

      totalQuantity: this.cartCount(),

      charges: {
        ...this.orderCharges(),
      },

      createdAt: new Date().toISOString(),

    };

    this.preparedOrder.set(order);

  }

  // Return to editing customer details
  editDetails(): void {

    this.preparedOrder.set(null);
    this.checkoutError.set('');
    this.copyMessage.set('');

  }

  // Copy order details if WhatsApp cannot open
  async copyOrderDetails(): Promise<void> {

    const order = this.preparedOrder();

    if (!order) {
      return;
    }

    this.copyMessage.set('');

    try {

      const message =
        this.whatsappService.generateOrderMessage(order);

      await navigator.clipboard.writeText(message);

      this.copyMessage.set(
        'Order details copied successfully.'
      );

    } catch {

      this.copyMessage.set(
        'Unable to copy automatically. Please select and copy the order message manually.'
      );

    }

  }

  // Display the complete order message for manual copying
  readonly orderMessage = computed(() => {

    const order = this.preparedOrder();

    return order
      ? this.whatsappService.generateOrderMessage(order)
      : '';

  });

}
