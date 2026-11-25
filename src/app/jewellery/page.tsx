import type { Metadata } from "next";
import { JewelleryPage } from "@/features/jewellery/jewellery-page";
import { pageMetadata } from "@/lib/seo/metadata";

export const revalidate = 3600;

export const metadata: Metadata = pageMetadata({
  title: "German Silver",
  description:
    "Handcrafted German silver, anti-tarnish, and temple jewellery from Jaipur. Earrings, necklaces, bangles, rings, and more.",
  path: "/jewellery",
  image: "/images/kurtis-hero.jpg",
});

export default function Page() {
  return <JewelleryPage />;
}
