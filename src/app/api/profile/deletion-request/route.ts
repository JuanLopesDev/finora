import { z } from "zod";
import { requireUser } from "@/lib/supabase/server";
import { requestDeletion } from "@/modules/profile/service";
import {
  sameOrigin,
  profileFailure,
  privateHeaders,
} from "@/modules/profile/http";
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const user = await requireUser();
    const text = await request.text();
    if (text.length > 512)
      return Response.json({ error: "Dados inválidos." }, { status: 413 });
    const data = z
      .object({ confirmation: z.literal("EXCLUIR MINHA CONTA") })
      .strict()
      .parse(JSON.parse(text));
    await requestDeletion(user.id, data.confirmation);
    return Response.json(
      {
        message:
          "Solicitação registrada. A conta e os dados ainda não foram excluídos. O pedido aguarda processamento administrativo.",
      },
      { headers: privateHeaders },
    );
  } catch (e) {
    return profileFailure(e);
  }
}
