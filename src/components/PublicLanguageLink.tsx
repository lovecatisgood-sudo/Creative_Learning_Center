"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Lang } from "@/lib/i18n/dictionary";
import { resolveCounterpartPath } from "@/lib/public-translation-routes.mjs";

export function PublicLanguageLink({
  language,
  path,
  dark = false,
}: {
  language: Lang;
  path: string;
  dark?: boolean;
}) {
  const baseHref = resolveCounterpartPath(path, language);
  const [href, setHref] = useState(baseHref);

  useEffect(() => {
    if (!baseHref) {
      setHref(null);
      return;
    }
    const target = new URL(baseHref, window.location.origin);
    if (!target.search) target.search = window.location.search;
    if (!target.hash) target.hash = window.location.hash;
    setHref(`${target.pathname}${target.search}${target.hash}`);
  }, [baseHref]);

  const className =
    "inline-flex min-h-[44px] items-center justify-center rounded-full border px-4 text-[13px] font-bold " +
    (dark ? "border-cream/40 text-cream" : "border-line bg-card text-ink");
  const label = language === "th" ? "English" : "ไทย";
  const ariaLabel = language === "th" ? "English - เปลี่ยนเป็นภาษาอังกฤษ" : "ไทย - Switch to Thai";

  if (!href) {
    return (
      <span className={className} aria-disabled="true" aria-label={ariaLabel}>
        {label}
      </span>
    );
  }

  return (
    <Link
      href={href}
      hrefLang={language === "th" ? "en" : "th"}
      aria-label={ariaLabel}
      className={className}
    >
      {label}
    </Link>
  );
}
