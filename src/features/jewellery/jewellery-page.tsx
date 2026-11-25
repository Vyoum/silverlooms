import { Suspense } from "react";
import { SiteHeader } from "@/components/layout/site-header";
import { listJewelleryProducts } from "@/features/catalog/services/product-service";
import {
  applyJewelleryCatalogFilters,
  parseJewelleryCatalogFilters,
} from "@/features/jewellery/lib/jewellery-filters";
import { getJewelleryHeroContent } from "@/lib/site-content/jewellery-hero";
import { SiteFooter } from "@/components/layout/site-footer";
import { JewelleryCatalog } from "./components/jewellery-catalog";
import { JewelleryHero } from "./components/jewellery-hero";
import { JewelleryProductGrid } from "./components/jewellery-product-grid";
import { MaterialFilterStrip } from "./components/material-filter-strip";
import { TrustSection } from "./components/trust-section";

export async function JewelleryPage() {
  const [allProducts, heroContent] = await Promise.all([
    listJewelleryProducts(),
    getJewelleryHeroContent(),
  ]);
  const defaultFilters = parseJewelleryCatalogFilters({});
  const defaultProducts = applyJewelleryCatalogFilters(
    allProducts,
    defaultFilters,
  );

  return (
    <div className="min-h-screen bg-ink text-cream">
      <SiteHeader variant="jewellery" />
      <main>
        <Suspense
          fallback={
            <>
              <JewelleryHero filters={defaultFilters} content={heroContent} />
              <MaterialFilterStrip filters={defaultFilters} />
              <JewelleryProductGrid
                products={defaultProducts}
                filters={defaultFilters}
              />
            </>
          }
        >
          <JewelleryCatalog
            allProducts={allProducts}
            heroContent={heroContent}
          />
        </Suspense>
        <TrustSection />
      </main>
      <SiteFooter />
    </div>
  );
}
