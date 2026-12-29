import { requireUser, supabaseServer } from "@/lib/supabase/server";
import {
  ensureProfile,
  readProfile,
  patchProfile,
} from "@/modules/profile/service";
import {
  sameOrigin,
  profileFailure,
  privateHeaders,
} from "@/modules/profile/http";
async function snapshot(user: Awaited<ReturnType<typeof requireUser>>) {
  await ensureProfile(
    user.id,
    typeof user.user_metadata?.name === "string" ? user.user_metadata.name : "",
  );
  const p = await readProfile(user.id);
  let avatarUrl: string | null = null;
  if (p.avatarPath) {
    const { data } = await (
      await supabaseServer()
    ).storage
      .from("avatars")
      .createSignedUrl(p.avatarPath, 3600);
    avatarUrl = data?.signedUrl ?? null;
  }
  return { ...p, avatarPath: undefined, avatarUrl };
}
export async function GET() {
  try {
    return Response.json(await snapshot(await requireUser()), {
      headers: privateHeaders,
    });
  } catch (e) {
    return profileFailure(e);
  }
}
export async function PATCH(request: Request) {
  try {
    sameOrigin(request);
    const user = await requireUser();
    const text = await request.text();
    if (text.length > 2048)
      return Response.json({ error: "Dados muito grandes." }, { status: 413 });
    await ensureProfile(user.id);
    await patchProfile(user.id, JSON.parse(text));
    return Response.json(await snapshot(user), { headers: privateHeaders });
  } catch (e) {
    return profileFailure(e);
  }
}
