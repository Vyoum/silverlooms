"use client";

import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import type { Product } from "@/lib/types/product";
import type { JewelleryHeroContent } from "@/lib/site-content/jewellery-hero";
import {
  applyJewelleryCatalogFilters,
  parseJewelleryCatalogFilters,
} from "@/features/jewellery/lib/jewellery-filters";
import { JewelleryHero } from "./jewellery-hero";
import { JewelleryProductGrid } from "./jewellery-product-grid";
import { MaterialFilterStrip } from "./material-filter-strip";

interface JewelleryCatalogProps {
  allProducts: Product[];
  heroContent: JewelleryHeroContent;
}

export function JewelleryCatalog({
  allProducts,
  heroContent,
}: JewelleryCatalogProps) {
  const searchParams = useSearchParams();
  const filters = useMemo(
    () =>
      parseJewelleryCatalogFilters({
        category: searchParams.get("category") ?? undefined,
        material: searchParams.get("material") ?? undefined,
        price: searchParams.get("price") ?? undefined,
      }),
    [searchParams],
  );
  const products = useMemo(
    () => applyJewelleryCatalogFilters(allProducts, filters),
    [allProducts, filters],
  );

  return (
    <>
      <JewelleryHero filters={filters} content={heroContent} />
      <MaterialFilterStrip filters={filters} />
      <JewelleryProductGrid products={products} filters={filters} />
    </>
  );
}
