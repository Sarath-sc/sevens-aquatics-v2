
import {
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';

import { AsyncPipe } from '@angular/common';
import { RouterLink } from '@angular/router';

import {
  Observable,
  Subject,
  defer,
  startWith,
  switchMap,
  map,
  catchError,
  of,
} from 'rxjs';

import { CampaignService } from '../../../core/services/campaign';
import { ComboService } from '../../../core/services/combo';

import { Campaign } from '../../../shared/models/campaign';
import { ResolvedCombo } from '../../../shared/models/combo';
import { LoadingState } from '../../../shared/models/loading-state';

import { ComboCard } from '../../../shared/components/combo-card/combo-card';

import { ProductCardSkeleton } from '../../../shared/components/product-card-skeleton/product-card-skeleton';

@Component({
  selector: 'app-offers-page',
  imports: [
    AsyncPipe,
    RouterLink,
    ComboCard,
    ProductCardSkeleton,
  ],
  templateUrl: './offers-page.html',
  styleUrl: './offers-page.scss',
})
export class OffersPage {

  private readonly campaignService =
    inject(CampaignService);

  private readonly comboService =
    inject(ComboService);

  // Retry trigger
  private readonly retry$ =
    new Subject<void>();

  // Loading placeholders
  readonly skeletonItems = [1, 2, 3, 4];

  // Failed campaign images
  readonly failedImages =
    signal<Set<string>>(new Set());

  // All currently active campaigns
  readonly activeCampaigns = computed(() =>

    [...this.campaignService.activeCampaigns()]
      .sort(
        (a, b) => a.displayOrder - b.displayOrder
      )

  );

  // Check active campaign availability
  readonly hasActiveCampaigns = computed(() =>

    this.activeCampaigns().length > 0

  );

  // Active combo offers and loading state
  readonly comboState$:
    Observable<LoadingState<ResolvedCombo[]>> =

    this.retry$.pipe(

      startWith(undefined),

      switchMap(() =>

        defer(() =>
          this.comboService.getCombos()
        ).pipe(

          map((combos): LoadingState<ResolvedCombo[]> =>

            combos.length > 0

              ? {
                  status: 'success',
                  data: combos,
                }

              : {
                  status: 'empty',
                }

          ),

          catchError(() =>

            of<LoadingState<ResolvedCombo[]>>({

              status: 'error',

              message:
                'Unable to load combo offers. Please try again.',

            })

          ),

          startWith<LoadingState<ResolvedCombo[]>>({

            status: 'loading',

          })

        )

      )

    );

  // Generate campaign details URL
  getCampaignUrl(campaign: Campaign): string {

    return `/offers/${campaign.slug}`;

  }

  // Get campaign image
  getCampaignImage(
    campaign: Campaign
  ): string | null {

    const images = [

      campaign.desktopImageUrl,

      campaign.mobileImageUrl,

    ];

    return images.find(

      (image): image is string =>

        typeof image === 'string' &&

        image.trim().length > 0 &&

        !this.failedImages().has(image)

    ) ?? null;

  }

  // Campaign image alternative text
  getCampaignImageAlt(
    campaign: Campaign
  ): string {

    return campaign.imageAlt ||
      campaign.title ||
      campaign.name;

  }

  // Handle unavailable campaign images
  handleImageError(imageUrl: string): void {

    this.failedImages.update(images => {

      const updatedImages = new Set(images);

      updatedImages.add(imageUrl);

      return updatedImages;

    });

  }

  // Check whether the campaign has an end date
  hasExpiryDate(campaign: Campaign): boolean {

    return !!campaign.endDate &&

      Number.isFinite(
        Date.parse(campaign.endDate)
      );

  }

  // Format campaign expiry date
  getCampaignExpiry(campaign: Campaign): string {

    if (!this.hasExpiryDate(campaign)) {

      return '';

    }

    return new Intl.DateTimeFormat('en-IN', {

      day: 'numeric',

      month: 'short',

      year: 'numeric',

      timeZone: 'Asia/Kolkata',

    }).format(
      new Date(campaign.endDate!)
    );

  }

  // Retry combo loading
  retryCombos(): void {

    this.retry$.next();

  }

}
