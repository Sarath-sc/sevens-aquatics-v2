// SEVENS Aquatics - Shared Category Model

export interface Category {
    id: string;
    name: string;
    slug: string;

    parentId: string | null;

    description?: string;
    imageUrl: string | null;

    displayOrder: number;
    isActive: boolean;
    showInNavigation: boolean;
    showOnHomepage: boolean;

    seoTitle?: string;
    seoDescription?: string;

    createdAt?: string;
    updatedAt?: string;
}

export interface CategoryNode extends Category {
    children: CategoryNode[];
}