import { unstable_cache } from "next/cache";
import type { CategoryKind } from "@/features/catalog/lib/store-categories";
import { prisma } from "@/lib/db";
import { CACHE_TAGS } from "@/lib/cache/tags";
import {
  toMarqueeCategoryItem,
  type MarqueeCategoryItem,
} from "@/features/catalog/lib/category-href";
import {
  DEFAULT_STORE_CATEGORIES,
  type StoreCategory,
} from "@/features/catalog/lib/store-categories";
import { slugify } from "@/features/catalog/services/product-service";

function mapCategory(row: {
  id: string;
  slug: string;
  name: string;
  kind: CategoryKind;
  keywords: string[];
  showInMarquee: boolean;
  showInCatalogFilter: boolean;
  sortOrder: number;
  heroImageUrl: string | null;
  heroTitle: string | null;
  heroSubtitle: string | null;
}): StoreCategory {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    kind: row.kind,
    keywords: row.keywords,
    showInMarquee: row.showInMarquee,
    showInCatalogFilter: row.showInCatalogFilter,
    sortOrder: row.sortOrder,
    heroImageUrl: row.heroImageUrl,
    heroTitle: row.heroTitle,
    heroSubtitle: row.heroSubtitle,
  };
}

function fallbackCategories(kind?: CategoryKind): StoreCategory[] {
  const categories = DEFAULT_STORE_CATEGORIES.map((category) => ({
    ...category,
    id: `fallback-${category.slug}`,
    heroImageUrl: null,
    heroTitle: null,
    heroSubtitle: null,
  }));

  return kind ? categories.filter((category) => category.kind === kind) : categories;
}

async function queryCategoriesFromDb(): Promise<StoreCategory[]> {
  let rows = await prisma.category.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });

  if (rows.length === 0) {
    await syncDefaultCategories();
    rows = await prisma.category.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    });
  }

  return rows.map(mapCategory);
}

const getCachedCategories = unstable_cache(
  queryCategoriesFromDb,
  ["store-categories"],
  {
    tags: [CACHE_TAGS.categories],
    revalidate: 3600,
  },
);

export async function syncDefaultCategories() {
  const existing = await prisma.category.findMany({ select: { slug: true } });
  const existingSlugs = new Set(existing.map((row) => row.slug));

  const missing = DEFAULT_STORE_CATEGORIES.filter(
    (category) => !existingSlugs.has(category.slug),
  );

  if (missing.length === 0) {
    return;
  }

  await Promise.all(
    missing.map((category) =>
      prisma.category.upsert({
        where: { slug: category.slug },
        create: {
          ...category,
          heroImageUrl: null,
          heroTitle: null,
          heroSubtitle: null,
        },
        update: {},
      }),
    ),
  );
}

/** @deprecated Use syncDefaultCategories */
export const ensureDefaultCategories = syncDefaultCategories;

export async function listStoreCategories(kind?: CategoryKind) {
  try {
    const all = await getCachedCategories();
    const categories = kind ? all.filter((category) => category.kind === kind) : all;

    if (categories.length === 0) {
      return fallbackCategories(kind);
    }

    return categories;
  } catch (error) {
    console.error("[categories] Failed to load categories:", error);
    return fallbackCategories(kind);
  }
}

/** Ensures code defaults exist, then returns fresh rows for admin screens. */
export async function listStoreCategoriesForAdmin(kind?: CategoryKind) {
  try {
    await syncDefaultCategories();

    const rows = await prisma.category.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    });
    const all = rows.map(mapCategory);
    const categories = kind ? all.filter((category) => category.kind === kind) : all;

    if (categories.length === 0) {
      return fallbackCategories(kind);
    }

    return categories;
  } catch (error) {
    console.error("[categories] Failed to load categories for admin:", error);
    return fallbackCategories(kind);
  }
}

export async function listMarqueeCategories(): Promise<MarqueeCategoryItem[]> {
  const categories = await listStoreCategories();
  return categories
    .filter((category) => category.showInMarquee)
    .map(toMarqueeCategoryItem);
}

/** @deprecated Use listMarqueeCategories */
export async function listMarqueeCategoryLabels() {
  const items = await listMarqueeCategories();
  return items.map((item) => item.label);
}

export async function listCatalogFilterCategories(kind: CategoryKind) {
  const categories = await listStoreCategories(kind);
  return categories.filter((category) => category.showInCatalogFilter);
}

export async function createStoreCategory(input: {
  name: string;
  kind: CategoryKind;
  keywords?: string[];
  showInMarquee?: boolean;
  showInCatalogFilter?: boolean;
  sortOrder?: number;
  heroImageUrl?: string | null;
  heroTitle?: string | null;
  heroSubtitle?: string | null;
}) {
  const name = input.name.trim();
  if (!name) {
    throw new Error("Category name is required.");
  }

  const slug = slugify(name);
  const keywords =
    input.keywords?.map((keyword) => keyword.trim().toLowerCase()).filter(Boolean) ??
    [name.toLowerCase()];

  return prisma.category.create({
    data: {
      slug,
      name,
      kind: input.kind,
      keywords,
      showInMarquee: input.showInMarquee ?? true,
      showInCatalogFilter: input.showInCatalogFilter ?? true,
      sortOrder: input.sortOrder ?? 0,
      heroImageUrl: input.heroImageUrl ?? null,
      heroTitle: input.heroTitle ?? null,
      heroSubtitle: input.heroSubtitle ?? null,
    },
  });
}

export async function updateStoreCategory(
  id: string,
  input: {
    name?: string;
    kind?: CategoryKind;
    keywords?: string[];
    sortOrder?: number;
    heroImageUrl?: string | null;
    heroTitle?: string | null;
    heroSubtitle?: string | null;
    showInMarquee?: boolean;
    showInCatalogFilter?: boolean;
  },
) {
  const data: {
    name?: string;
    slug?: string;
    kind?: CategoryKind;
    keywords?: string[];
    sortOrder?: number;
    heroImageUrl?: string | null;
    heroTitle?: string | null;
    heroSubtitle?: string | null;
    showInMarquee?: boolean;
    showInCatalogFilter?: boolean;
  } = {};

  if (input.name !== undefined) {
    const name = input.name.trim();
    if (!name) {
      throw new Error("Category name is required.");
    }

    const nextSlug = slugify(name);
    const existing = await prisma.category.findUnique({ where: { slug: nextSlug } });
    if (existing && existing.id !== id) {
      throw new Error("Another category already uses this name.");
    }

    data.name = name;
    data.slug = nextSlug;
  }

  if (input.kind !== undefined) data.kind = input.kind;
  if (input.keywords !== undefined) data.keywords = input.keywords;
  if (input.sortOrder !== undefined) data.sortOrder = input.sortOrder;
  if (input.heroImageUrl !== undefined) data.heroImageUrl = input.heroImageUrl;
  if (input.heroTitle !== undefined) data.heroTitle = input.heroTitle;
  if (input.heroSubtitle !== undefined) data.heroSubtitle = input.heroSubtitle;
  if (input.showInMarquee !== undefined) data.showInMarquee = input.showInMarquee;
  if (input.showInCatalogFilter !== undefined) {
    data.showInCatalogFilter = input.showInCatalogFilter;
  }

  return prisma.category.update({
    where: { id },
    data,
  });
}

export async function deleteStoreCategory(id: string) {
  const linked = await prisma.product.count({ where: { categoryId: id } });
  if (linked > 0) {
    throw new Error("Cannot delete a category that still has products linked.");
  }

  await prisma.category.delete({ where: { id } });
}

export async function getCategoryBySlug(slug: string) {
  try {
    const categories = await listStoreCategories();
    return categories.find((category) => category.slug === slug) ?? null;
  } catch {
    return null;
  }
}
