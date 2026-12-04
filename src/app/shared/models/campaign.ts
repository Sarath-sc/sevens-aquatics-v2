
// SEVENS Aquatics - Marketing Campaign Model

export interface Campaign {

    // Campaign identity
    id: string;
    name: string;
    slug: string;

    // Campaign content
    title: string;
    subtitle?: string;
    description?: string;

    // Banner images
    desktopImageUrl: string | null;
    mobileImageUrl: string | null;
    imageAlt?: string;

    // Button configuration
    buttonText: string;
    buttonUrl: string;

    // Campaign schedule
    startDate: string | null;
    endDate: string | null;

    // Campaign status
    isActive: boolean;
    displayOrder: number;

    // Homepage banner settings
    showBanner: boolean;

    // Countdown settings
    showCountdown: boolean;

    // Announcement bar settings
    showAnnouncement: boolean;
    announcementText?: string;
    announcementBackgroundColor?: string;
    announcementTextColor?: string;

    // Associated products and combos
    productIds: string[];
    comboIds: string[];

    // SEO
    seoTitle?: string;
    seoDescription?: string;

    // Record management
    createdAt?: string;
    updatedAt?: string;
}


// Global marketing display settings
export interface CampaignSettings {

    // Homepage promotional banner
    bannerEnabled: boolean;

    // Banner slider configuration
    autoSlideEnabled: boolean;
    slideInterval: number;

    // Global announcement bar
    announcementEnabled: boolean;

}


// Campaign scheduling status
export type CampaignStatus =
    | 'scheduled'
    | 'active'
    | 'expired'
    | 'disabled';
