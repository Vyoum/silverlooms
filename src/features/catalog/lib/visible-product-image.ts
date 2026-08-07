import type { Product } from "@/lib/types/product";

/**
 * Old Supabase Storage URLs are blocked (egress quota) and render as broken
 * images. Local /images paths and other hosts are treated as visible.
 */
export function isDeadSupabaseStorageUrl(url: string | undefined | null) {
  if (!url) return false;
  const value = url.trim().toLowerCase();
  if (!value) return false;

  return (
    value.includes("supabase.co/storage/") ||
    value.includes(".supabase.co/storage/")
  );
}

export function hasVisibleProductImage(product: Pick<Product, "image" | "images">) {
  const candidates = [
    product.image,
    ...(product.images ?? []),
  ].filter(Boolean);

  if (candidates.length === 0) return false;

  // Show only if the primary image is not a dead Supabase Storage URL.
  return !isDeadSupabaseStorageUrl(candidates[0]);
}
