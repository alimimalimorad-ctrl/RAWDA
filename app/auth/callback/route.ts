import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

type CookieOptions = {
  domain?: string;
  expires?: Date;
  httpOnly?: boolean;
  maxAge?: number;
  path?: string;
  sameSite?: boolean | "lax" | "strict" | "none";
  secure?: boolean;
  priority?: "low" | "medium" | "high";
  partitioned?: boolean;
};

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const rawType = searchParams.get("type");
  const requestedNext = searchParams.get("next") ?? "/";
  const safeNext = requestedNext.startsWith("/") && !requestedNext.startsWith("//") ? requestedNext : "/";
  const authError = searchParams.get("error_description") ?? searchParams.get("error");

  if (authError) return NextResponse.redirect(new URL(`/login?error=invite_verification_failed`, origin));

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return NextResponse.redirect(new URL("/login?error=supabase_not_configured", origin));

  let response = NextResponse.redirect(new URL(safeNext, origin));
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookies: { name: string; value: string; options?: CookieOptions }[]) {
        cookies.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.redirect(new URL(safeNext, origin));
        cookies.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  let authFailure: string | null = null;
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    authFailure = error?.message ?? null;
  } else if (tokenHash && rawType && ["invite", "email", "signup", "recovery", "magiclink"].includes(rawType)) {
    const type = rawType as "invite" | "email" | "signup" | "recovery" | "magiclink";
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    authFailure = error?.message ?? null;
  } else {
    return NextResponse.redirect(new URL("/login?error=auth_callback_missing_token", origin));
  }

  if (authFailure) return NextResponse.redirect(new URL("/login?error=auth_verification_failed", origin));

  const { data: userData } = await supabase.auth.getUser();
  if (userData.user) {
    const { data: membership } = await supabase
      .from("memberships")
      .select("role")
      .eq("user_id", userData.user.id)
      .eq("is_active", true)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    const destination = rawType === "recovery" || requestedNext === "/reset-password"
      ? "/reset-password"
      : searchParams.has("next")
        ? safeNext
        : membership?.role === "parent"
          ? "/portal"
          : membership
            ? "/"
            : "/onboarding";
    response.headers.set("Location", new URL(destination, origin).toString());
  }

  return response;
}
