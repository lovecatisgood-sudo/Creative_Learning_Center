import type { Metadata } from "next";
import { SITE_URL } from "@/lib/landing/site";
import { LegalArticle } from "@/components/legal/LegalArticle";
import { html } from "@/content/legal/privacy.th.html";

export const metadata: Metadata = {
  title: "นโยบายความเป็นส่วนตัว | Siamese Cat Creative Club",
  description: "วิธีที่ Siamese Cat Creative Club เก็บรวบรวม ใช้ จัดเก็บ และคุ้มครองข้อมูลของผู้ปกครองและเด็ก",
  openGraph: {
    type: "website",
    siteName: "Siamese Cat Creative Club",
    title: "Siamese Cat Creative Club",
    description: "Kids Playroom และโปรแกรม After School Explorer ใกล้เมกาบางนา",
    url: `${SITE_URL}/privacy`,
    images: [{
      url: "/landing/og-siamese-cat-creative-club.jpg",
      width: 1200,
      height: 630,
      alt: "Siamese Cat Creative Club",
    }],
  },
  alternates: {
    canonical: `${SITE_URL}/privacy`,
    languages: { th: `${SITE_URL}/privacy`, en: `${SITE_URL}/EN/privacy`, "x-default": `${SITE_URL}/privacy` },
  },
  robots: { index: true, follow: true },
};

export default function PrivacyPage() {
  return <LegalArticle html={html} language="th" path="/privacy" />;
}
