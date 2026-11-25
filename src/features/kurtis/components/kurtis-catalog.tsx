"use client";

import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { Container } from "@/components/layout/page-shell";
import { filterProductsBySort } from "@/features/catalog/lib/product-sort";
import type { StoreCategory } from "@/features/catalog/lib/store-categories";
import type { Product } from "@/lib/types/product";
import type {
  ApparelCatalogHeroes,
  CatalogHeroContent,
} from "@/lib/site-content/catalog-hero";
import {
  applyKurtisCatalogFilters,
  parseKurtisCatalogFilters,
  toCatalogCategoryOptions,
} from "@/features/kurtis/lib/kurtis-filters";
import { ActiveFilters } from "./active-filters";
import { CategoryHero } from "./category-hero";
import { KurtisCatalogSection } from "./kurtis-catalog-section";

interface KurtisCatalogProps {
  apparelCategories: StoreCategory[];
  baseProducts: Product[];
  catalogHeroes: ApparelCatalogHeroes;
}

function resolveCategoryHero(
  category: StoreCategory | undefined,
  fallback: CatalogHeroContent,
): CatalogHeroContent {
  if (!category) return fallback;

  return {
    eyebrow: category.name,
    title: category.heroTitle ?? category.name,
    subtitle:
      category.heroSubtitle ??
      `Curated ${category.name.toLowerCase()} pieces from our Jaipur atelier`,
    imageUrl: category.heroImageUrl ?? fallback.imageUrl,
  };
}

export function KurtisCatalog({
  apparelCategories,
  baseProducts,
  catalogHeroes,
}: KurtisCatalogProps) {
  const searchParams = useSearchParams();
  const categoryOptions = useMemo(
    () => toCatalogCategoryOptions(apparelCategories),
    [apparelCategories],
  );
  const filters = useMemo(
    () =>
      parseKurtisCatalogFilters(
        {
          sort: searchParams.get("sort") ?? undefined,
          price: searchParams.get("price") ?? undefined,
          category: searchParams.get("category") ?? undefined,
          size: searchParams.get("size") ?? undefined,
          color: searchParams.get("color") ?? undefined,
        },
        categoryOptions,
      ),
    [categoryOptions, searchParams],
  );
  const collectionProducts = useMemo(
    () => filterProductsBySort(baseProducts, filters.sort),
    [baseProducts, filters.sort],
  );
  const products = useMemo(
    () =>
      applyKurtisCatalogFilters(
        collectionProducts,
        filters,
        categoryOptions,
      ),
    [categoryOptions, collectionProducts, filters],
  );
  const hero = resolveCategoryHero(
    apparelCategories.find((category) => category.slug === filters.category),
    catalogHeroes[filters.sort],
  );

  return (
    <>
      <CategoryHero hero={hero} />
      <ActiveFilters
        filters={filters}
        productCount={products.length}
        categoryOptions={categoryOptions}
      />
      <Container>
        <KurtisCatalogSection
          products={products}
          baseProducts={collectionProducts}
          filters={filters}
          categoryOptions={categoryOptions}
        />
      </Container>
    </>
  );
}
