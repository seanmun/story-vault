"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AccessibilityWidget } from "./AccessibilityWidget";
import { ArchiveHeader, Brand } from "./ArchiveHeader";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { createClient } from "@/lib/supabase/client";
import { Mic, BookOpen, FolderOpen, Settings, LogOut } from "lucide-react";

type User = {
  email: string | null;
  displayName: string | null;
};

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);

  const isAuthPage = pathname === "/login" || pathname === "/signup";

  useEffect(() => {
    const supabase = createClient();
    let mounted = true;

    async function loadUser() {
      const {
        data: { user: authUser },
      } = await supabase.auth.getUser();
      if (!mounted) return;

      if (authUser) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("display_name")
          .eq("id", authUser.id)
          .single();
        if (!mounted) return;
        setUser({
          email: authUser.email ?? null,
          displayName:
            (profile as { display_name: string | null } | null)?.display_name ??
            null,
        });
      }
    }

    loadUser();

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (!mounted) return;
        if (session?.user) {
          setUser({
            email: session.user.email ?? null,
            displayName:
              (session.user.user_metadata?.display_name as string) ?? null,
          });
        } else {
          setUser(null);
        }
      },
    );

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const initial = (user?.displayName || user?.email || "T")
    .charAt(0)
    .toUpperCase();

  if (
    /^\/(record|stories|family|collections|settings|characters)(\/|$)/.test(
      pathname,
    )
  ) {
    const initials =
      user?.displayName
        ?.trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => word[0])
        .join("")
        .toUpperCase() || initial;
    return (
      <ArchiveHeader>
        <UserMenu
          initial={initials}
          displayName={user?.displayName ?? null}
          email={user?.email ?? null}
          onSignOut={handleSignOut}
        />
      </ArchiveHeader>
    );
  }

  return (
    <header className="tp-header tp-public-header">
      <Brand />
      {!isAuthPage && (
        <nav aria-label="Main">
          <Link href="/#how">How it works</Link>
          <Link
            href="/vision"
            aria-current={pathname === "/vision" ? "page" : undefined}
          >
            Our vision
          </Link>
        </nav>
      )}
      <div className="tp-tools">
        <AccessibilityWidget inline />
        {user ? (
          <Link href="/record">My home</Link>
        ) : pathname === "/login" ? (
          <Link href="/signup">Sign up</Link>
        ) : (
          <Link href="/login">Sign in</Link>
        )}
      </div>
    </header>
  );
}

function UserMenu({
  initial,
  displayName,
  email,
  onSignOut,
}: {
  initial: string;
  displayName: string | null;
  email: string | null;
  onSignOut: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="User menu"
        className="flex items-center justify-center h-10 w-10 rounded-full bg-primary text-primary-foreground font-heading font-semibold transition-shadow hover:shadow-md focus:outline-none focus:ring-2 focus:ring-ring/40"
      >
        {initial}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>
          <div className="flex flex-col gap-1">
            <span className="font-medium text-foreground">
              {displayName || "Storyteller"}
            </span>
            {email && (
              <span className="text-muted-foreground text-sm truncate font-normal">
                {email}
              </span>
            )}
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem>
          <Link href="/record" className="flex items-center gap-2 w-full">
            <Mic className="h-4 w-4" />
            Record
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem>
          <Link href="/stories" className="flex items-center gap-2 w-full">
            <BookOpen className="h-4 w-4" />
            Letters
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem>
          <Link href="/collections" className="flex items-center gap-2 w-full">
            <FolderOpen className="h-4 w-4" />
            Collections
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem>
          <Link href="/characters" className="flex items-center gap-2 w-full">
            People in your letters
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem>
          <Link href="/settings" className="flex items-center gap-2 w-full">
            <Settings className="h-4 w-4" />
            Settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onSignOut} className="text-destructive">
          <LogOut className="h-4 w-4 mr-2" />
          Sign Out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
