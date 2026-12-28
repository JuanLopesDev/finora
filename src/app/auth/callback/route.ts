import { supabaseServer } from "@/lib/supabase/server";
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  if (code) {
    const client = await supabaseServer();
    const { error } = await client.auth.exchangeCodeForSession(code);
    if (!error)
      return Response.redirect(
        new URL(
          url.searchParams.get("recovery") === "1" ? "/login?mode=update" : "/",
          url.origin,
        ),
      );
  }
  return Response.redirect(new URL("/login?error=callback", url.origin));
}
