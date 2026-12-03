import { config } from "dotenv";
import { prisma } from "../src/lib/db";
import { inferCategoryIdFromLabel } from "../src/features/catalog/lib/category-utils";
config({ path: ".env.local" });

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
    throw error;
  }
}

backfillProductCategoryLinks().catch((error) => {
  console.error(error); process.exitCode = 1;
}).finally(() => prisma.$disconnect());
