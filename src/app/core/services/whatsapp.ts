
import { Injectable } from '@angular/core';

import { CheckoutOrder } from '../../shared/models/checkout';
import { CartItem } from '../../shared/models/cart-item';

// Business WhatsApp number
// Format: country code + mobile number, without "+"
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

  // Calculate item subtotal
  private getItemSubtotal(item: CartItem): number {

    return (
      Math.round(item.price * 100) *
      item.quantity
    ) / 100;

  }

  // Calculate total savings for a combo entry
  private getItemSavings(item: CartItem): number {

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

  // Calculate total combo savings
  private getTotalSavings(items: CartItem[]): number {

    return items.reduce(
      (total, item) =>
        total +
        Math.round(this.getItemSavings(item) * 100),
      0
    ) / 100;

  }

  // Generate individual product message
  private formatProductItem(
    item: CartItem,
    index: number
  ): string[] {

    return [

      `${index}. *${item.name}*`,

      `Quantity: ${item.quantity}`,

      `Unit Price: ${this.formatCurrency(
        item.price
      )}`,

      `Subtotal: ${this.formatCurrency(
        this.getItemSubtotal(item)
      )}`,

      '',

    ];

  }

  // Generate combo offer message
  private formatComboItem(
    item: CartItem,
    index: number
  ): string[] {

    const lines: string[] = [

      `${index}. *${item.name}*`,

      'Type: Combo Offer',

      `Combo Quantity: ${item.quantity}`,

      '',

      'Products Included:',

    ];

    // Display actual component quantities
    for (const component of item.comboItems ?? []) {

      const totalQuantity =
        component.quantity * item.quantity;

      lines.push(

        `- ${component.name} x ${totalQuantity}`

      );

    }

    lines.push('');

    const savings = this.getItemSavings(item);

    // Display regular price when a discount exists
    if (
      savings > 0 &&
      item.regularPrice !== undefined
    ) {

      lines.push(

        `Regular Price / Combo: ${this.formatCurrency(
          item.regularPrice
        )}`

      );

    }

    lines.push(

      `Offer Price / Combo: ${this.formatCurrency(
        item.price
      )}`,

      `Subtotal: ${this.formatCurrency(
        this.getItemSubtotal(item)
      )}`

    );

    if (savings > 0) {

      lines.push(

        `Total Savings: ${this.formatCurrency(
          savings
        )}`

      );

    }

    lines.push('');

    return lines;

  }

  // Generate complete order message
  generateOrderMessage(order: CheckoutOrder): string {

    const { customer, items, charges } = order;

    const individualProductCount = items
      .filter(item => item.itemType !== 'combo')
      .reduce(
        (total, item) => total + item.quantity,
        0
      );

    const comboCount = items
      .filter(item => item.itemType === 'combo')
      .reduce(
        (total, item) => total + item.quantity,
        0
      );

    const totalSavings =
      this.getTotalSavings(items);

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

    // Alternative mobile number
    if (customer.alternativeMobile) {

      lines.push(

        `Alternative Mobile: ${customer.alternativeMobile}`

      );

    }

    // Customer delivery address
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

      lines.push(
        `Post Office: ${customer.postOffice}`
      );

    }

    if (customer.landmark) {

      lines.push(
        `Landmark: ${customer.landmark}`
      );

    }

    // Ordered products and combos
    lines.push(

      '',

      '*ORDERED ITEMS*',

      ''

    );

    items.forEach((item, index) => {

      if (item.itemType === 'combo') {

        lines.push(

          ...this.formatComboItem(
            item,
            index + 1
          )

        );

      } else {

        lines.push(

          ...this.formatProductItem(
            item,
            index + 1
          )

        );

      }

    });

    // Order summary
    lines.push(

      '*ORDER SUMMARY*',

      `Total Items: ${order.totalQuantity}`

    );

    // Show separate counts when combos are included
    if (comboCount > 0) {

      lines.push(

        `Individual Products: ${individualProductCount}`,

        `Combo Offers: ${comboCount}`

      );

    }

    lines.push(

      `Product Subtotal: ${this.formatCurrency(
        charges.productSubtotal
      )}`

    );

    // Savings already included in selling price
    if (totalSavings > 0) {

      lines.push(

        `Total Combo Savings: ${this.formatCurrency(
          totalSavings
        )} (already included)`

      );

    }

    // Delivery and packing charges
    lines.push(

      `Delivery Charge: ${this.formatCharge(
        charges.deliveryCharge
      )}`,

      `Packing Charge: ${this.formatCharge(
        charges.packingCharge
      )}`,

      '',

      `*${charges.requiresManualConfirmation
        ? 'Current Known Total'
        : 'Estimated Total'
      }: ${this.formatCurrency(
        charges.estimatedTotal
      )}*`

    );

    // Customer order notes
    if (customer.orderNotes) {

      lines.push(

        '',

        '*ORDER NOTES*',

        customer.orderNotes

      );

    }

    // Pending charge confirmation
    if (charges.requiresManualConfirmation) {

      lines.push(

        '',

        'Pending charges require confirmation.'

      );

    }

    // Final confirmation message
    lines.push(

      '',

      'Please confirm product and combo availability, delivery charges and payment details.',

      '',

      'Thank you for shopping with SEVENS Aquatics & Pets!'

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

    const message =
      this.generateOrderMessage(order);

    return `https://wa.me/${BUSINESS_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;

  }

}
