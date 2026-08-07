import type { ProductBadge } from "@/lib/types/product";
import type { Product } from "@/lib/types/product";
import { unstable_cache } from "next/cache";
import {
  filterProductsBySort,
  type ProductSort,
} from "@/features/catalog/lib/product-sort";
import { getProductBySlug, jewelleryProducts, kurtisProducts } from "@/lib/constants/products";
import { prisma } from "@/lib/db";
import { CACHE_TAGS } from "@/lib/cache/tags";
import { buildProductImages } from "@/features/catalog/lib/product-images";
import {
  inferCategoryIdFromLabel,
  isApparelProduct,
  isJewelleryProduct,
  slugify,
} from "../lib/category-utils";
import { hasVisibleProductImage } from "../lib/visible-product-image";

type DbProduct = {
  id: string;
  slug: string;
  name: string;
  categoryLabel: string;
  collection: string | null;
  description: string | null;
  price: number;
  originalPrice: number | null;
  discountPercent: number | null;
  rating: number;
  reviewCount: number;
  imageUrl: string;
  galleryImageUrls: string[];
  badge: ProductBadge | null;
  sizes: string[];
  colors: { hex: string; name: string | null }[];
  categoryId: string | null;
  materialSlug: string | null;
  category: { slug: string; kind: string } | null;
};

function normalizeProduct(product: Product): Product {
  return {
    ...product,
    images: product.images?.length ? product.images : [product.image],
  };
}

function mapDbProduct(product: DbProduct): Product {
  const images = buildProductImages(product.imageUrl, product.galleryImageUrls);

  return normalizeProduct({
    id: product.id,
    slug: product.slug,
    name: product.name,
    category: product.categoryLabel,
    collection: product.collection ?? undefined,
    description: product.description ?? undefined,
    price: product.price,
    originalPrice: product.originalPrice ?? undefined,
    discountPercent: product.discountPercent ?? undefined,
    rating: product.rating,
    reviewCount: product.reviewCount,
    image: images[0] ?? product.imageUrl,
    images,
    badge: product.badge ?? undefined,
    sizes: product.sizes,
    colors: product.colors.map((c) => ({
      hex: c.hex,
      name: c.name ?? undefined,
    })),
    categoryId: product.categoryId ?? undefined,
    categorySlug: product.category?.slug,
    categoryKind: product.category?.kind as Product["categoryKind"],
    materialSlug: product.materialSlug ?? undefined,
  });
}

const productInclude = {
  colors: true,
  category: { select: { slug: true, kind: true } },
} as const;

async function backfillProductCategoryLinks() {
  try {
    const unlinkedCount = await prisma.product.count({
      where: { categoryId: null },
    });

    if (unlinkedCount === 0) {
      return;
    }

    const [categories, products] = await Promise.all([
      prisma.category.findMany({
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      }),
      prisma.product.findMany({
        where: { categoryId: null },
        select: {
          id: true,
          categoryLabel: true,
          categoryId: true,
          materialSlug: true,
          category: { select: { kind: true } },
        },
      }),
    ]);

    if (categories.length === 0 || products.length === 0) return;

    const storeCategories = categories.map((row) => ({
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
    }));

    await Promise.all(
      products.map(async (product) => {
        const inferredId = inferCategoryIdFromLabel(
          product.categoryLabel,
          storeCategories,
          product.materialSlug,
        );

        if (!inferredId) return;

        await prisma.product.update({
          where: { id: product.id },
          data: { categoryId: inferredId },
        });
      }),
    );
  } catch (error) {
    console.error("[catalog] Category backfill skipped:", error);
  }
}

async function loadProductsFromDatabase(): Promise<Product[] | null> {
  try {
    await backfillProductCategoryLinks();

    const dbProducts = await prisma.product.findMany({
      include: productInclude,
      orderBy: { createdAt: "desc" },
    });

    if (dbProducts.length > 0) {
      return dbProducts.map(mapDbProduct);
    }
  } catch (error) {
    console.error("[catalog] Failed to load products from database:", error);
    // fall through to static catalog
  }

  return null;
}

const getCachedProducts = unstable_cache(
  loadProductsFromDatabase,
  ["catalog-products-v3"],
  {
    tags: [CACHE_TAGS.products],
    revalidate: 60,
  },
);

function staticCatalogProducts(): Product[] {
  return [...kurtisProducts, ...jewelleryProducts].map(normalizeProduct);
}

async function fetchAllProducts(): Promise<Product[]> {
  const fromDb = await getCachedProducts();
  if (fromDb && fromDb.length > 0) {
    return fromDb;
  }

  return staticCatalogProducts();
}

export async function listProducts(): Promise<Product[]> {
  return fetchAllProducts();
}

export async function listApparelProducts(): Promise<Product[]> {
  const products = await fetchAllProducts();
  return products.filter((product) => isApparelProduct(product));
}

export async function listCatalogProducts(sort: ProductSort): Promise<Product[]> {
  const products = await fetchAllProducts();
  const apparel = products.filter((product) => isApparelProduct(product));

  if (sort === "bestseller" || sort === "new") {
    return filterProductsBySort(apparel, sort);
  }

  return apparel;
}

export async function listJewelleryProducts(): Promise<Product[]> {
  const products = await fetchAllProducts();
  return products.filter(
    (product) => isJewelleryProduct(product) && hasVisibleProductImage(product),
  );
}

export async function listNewArrivals(limit = 4): Promise<Product[]> {
  const products = await fetchAllProducts();
  return filterProductsBySort(products, "new").slice(0, limit);
}

export async function listBestsellerProducts(): Promise<{
  apparel: Product[];
  jewellery: Product[];
  showingBestsellers: boolean;
}> {
  const allProducts = await fetchAllProducts();
  const bestsellers = filterProductsBySort(allProducts, "bestseller");
  const apparelBestsellers = bestsellers.filter((product) => isApparelProduct(product));
  const jewelleryBestsellers = bestsellers.filter((product) => isJewelleryProduct(product));

  if (bestsellers.length === 0) {
    return {
      apparel: allProducts.filter((product) => isApparelProduct(product)),
      jewellery: allProducts.filter((product) => isJewelleryProduct(product)),
      showingBestsellers: false,
    };
  }

  return {
    apparel:
      apparelBestsellers.length > 0
        ? apparelBestsellers
        : allProducts.filter((product) => isApparelProduct(product)),
    jewellery:
      jewelleryBestsellers.length > 0
        ? jewelleryBestsellers
        : allProducts.filter((product) => isJewelleryProduct(product)),
    showingBestsellers: true,
  };
}

export async function resolveProductBySlug(slug: string): Promise<Product | null> {
  const cachedProduct = await unstable_cache(
    async () => {
      try {
        const dbProduct = await prisma.product.findUnique({
          where: { slug },
          include: productInclude,
        });

        if (dbProduct) {
          return mapDbProduct(dbProduct);
        }
      } catch {
        // Database unavailable — fall back to static catalog
      }

      const staticProduct = getProductBySlug(slug);
      return staticProduct ? normalizeProduct(staticProduct) : null;
    },
    ["product-by-slug", slug],
    {
      tags: [CACHE_TAGS.products, `product-${slug}`],
      revalidate: 60,
    },
  )();

  return cachedProduct;
}

export async function resolveProductIdBySlug(slug: string): Promise<string | null> {
  try {
    const dbProduct = await prisma.product.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (dbProduct) return dbProduct.id;
  } catch {
    // fall through
  }

  return getProductBySlug(slug)?.id ?? null;
}

export async function listRelatedProducts(
  currentSlug: string,
  limit = 4,
): Promise<Product[]> {
  const products = await fetchAllProducts();
  return products.filter((p) => p.slug !== currentSlug).slice(0, limit);
}

export async function searchProducts(
  query: string,
  limit = 48,
): Promise<Product[]> {
  const term = query.trim();
  if (term.length < 2) return [];

  const normalized = term.toLowerCase();

  try {
    const dbProducts = await prisma.product.findMany({
      where: {
        OR: [
          { name: { contains: term, mode: "insensitive" } },
          { categoryLabel: { contains: term, mode: "insensitive" } },
          { collection: { contains: term, mode: "insensitive" } },
          { description: { contains: term, mode: "insensitive" } },
          { slug: { contains: normalized, mode: "insensitive" } },
        ],
      },
      include: productInclude,
      orderBy: { createdAt: "desc" },
      take: limit,
    });

    if (dbProducts.length > 0) {
      return dbProducts.map(mapDbProduct);
    }
  } catch {
    // fall through to static catalog
  }

  const products = await fetchAllProducts();
  return products
    .filter(
      (product) =>
        product.name.toLowerCase().includes(normalized) ||
        product.category.toLowerCase().includes(normalized) ||
        product.collection?.toLowerCase().includes(normalized) ||
        product.description?.toLowerCase().includes(normalized) ||
        product.slug.toLowerCase().includes(normalized),
    )
    .slice(0, limit);
}

export interface CreateProductData {
  name: string;
  slug: string;
  categoryLabel: string;
  categoryId?: string;
  materialSlug?: string;
  collection?: string;
  description?: string;
  price: number;
  originalPrice?: number;
  discountPercent?: number;
  rating?: number;
  reviewCount?: number;
  imageUrl: string;
  galleryImageUrls?: string[];
  badge?: ProductBadge;
  sizes: string[];
  colors: { hex: string; name?: string }[];
  stockQuantity: number;
}

export async function createProduct(data: CreateProductData) {
  const inventorySizes = data.sizes.length > 0 ? data.sizes : ["ONE_SIZE"];

  const product = await prisma.product.create({
    data: {
      slug: data.slug,
      name: data.name,
      categoryLabel: data.categoryLabel,
      categoryId: data.categoryId,
      materialSlug: data.materialSlug,
      collection: data.collection,
      description: data.description,
      price: data.price,
      originalPrice: data.originalPrice,
      discountPercent: data.discountPercent,
      rating: data.rating ?? 4.5,
      reviewCount: data.reviewCount ?? 0,
      imageUrl: data.imageUrl,
      galleryImageUrls: data.galleryImageUrls ?? [],
      badge: data.badge,
      sizes: data.sizes,
      colors: {
        create: data.colors.map((c) => ({ hex: c.hex, name: c.name })),
      },
    },
    include: productInclude,
  });

  for (const size of inventorySizes) {
    await prisma.inventory.create({
      data: {
        productId: product.id,
        size,
        sku: size === "ONE_SIZE" ? data.slug : `${data.slug}-${size.toLowerCase()}`,
        quantity: data.stockQuantity,
        lowStockThreshold: 5,
      },
    });
  }

  return mapDbProduct(product);
}

export interface UpdateProductData {
  name: string;
  slug: string;
  categoryLabel: string;
  categoryId?: string;
  materialSlug?: string;
  collection?: string;
  description?: string;
  price: number;
  originalPrice?: number;
  discountPercent?: number;
  rating?: number;
  reviewCount?: number;
  imageUrl: string;
  galleryImageUrls?: string[];
  badge?: ProductBadge;
  sizes: string[];
  colors: { hex: string; name?: string }[];
}

export async function updateProduct(productId: string, data: UpdateProductData) {
  await prisma.productColor.deleteMany({ where: { productId } });

  const product = await prisma.product.update({
    where: { id: productId },
    data: {
      slug: data.slug,
      name: data.name,
      categoryLabel: data.categoryLabel,
      categoryId: data.categoryId,
      materialSlug: data.materialSlug,
      collection: data.collection,
      description: data.description,
      price: data.price,
      originalPrice: data.originalPrice,
      discountPercent: data.discountPercent,
      rating: data.rating ?? 4.5,
      reviewCount: data.reviewCount ?? 0,
      imageUrl: data.imageUrl,
      galleryImageUrls: data.galleryImageUrls ?? [],
      badge: data.badge,
      sizes: data.sizes,
      colors: {
        create: data.colors.map((c) => ({ hex: c.hex, name: c.name })),
      },
    },
    include: productInclude,
  });

  return mapDbProduct(product);
}

export { slugify };
