
import {
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';

import { AsyncPipe } from '@angular/common';

import {
  ActivatedRoute,
  RouterLink,
} from '@angular/router';

import { toObservable } from '@angular/core/rxjs-interop';

import {
  Observable,
  Subject,
  combineLatest,
  startWith,
  switchMap,
  map,
  catchError,
  distinctUntilChanged,
  defer,
  of,
} from 'rxjs';

import { CampaignService } from '../../../core/services/campaign';
import { ProductService } from '../../../core/services/product';
import { ComboService } from '../../../core/services/combo';

import { Campaign } from '../../../shared/models/campaign';
import { Product } from '../../../shared/models/product';
import { ResolvedCombo } from '../../../shared/models/combo';
import { LoadingState } from '../../../shared/models/loading-state';

import { ProductCard } from '../../../shared/components/product-card/product-card';
import { ComboCard } from '../../../shared/components/combo-card/combo-card';

import { ProductCardSkeleton } from '../../../shared/components/product-card-skeleton/product-card-skeleton';

// Complete campaign details
interface CampaignDetailData {

  campaign: Campaign;

  products: Product[];

  combos: ResolvedCombo[];

}

@Component({
  selector: 'app-campaign-detail',
  imports: [
    AsyncPipe,
    RouterLink,
    ProductCard,
    ComboCard,
    ProductCardSkeleton,
  ],
  templateUrl: './campaign-detail.html',
  styleUrl: './campaign-detail.scss',
})
export class CampaignDetail {

  private readonly route =
    inject(ActivatedRoute);

  private readonly campaignService =
    inject(CampaignService);

  private readonly productService =
    inject(ProductService);

  private readonly comboService =
    inject(ComboService);

  // Retry trigger
  private readonly retry$ =
    new Subject<void>();

  // Loading placeholders
  readonly skeletonItems = [1, 2, 3, 4];

  // Track unavailable images
  readonly failedImages =
    signal<Set<string>>(new Set());

  // Current campaign slug
  private readonly campaignSlug$ =
    this.route.paramMap.pipe(

      map(params => params.get('slug') ?? ''),

      distinctUntilChanged()

    );

  // Reactive active campaign data
  private readonly activeCampaigns$ =
    toObservable(
      this.campaignService.activeCampaigns
    );

  // Current campaign information
  readonly currentCampaign =
    signal<Campaign | null>(null);

  // Campaign page data
  readonly campaignState$:
    Observable<LoadingState<CampaignDetailData>> =

    combineLatest([

      this.campaignSlug$,

      this.retry$.pipe(
        startWith(undefined)
      ),

    ]).pipe(

      switchMap(([slug]) => {

        this.currentCampaign.set(null);

        this.failedImages.set(new Set());

        return this.activeCampaigns$.pipe(

          // Find the active campaign by slug
          map(campaigns =>

            campaigns.find(
              campaign => campaign.slug === slug
            ) ?? null

          ),

          distinctUntilChanged(

            (previous, current) =>

              JSON.stringify(previous) ===
              JSON.stringify(current)

          ),

          switchMap(campaign => {

            this.currentCampaign.set(campaign);

            // Campaign missing, expired or disabled
            if (!campaign) {

              return of<
                LoadingState<CampaignDetailData>
              >({

                status: 'empty',

              });

            }

            // Load assigned products and combos
            return combineLatest([

              defer(() =>
                this.productService.getProducts()
              ),

              defer(() =>
                this.comboService.getCombos()
              ),

            ]).pipe(

              map(
                ([products, combos]):
                  LoadingState<CampaignDetailData> => {

                  const campaignProducts =
                    this.resolveCampaignProducts(
                      campaign,
                      products
                    );

                  const campaignCombos =
                    this.resolveCampaignCombos(
                      campaign,
                      combos
                    );

                  return {

                    status: 'success',

                    data: {

                      campaign,

                      products: campaignProducts,

                      combos: campaignCombos,

                    },

                  };

                }

              )

            );

          }),

          catchError(() => {

            this.currentCampaign.set(null);

            return of<
              LoadingState<CampaignDetailData>
            >({

              status: 'error',

              message:
                'Unable to load campaign details. Please try again.',

            });

          }),

          startWith<
            LoadingState<CampaignDetailData>
          >({

            status: 'loading',

          })

        );

      })

    );

  // Resolve products assigned to the campaign
  private resolveCampaignProducts(

    campaign: Campaign,

    products: Product[]

  ): Product[] {

    const productMap = new Map(

      products

        .filter(product => product.isPublished)

        .map(product => [

          product.id,

          product,

        ] as const)

    );

    return [...new Set(campaign.productIds)]

      .map(id => productMap.get(id))

      .filter(

        (product): product is Product =>

          product !== undefined

      );

  }

  // Resolve active combos assigned to campaign
  private resolveCampaignCombos(

    campaign: Campaign,

    combos: ResolvedCombo[]

  ): ResolvedCombo[] {

    const comboMap = new Map(

      combos

        .filter(combo => combo.isAvailable)

        .map(combo => [

          combo.id,

          combo,

        ] as const)

    );

    return [...new Set(campaign.comboIds)]

      .map(id => comboMap.get(id))

      .filter(

        (combo): combo is ResolvedCombo =>

          combo !== undefined

      );

  }

  // Desktop campaign image
  readonly desktopImage = computed(() => {

    const campaign = this.currentCampaign();

    if (!campaign) {

      return null;

    }

    return this.getValidImage([

      campaign.desktopImageUrl,

      campaign.mobileImageUrl,

    ]);

  });

  // Mobile campaign image
  readonly mobileImage = computed(() => {

    const campaign = this.currentCampaign();

    if (!campaign) {

      return null;

    }

    return this.getValidImage([

      campaign.mobileImageUrl,

      campaign.desktopImageUrl,

    ]);

  });

  // Find first available campaign image
  private getValidImage(

    images: (string | null)[]

  ): string | null {

    return images.find(

      (image): image is string =>

        typeof image === 'string' &&

        image.trim().length > 0 &&

        !this.failedImages().has(image)

    ) ?? null;

  }

  // Campaign image alternative text
  readonly imageAlt = computed(() => {

    const campaign = this.currentCampaign();

    return campaign?.imageAlt ||

      campaign?.title ||

      campaign?.name ||

      'SEVENS Aquatics promotional campaign';

  });

  // Check whether campaign has an expiry date
  readonly hasExpiryDate = computed(() => {

    const endDate =
      this.currentCampaign()?.endDate;

    return !!endDate &&

      Number.isFinite(
        Date.parse(endDate)
      );

  });

  // Format campaign expiry date and time in IST
  readonly expiryDate = computed(() => {

    const endDate =
      this.currentCampaign()?.endDate;

    if (

      !endDate ||

      !this.hasExpiryDate()

    ) {

      return '';

    }

    return new Intl.DateTimeFormat('en-IN', {

      day: 'numeric',

      month: 'short',

      year: 'numeric',

      hour: 'numeric',

      minute: '2-digit',

      hour12: true,

      timeZone: 'Asia/Kolkata',

    }).format(
      new Date(endDate)
    );

  });

  // Handle unavailable campaign images
  handleImageError(imageUrl: string): void {

    this.failedImages.update(images => {

      const updatedImages = new Set(images);

      updatedImages.add(imageUrl);

      return updatedImages;

    });

  }

  // Retry failed campaign requests
  retryCampaign(): void {

    this.retry$.next();

  }

}
