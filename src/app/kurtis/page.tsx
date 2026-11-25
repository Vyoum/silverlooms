import type { Metadata } from "next";
import { KurtisPage } from "@/features/kurtis/kurtis-page";
import { pageMetadata } from "@/lib/seo/metadata";

export const revalidate = 3600;

export const metadata: Metadata = pageMetadata({
  title: "Kurtis & Co-ord Sets",
  description:
    "Browse artisanal kurtis, co-ord sets, leheriya, bandhej, and everyday ethnic wear. New arrivals and bestsellers at Silver Looms.",
  path: "/kurtis",
  image: "/images/kurtis-hero.jpg",
});

export default function Page() {
  return <KurtisPage />;
}
