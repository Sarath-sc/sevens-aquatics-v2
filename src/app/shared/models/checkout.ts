
import { CartItem } from './cart-item';

// Customer contact and delivery information
export interface CustomerDetails {
    fullName: string;
    mobileNumber: string;
    alternativeMobile: string;
    address: string;
    landmark: string;
    city: string;
    district: string;
    state: string;
    pincode: string;
    postOffice: string;
    orderNotes: string;
}

// State-wise delivery configuration
export interface StateDeliveryRate {
    state: string;
    deliveryCharge: number;
    isEnabled: boolean;
}

// Admin-controlled shipping settings
export interface ShippingSettings {
    automaticDeliveryEnabled: boolean;
    automaticPackingEnabled: boolean;

    stateDeliveryRates: StateDeliveryRate[];

    packingCharge: number;
}

// Calculated order charges
export interface OrderCharges {
    productSubtotal: number;

    deliveryCharge: number | null;
    packingCharge: number | null;

    estimatedTotal: number;
    requiresManualConfirmation: boolean;
}

// PIN code lookup result
export interface PincodeResult {
    pincode: string;
    state: string;
    district: string;
    postOffices: string[];
}

// Complete customer order request
export interface CheckoutOrder {
    orderId: string;
    customer: CustomerDetails;
    items: CartItem[];
    totalQuantity: number;
    charges: OrderCharges;
    createdAt: string;
}
