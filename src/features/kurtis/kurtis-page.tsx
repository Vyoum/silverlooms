import { Suspense } from "react";
import { CategoryKind } from "@/features/catalog/lib/store-categories";
import { SiteHeader } from "@/components/layout/site-header";
import { Container, PageShell } from "@/components/layout/page-shell";
import { listCatalogFilterCategories } from "@/features/catalog/services/category-service";
import {
  parseKurtisCatalogFilters,
  toCatalogCategoryOptions,
} from "@/features/kurtis/lib/kurtis-filters";
import { listCatalogProducts } from "@/features/catalog/services/product-service";
import { getApparelCatalogHeroes } from "@/lib/site-content/catalog-hero";
import { CategoryHero } from "./components/category-hero";
import { KurtisCatalog } from "./components/kurtis-catalog";
import { KurtisProductGrid } from "./components/product-grid";
import { SiteFooter } from "@/components/layout/site-footer";

export async function KurtisPage() {
  const [apparelCategories, catalogHeroes, baseProducts] = await Promise.all([
    listCatalogFilterCategories(CategoryKind.APPAREL),
    getApparelCatalogHeroes(),
    listCatalogProducts("all"),
  ]);
  const categoryOptions = toCatalogCategoryOptions(apparelCategories);
  const defaultFilters = parseKurtisCatalogFilters({}, categoryOptions);

  return (
    <PageShell>
      <SiteHeader />
      <main>
        <Suspense
          fallback={
            <>
              <CategoryHero hero={catalogHeroes.all} />
              <Container>
                <div className="py-6 md:py-12">
                  <KurtisProductGrid
                    products={baseProducts}
                    sort={defaultFilters.sort}
                  />
                </div>
              </Container>
            </>
          }
        >
          <KurtisCatalog
            apparelCategories={apparelCategories}
            baseProducts={baseProducts}
            catalogHeroes={catalogHeroes}
          />
        </Suspense>
      </main>
      <SiteFooter />
    </PageShell>
  );
}
