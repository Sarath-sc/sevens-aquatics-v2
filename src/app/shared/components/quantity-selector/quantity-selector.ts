
import {
  Component,
  input,
  output,
  computed,
} from '@angular/core';

@Component({
  selector: 'app-quantity-selector',
  imports: [],
  templateUrl: './quantity-selector.html',
  styleUrl: './quantity-selector.scss',
})
export class QuantitySelector {

  // Quantity configuration
  readonly quantity = input<number>(1);
  readonly minQuantity = input<number>(1);
  readonly maxQuantity = input.required<number>();
  readonly disabled = input<boolean>(false);

  // Notify the parent component
  readonly quantityChange = output<number>();

  // Validate decrease action
  readonly canDecrease = computed(() =>
    !this.disabled() &&
    this.maxQuantity() > 0 &&
    this.quantity() > this.minQuantity()
  );

  // Validate increase action
  readonly canIncrease = computed(() =>
    !this.disabled() &&
    this.maxQuantity() > 0 &&
    this.quantity() < this.maxQuantity()
  );

  // Increase quantity
  increaseQuantity(): void {
    if (this.canIncrease()) {
      this.quantityChange.emit(
        this.quantity() + 1
      );
    }
  }

  // Decrease quantity
  decreaseQuantity(): void {
    if (this.canDecrease()) {
      this.quantityChange.emit(
        this.quantity() - 1
      );
    }
  }
}
