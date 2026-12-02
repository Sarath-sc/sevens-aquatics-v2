
import { Injectable } from '@angular/core';

import { CheckoutOrder } from '../../shared/models/checkout';

// Add the verified business WhatsApp number later.
// Format: country code + mobile number, without "+".
const BUSINESS_WHATSAPP_NUMBER = '919489693284';

@Injectable({
  providedIn: 'root',
})
export class WhatsAppService {

  // Check business number configuration
  isConfigured(): boolean {
    return /^[1-9]\d{7,14}$/.test(
      BUSINESS_WHATSAPP_NUMBER
    );
  }

  // Format Indian currency
  private formatCurrency(amount: number): string {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2,
    }).format(amount);
  }

  // Format delivery and packing charges
  private formatCharge(charge: number | null): string {
    return charge === null
      ? 'To be confirmed'
      : this.formatCurrency(charge);
  }

  // Generate complete order message
  generateOrderMessage(order: CheckoutOrder): string {

    const { customer, items, charges } = order;

    const lines: string[] = [
      '*SEVENS AQUATICS & PETS*',
      '*New Order Request*',
      '',
      `Order Reference: ${order.orderId}`,
      '',
      '*CUSTOMER DETAILS*',
      `Name: ${customer.fullName}`,
      `Mobile: ${customer.mobileNumber}`,
    ];

    if (customer.alternativeMobile) {
      lines.push(
        `Alternative Mobile: ${customer.alternativeMobile}`
      );
    }

    lines.push(
      '',
      '*DELIVERY ADDRESS*',
      customer.address,
      `City / Town: ${customer.city}`,
      `District: ${customer.district}`,
      `State: ${customer.state}`,
      `PIN Code: ${customer.pincode}`
    );

    if (customer.postOffice) {
      lines.push(`Post Office: ${customer.postOffice}`);
    }

    if (customer.landmark) {
      lines.push(`Landmark: ${customer.landmark}`);
    }

    lines.push('', '*ORDERED PRODUCTS*', '');

    items.forEach((item, index) => {

      lines.push(
        `${index + 1}. ${item.name}`,
        `Quantity: ${item.quantity}`,
        `Unit Price: ${this.formatCurrency(item.price)}`,
        `Subtotal: ${this.formatCurrency(
          item.price * item.quantity
        )}`,
        ''
      );

    });

    lines.push(
      '*ORDER SUMMARY*',
      `Total Quantity: ${order.totalQuantity}`,
      `Product Subtotal: ${this.formatCurrency(
        charges.productSubtotal
      )}`,
      `Delivery Charge: ${this.formatCharge(
        charges.deliveryCharge
      )}`,
      `Packing Charge: ${this.formatCharge(
        charges.packingCharge
      )}`,
      '',
      `*${charges.requiresManualConfirmation
        ? 'Current Known Total'
        : 'Estimated Total'}: ${this.formatCurrency(
          charges.estimatedTotal
        )}*`
    );

    if (customer.orderNotes) {
      lines.push(
        '',
        '*ORDER NOTES*',
        customer.orderNotes
      );
    }

    if (charges.requiresManualConfirmation) {
      lines.push(
        '',
        'Pending charges require confirmation.'
      );
    }

    lines.push(
      '',
      'Please confirm product availability, delivery charges and payment details.',
      '',
      'Thank you!'
    );

    return lines.join('\n');
  }

  // Generate WhatsApp checkout URL
  generateCheckoutUrl(order: CheckoutOrder): string {

    if (!this.isConfigured()) {
      throw new Error(
        'Business WhatsApp number is not configured.'
      );
    }

    const message = this.generateOrderMessage(order);

    return `https://wa.me/${BUSINESS_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
  }
}
