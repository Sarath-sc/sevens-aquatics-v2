
import { Injectable, signal } from '@angular/core';

import {
  ShippingSettings,
  OrderCharges,
} from '../../shared/models/checkout';

@Injectable({
  providedIn: 'root',
})
export class ShippingService {

  // Default shipping configuration
  // Will be loaded from Supabase later
  private readonly settings = signal<ShippingSettings>({
    automaticDeliveryEnabled: false,
    automaticPackingEnabled: false,

    stateDeliveryRates: [],

    packingCharge: 0,
  });

  // Public shipping settings
  readonly shippingSettings = this.settings.asReadonly();

  // Update shipping configuration
  updateSettings(settings: ShippingSettings): void {
    this.settings.set(settings);
  }

  // Calculate delivery charge
  getDeliveryCharge(state: string): number | null {

    const settings = this.settings();

    if (!settings.automaticDeliveryEnabled) {
      return null;
    }

    const rate = settings.stateDeliveryRates.find(
      item =>
        item.state.toLowerCase() ===
        state.trim().toLowerCase() &&
        item.isEnabled
    );

    return rate &&
      Number.isFinite(rate.deliveryCharge) &&
      rate.deliveryCharge >= 0
      ? rate.deliveryCharge
      : null;
  }

  // Calculate packing charge
  getPackingCharge(): number | null {

    const settings = this.settings();

    if (!settings.automaticPackingEnabled) {
      return null;
    }

    return Number.isFinite(settings.packingCharge) &&
      settings.packingCharge >= 0
      ? settings.packingCharge
      : null;
  }

  // Calculate complete order charges
  calculateCharges(
    productSubtotal: number,
    state: string
  ): OrderCharges {

    const deliveryCharge = this.getDeliveryCharge(state);
    const packingCharge = this.getPackingCharge();

    const estimatedTotal =
      productSubtotal +
      (deliveryCharge ?? 0) +
      (packingCharge ?? 0);

    return {
      productSubtotal,
      deliveryCharge,
      packingCharge,
      estimatedTotal,
      requiresManualConfirmation:
        deliveryCharge === null ||
        packingCharge === null,
    };
  }
}
