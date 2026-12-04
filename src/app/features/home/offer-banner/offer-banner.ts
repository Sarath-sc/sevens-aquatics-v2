
import {
  Component,
  inject,
  signal,
  computed,
  effect,
  afterNextRender,
} from '@angular/core';

import { RouterLink } from '@angular/router';

import { CampaignService } from '../../../core/services/campaign';

@Component({
  selector: 'app-offer-banner',
  imports: [RouterLink],
  templateUrl: './offer-banner.html',
  styleUrl: './offer-banner.scss',
})
export class OfferBanner {

  private readonly campaignService =
    inject(CampaignService);

  // Active promotional banners
  readonly banners =
    this.campaignService.activeBanners;

  readonly hasMultipleBanners =
    this.campaignService.hasMultipleBanners;

  readonly showAutoSlideControl = computed(() =>
    this.campaignService.autoSlideEnabled() &&
    !this.reducedMotion()
  );

  // Slider state
  readonly activeIndex = signal(0);

  readonly isHovered = signal(false);
  readonly isFocused = signal(false);
  readonly isPaused = signal(false);

  private readonly browserReady = signal(false);
  private readonly reducedMotion = signal(false);

  // Failed banner images
  private readonly failedImages =
    signal<Set<string>>(new Set());

  // Current banner index
  readonly currentIndex = computed(() => {

    const count = this.banners().length;

    return count > 0
      ? this.activeIndex() % count
      : 0;

  });

  // Current active banner
  readonly currentBanner = computed(() =>
    this.banners()[this.currentIndex()] ?? null
  );

  // Automatic slider availability
  readonly canAutoSlide = computed(() =>
    this.browserReady() &&
    this.campaignService.autoSlideEnabled() &&
    !this.isHovered() &&
    !this.isFocused() &&
    !this.isPaused() &&
    !this.reducedMotion()
  );

  // Countdown timer
  readonly countdown = computed(() => {

    const banner = this.currentBanner();

    if (!banner) {
      return null;
    }

    const remaining =
      this.campaignService.getRemainingTime(banner);

    if (remaining === null) {
      return null;
    }

    const totalSeconds =
      Math.ceil(remaining / 1000);

    return {
      days: Math.floor(totalSeconds / 86400),

      hours: Math.floor(
        (totalSeconds % 86400) / 3600
      ),

      minutes: Math.floor(
        (totalSeconds % 3600) / 60
      ),

      seconds: totalSeconds % 60,
    };

  });

  constructor() {

    // Browser-only initialization for SSR compatibility
    afterNextRender(() => {

      this.reducedMotion.set(
        window.matchMedia(
          '(prefers-reduced-motion: reduce)'
        ).matches
      );

      this.browserReady.set(true);

    });

    // Automatic banner slider
    effect((onCleanup) => {

      if (!this.canAutoSlide()) {
        return;
      }

      const interval =
        this.campaignService.slideInterval();

      const timer = setInterval(() => {
        this.nextBanner();
      }, interval);

      onCleanup(() => {
        clearInterval(timer);
      });

    });

  }

  // Navigate to next banner
  nextBanner(): void {

    const count = this.banners().length;

    if (count <= 1) {
      return;
    }

    this.activeIndex.set(
      (this.currentIndex() + 1) % count
    );

  }

  // Navigate to previous banner
  previousBanner(): void {

    const count = this.banners().length;

    if (count <= 1) {
      return;
    }

    this.activeIndex.set(
      (this.currentIndex() - 1 + count) % count
    );

  }

  // Navigate using slider indicators
  goToBanner(index: number): void {

    if (
      Number.isInteger(index) &&
      index >= 0 &&
      index < this.banners().length
    ) {
      this.activeIndex.set(index);
    }

  }

  // Pause slider while hovering
  setHovered(value: boolean): void {
    this.isHovered.set(value);
  }

  // Pause slider during keyboard interaction
  setFocused(value: boolean): void {
    this.isFocused.set(value);
  }

  // Manual pause and resume
  toggleAutoSlide(): void {
    this.isPaused.update(value => !value);
  }

  // Format countdown values
  formatTime(value: number): string {
    return String(value).padStart(2, '0');
  }

  // Record failed image URLs
  handleImageError(imageUrl: string): void {

    this.failedImages.update(images => {

      const updatedImages = new Set(images);

      updatedImages.add(imageUrl);

      return updatedImages;

    });

  }

  // Check image availability
  hasImageError(imageUrl: string | null): boolean {

    return imageUrl === null ||
      this.failedImages().has(imageUrl);

  }

  // Desktop banner image
  readonly desktopImage = computed(() => {

    const image =
      this.currentBanner()?.desktopImageUrl ?? null;

    return this.hasImageError(image)
      ? null
      : image;

  });

  // Mobile banner image with desktop fallback
  readonly mobileImage = computed(() => {

    const image =
      this.currentBanner()?.mobileImageUrl ?? null;

    return this.hasImageError(image)
      ? this.desktopImage()
      : image;

  });

}
