import type { Metadata } from "next";
import { SITE_URL } from "@/lib/landing/site";
import { LegalArticle } from "@/components/legal/LegalArticle";
import { html } from "@/content/legal/terms.html";

export const metadata: Metadata = {
  title: "Terms of Service | Siamese Cat Creative Club",
  description: "Terms for the parent-accompanied Kids Playroom, creative activities, After School Explorer, meal care, bookings, safety, and pickup.",
  openGraph: {
    type: "website",
    siteName: "Siamese Cat Creative Club",
    title: "Siamese Cat Creative Club",
    description: "Kids Playroom และโปรแกรม After School Explorer ใกล้เมกาบางนา",
    url: `${SITE_URL}/EN/terms`,
    images: [{
      url: "/landing/og-siamese-cat-creative-club.jpg",
      width: 1200,
      height: 630,
      alt: "Siamese Cat Creative Club",
    }],
  },
  alternates: {
    canonical: `${SITE_URL}/EN/terms`,
    languages: { th: `${SITE_URL}/terms`, en: `${SITE_URL}/EN/terms`, "x-default": `${SITE_URL}/terms` },
  },
  robots: { index: true, follow: true },
};

export default function EnglishTermsPage() {
  return <LegalArticle html={html} language="en" path="/terms" />;
}
