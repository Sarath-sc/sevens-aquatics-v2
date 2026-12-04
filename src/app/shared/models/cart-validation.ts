
import { CartItem } from './cart-item';

// Types of cart validation issues
export type CartValidationIssueType =

  | 'product-unavailable'

  | 'combo-unavailable'

  | 'price-changed'

  | 'stock-changed'

  | 'insufficient-stock'

  | 'shared-stock-exceeded'

  | 'combo-content-changed'

  | 'combo-savings-changed'

  | 'invalid-quantity'

  | 'product-details-changed'

  | 'validation-failed';


// Validation issue severity
export type CartValidationSeverity =

  | 'info'

  | 'warning'

  | 'error';


// Cart validation status
export type CartValidationStatus =

  | 'idle'

  | 'validating'

  | 'valid'

  | 'review-required'

  | 'invalid'

  | 'error';


// Individual cart validation issue
export interface CartValidationIssue {

  type: CartValidationIssueType;

  severity: CartValidationSeverity;

  message: string;

  // Cart item identifier
  cartItemId?: string;

  // Product or combo identifier
  productId?: string;

  comboId?: string;

  itemName?: string;

  // Price comparison
  previousPrice?: number;

  currentPrice?: number;

  // Quantity comparison
  requestedQuantity?: number;

  availableQuantity?: number;

  // Stock comparison
  previousStock?: number;

  currentStock?: number;

  // Customer must review this change
  requiresReview: boolean;

  // Prevent checkout until resolved
  blocksCheckout: boolean;

}


// Current shared inventory validation
export interface CartInventoryValidation {

  productId: string;

  productName: string;

  availableStock: number;

  individualQuantity: number;

  comboQuantity: number;

  totalRequiredQuantity: number;

  remainingStock: number;

  isValid: boolean;

}


// Validation result for an individual cart item
export interface CartItemValidationResult {

  cartItemId: string;

  originalItem: CartItem;

  // Updated item using current product or combo data
  updatedItem: CartItem | null;

  issues: CartValidationIssue[];

  isAvailable: boolean;

  isValid: boolean;

  hasChanges: boolean;

  requiresReview: boolean;

  blocksCheckout: boolean;

}


// Cart pricing comparison
export interface CartValidationPricing {

  previousSubtotal: number;

  currentSubtotal: number;

  subtotalDifference: number;

  previousSavings: number;

  currentSavings: number;

  savingsDifference: number;

  hasPriceChanges: boolean;

}


// Complete cart validation result
export interface CartValidationResult {

  status: CartValidationStatus;

  originalItems: CartItem[];

  updatedItems: CartItem[];

  itemResults: CartItemValidationResult[];

  inventoryResults: CartInventoryValidation[];

  issues: CartValidationIssue[];

  pricing: CartValidationPricing;

  hasChanges: boolean;

  hasWarnings: boolean;

  hasErrors: boolean;

  requiresReview: boolean;

  canCheckout: boolean;

  validatedAt: string | null;

}
