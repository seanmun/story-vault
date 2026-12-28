"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search } from "lucide-react";
import { AccessibilityWidget } from "./AccessibilityWidget";
import type { ReactNode } from "react";

export function ArchiveHeader({ children }: { children: ReactNode }) {
  const path = usePathname();
  return (
    <header className="tp-header">
      <Brand href="/record" />
      <nav aria-label="Main">
        {[
          ["record", "Home"],
          ["stories", "Letters"],
          ["collections", "Collections"],
          ["family", "Family"],
        ].map(([url, title]) => (
          <Link
            key={url}
            href={"/" + url}
            aria-current={path.startsWith("/" + url) ? "page" : undefined}
          >
            {title}
          </Link>
        ))}
      </nav>
      <div className="tp-tools">
        <Link href="/stories#search" aria-label="Search letters">
          <Search size={22} />
        </Link>
        <AccessibilityWidget inline />
        {children}
      </div>
    </header>
  );
}

export function Brand({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="tp-brand" aria-label="To Posterity home">
      <svg viewBox="0 0 50 48" fill="currentColor" aria-hidden="true">
        <path
          d="M1 4Q15 8 29 23Q35 14 42 17L50 19 42 21Q36 24 32 31Q28 35 22 35L2 45 14 33 1 32 16 28Q8 21 1 4M8 11Q16 24 24 27L20 22Z"
          fillRule="evenodd"
        />
        <path d="M27 19Q28 10 37 2L32 19Z" />
      </svg>
      <span>
        <i>To</i> Posterity
      </span>
    </Link>
  );
}
