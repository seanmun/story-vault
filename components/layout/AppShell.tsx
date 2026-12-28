"use client";

import { BottomNav } from "./BottomNav";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="tp-studio">
      <div>{children}</div>
      <BottomNav />
    </div>
  );
}
