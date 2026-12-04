
import {
  Injectable,
  signal,
  computed,
  afterNextRender,
  DestroyRef,
  inject,
} from '@angular/core';

import {
  Campaign,
  CampaignSettings,
  CampaignStatus,
} from '../../shared/models/campaign';

@Injectable({
  providedIn: 'root',
})
export class CampaignService {

  private readonly destroyRef = inject(DestroyRef);

  // Current time for automatic campaign scheduling
  private readonly currentTime = signal(Date.now());

  // Default marketing settings
  // Will be managed through Supabase later
  private readonly settings = signal<CampaignSettings>({
    bannerEnabled: true,
    autoSlideEnabled: false,
    slideInterval: 6000,
    announcementEnabled: false,
  });

  // Temporary campaign data for development
  private readonly campaigns = signal<Campaign[]>([
    {
      id: 'demo-christmas-2026',
      name: 'Christmas Special',
      slug: 'christmas-special',

      title: 'Christmas Special Offers',
      subtitle: 'Celebrate the Season',
      description:
        'Discover exclusive aquarium products and special combos.',

      desktopImageUrl: 'campaigns/christmas-desktop.webp',
      mobileImageUrl: null,
      imageAlt: 'Christmas aquarium collection',

      buttonText: 'Explore Offers',
      buttonUrl: '/offers/christmas-special',

      startDate: null,
      endDate: null,

      isActive: true,
      displayOrder: 1,

      showBanner: true,
      showCountdown: false,

      showAnnouncement: false,
      announcementText:
        'Christmas Special - Explore our exclusive offers!',

      announcementBackgroundColor: '#851c27',
      announcementTextColor: '#ffffff',

      productIds: [
        'test-001',
      ],

      comboIds: [
        'demo-combo-001',
      ],
    },
  ]);

  // Public readonly data
  readonly campaignSettings = this.settings.asReadonly();
  readonly allCampaigns = this.campaigns.asReadonly();

  constructor() {

    // Browser-only timer for SSR compatibility
    afterNextRender(() => {

      this.currentTime.set(Date.now());

      const timer = setInterval(() => {
        this.currentTime.set(Date.now());
      }, 1000);

      this.destroyRef.onDestroy(() => {
        clearInterval(timer);
      });

    });

  }

  // Determine campaign scheduling status
  getCampaignStatus(
    campaign: Campaign,
    now = this.currentTime()
  ): CampaignStatus {

    if (!campaign.isActive) {
      return 'disabled';
    }

    const start = campaign.startDate
      ? Date.parse(campaign.startDate)
      : null;

    const end = campaign.endDate
      ? Date.parse(campaign.endDate)
      : null;

    // Reject invalid scheduling dates
    if (
      (start !== null && !Number.isFinite(start)) ||
      (end !== null && !Number.isFinite(end))
    ) {
      return 'disabled';
    }

    // Reject incorrect date ranges
    if (
      start !== null &&
      end !== null &&
      end <= start
    ) {
      return 'disabled';
    }

    if (start !== null && now < start) {
      return 'scheduled';
    }

    if (end !== null && now >= end) {
      return 'expired';
    }

    return 'active';
  }

  // Get active campaigns in configured display order
  readonly activeCampaigns = computed(() => {

    const now = this.currentTime();

    return this.campaigns()
      .filter(campaign =>
        this.getCampaignStatus(campaign, now) === 'active'
      )
      .sort((a, b) =>
        a.displayOrder - b.displayOrder
      );

  });

  // Active homepage promotional banners
  readonly activeBanners = computed(() => {

    if (!this.settings().bannerEnabled) {
      return [];
    }

    return this.activeCampaigns().filter(
      campaign => campaign.showBanner
    );

  });

  // Active announcement campaigns
  readonly activeAnnouncements = computed(() => {

    if (!this.settings().announcementEnabled) {
      return [];
    }

    return this.activeCampaigns().filter(
      campaign =>
        campaign.showAnnouncement &&
        !!campaign.announcementText?.trim()
    );

  });

  // Display the first announcement by display order
  readonly currentAnnouncement = computed(() =>
    this.activeAnnouncements()[0] ?? null
  );

  // Check whether banner slider is required
  readonly hasMultipleBanners = computed(() =>
    this.activeBanners().length > 1
  );

  // Automatic slider configuration
  readonly autoSlideEnabled = computed(() =>
    this.settings().autoSlideEnabled &&
    this.hasMultipleBanners()
  );

  // Safe slider interval in milliseconds
  readonly slideInterval = computed(() => {

    const interval = this.settings().slideInterval;

    return Number.isFinite(interval)
      ? Math.max(3000, interval)
      : 6000;

  });

  // Get active campaign by slug
  getCampaignBySlug(slug: string): Campaign | null {

    return this.activeCampaigns().find(
      campaign => campaign.slug === slug
    ) ?? null;

  }

  // Calculate remaining campaign duration
  getRemainingTime(campaign: Campaign): number | null {

    if (
      !campaign.showCountdown ||
      !campaign.endDate ||
      this.getCampaignStatus(campaign) !== 'active'
    ) {
      return null;
    }

    const endTime = Date.parse(campaign.endDate);

    if (!Number.isFinite(endTime)) {
      return null;
    }

    return Math.max(
      0,
      endTime - this.currentTime()
    );

  }

  // Update marketing settings
  updateSettings(settings: CampaignSettings): void {
    this.settings.set({ ...settings });
  }

  // Replace campaigns with updated data
  // Future Supabase integration
  setCampaigns(campaigns: Campaign[]): void {
    this.campaigns.set([...campaigns]);
  }

}
