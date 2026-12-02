

import {
  Component,
  input,
  signal,
  computed,
  viewChild,
  ElementRef,
  effect
} from '@angular/core';


@Component({
  selector: 'app-product-gallery',
  imports: [],
  templateUrl: './product-gallery.html',
  styleUrl: './product-gallery.scss',
})
export class ProductGallery {



  // Reset gallery when product images change
  constructor() {
    effect(() => {
      this.galleryImages();
      this.productName();

      this.selectedIndex.set(0);
      this.failedImages.set(new Set<string>());
    });
  }


  // Product image inputs
  readonly mainImage = input<string | null>(null);
  readonly images = input<string[]>([]);
  readonly productName = input<string>('');

  // Selected image index
  readonly selectedIndex = signal(0);

  // Full-screen preview state
  readonly isPreviewOpen = signal(false);
  // Reference to the native HTML dialog



  // Track images that failed to load
  private readonly failedImages = signal<Set<string>>(new Set());

  private readonly previewDialog =
    viewChild<ElementRef<HTMLDialogElement>>('previewDialog');

  // Combine images and remove duplicates
  readonly galleryImages = computed(() => {
    const images = [
      this.mainImage(),
      ...this.images(),
    ].filter(
      (image): image is string =>
        typeof image === 'string' && image.trim().length > 0
    );

    return [...new Set(images)];
  });

  // Currently selected image
  readonly selectedImage = computed(() =>
    this.galleryImages()[this.selectedIndex()] ??
    this.galleryImages()[0] ??
    null
  );

  // Select an image
  selectImage(index: number): void {
    if (index >= 0 && index < this.galleryImages().length) {
      this.selectedIndex.set(index);
    }
  }

  // Navigate to the next image
  nextImage(): void {
    const total = this.galleryImages().length;

    if (total > 0) {
      this.selectedIndex.update(
        index => (index + 1) % total
      );
    }
  }

  // Navigate to the previous image
  previousImage(): void {
    const total = this.galleryImages().length;

    if (total > 0) {
      this.selectedIndex.update(
        index => (index - 1 + total) % total
      );
    }
  }



  // Open full-screen image preview
  openPreview(): void {
    const dialog = this.previewDialog()?.nativeElement;
    const image = this.selectedImage();

    if (!dialog || !image || this.hasImageError(image)) {
      return;
    }

    if (!dialog.open) {
      dialog.showModal();
      this.isPreviewOpen.set(true);
    }
  }


  // Close full-screen image preview
  closePreview(): void {
    const dialog = this.previewDialog()?.nativeElement;

    if (dialog?.open) {
      dialog.close();
    }

    this.isPreviewOpen.set(false);
  }


  // Handle failed image loading
  handleImageError(imageUrl: string): void {
    this.failedImages.update(images => {
      const updatedImages = new Set(images);
      updatedImages.add(imageUrl);

      return updatedImages;
    });
  }

  // Check whether an image failed to load
  hasImageError(imageUrl: string): boolean {
    return this.failedImages().has(imageUrl);
  }


}
