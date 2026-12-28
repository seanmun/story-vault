import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const token_hash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  // Only same-origin paths: must start with a single "/" and contain no
  // backslashes ("//host", "@host", and "\" variants all shift the URL host).
  const rawNext = searchParams.get("next") ?? "";
  const next =
    rawNext.startsWith("/") && !rawNext.startsWith("//") && !rawNext.includes("\\")
      ? rawNext
      : "/record";

  const supabase = await createClient();

  async function finishLogin(user: { user_metadata: Record<string, unknown> } | null) {
    if (user?.user_metadata.signup_product === "reel-room") {
      const { error } = await supabase.rpc("tp_ensure_profile", {});
      if (error) {
        await supabase.auth.signOut({ scope: "local" });
        return NextResponse.redirect(`${origin}/login?error=profile`);
      }
    }
    return NextResponse.redirect(`${origin}${next}`);
  }

  // Handle OAuth callback (Google, etc.)
  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return finishLogin(data.user);
    }
  }

  // Handle email confirmation callback
  if (token_hash && type) {
    const { data, error } = await supabase.auth.verifyOtp({
      token_hash,
      type: type as "email" | "signup" | "recovery",
    });
    if (!error) {
      return finishLogin(data.user);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth`);
}
