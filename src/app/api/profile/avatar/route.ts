import { sanitizeAvatar } from "@/modules/profile/image";
import { requireUser, supabaseServer } from "@/lib/supabase/server";
import {
  ensureProfile,
  setAvatar,
  readProfile,
  clearAvatarIfCurrent,
} from "@/modules/profile/service";
import {
  sameOrigin,
  profileFailure,
  privateHeaders,
} from "@/modules/profile/http";
import { MAX_IMAGE_BYTES, validateImage } from "@/modules/profile/contracts";
export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const user = await requireUser();
    if (
      !Number(request.headers.get("content-length")) ||
      Number(request.headers.get("content-length")) > MAX_IMAGE_BYTES + 65536
    )
      return Response.json(
        { error: "A imagem deve ter até 3 MB." },
        { status: 413 },
      );
    const body = await request.formData();
    const file = body.get("avatar");
    if (!(file instanceof File))
      return Response.json({ error: "Selecione uma imagem." }, { status: 400 });
    try {
      validateImage(file.type, file.size);
    } catch (e) {
      return Response.json({ error: (e as Error).message }, { status: 400 });
    }
    let buffer: Buffer;
    try {
      buffer = await sanitizeAvatar(Buffer.from(await file.arrayBuffer()));
    } catch {
      return Response.json(
        {
          error:
            "Imagem inválida. Use uma foto estática JPEG, PNG ou WebP de até 24 megapixels.",
        },
        { status: 400 },
      );
    }
    const storage = (await supabaseServer()).storage.from("avatars");
    const path = `${user.id}/${crypto.randomUUID()}.webp`;
    await ensureProfile(user.id);
    const { error } = await storage.upload(path, buffer, {
      contentType: "image/webp",
      upsert: false,
      cacheControl: "60",
    });
    if (error)
      return Response.json(
        {
          error:
            "Não foi possível enviar a foto. Verifique a configuração do Storage e tente novamente.",
        },
        { status: 503 },
      );
    let old: string | null | undefined;
    try {
      old = await setAvatar(user.id, path);
    } catch (e) {
      await storage.remove([path]);
      throw e;
    }
    if (old) await storage.remove([old]);
    return Response.json({ ok: true }, { headers: privateHeaders });
  } catch (e) {
    return profileFailure(e);
  }
}
export async function DELETE(request: Request) {
  try {
    sameOrigin(request);
    const user = await requireUser();
    await ensureProfile(user.id);
    const old = (await readProfile(user.id)).avatarPath;
    if (old) {
      const { error } = await (
        await supabaseServer()
      ).storage
        .from("avatars")
        .remove([old]);
      if (error)
        return Response.json(
          {
            error:
              "Não foi possível remover a foto do Storage. Tente novamente.",
          },
          { status: 503 },
        );
    }
    if (old) await clearAvatarIfCurrent(user.id, old);
    return Response.json({ ok: true }, { headers: privateHeaders });
  } catch (e) {
    return profileFailure(e);
  }
}
