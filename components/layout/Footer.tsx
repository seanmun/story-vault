"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Brand } from "./ArchiveHeader";

export function Footer() {
  const path = usePathname();
  if (!["/", "/vision", "/changelog"].includes(path)) return null;
  return (
    <footer className="tp-end">
      <Brand />
      <nav aria-label="Footer">
        <Link href="/vision">Our vision</Link>
        <Link href="/changelog">Updates</Link>
        <Link href="/login">Sign in</Link>
        <Link href="/signup">Sign up</Link>
      </nav>
    </footer>
  );
}
