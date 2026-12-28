import { requireUser } from "@/lib/supabase/server";
import { getSnapshot } from "@/modules/finance/application/service";
export async function GET() {
  try {
    const user = await requireUser();
    return Response.json(
      {
        exportedAt: new Date().toISOString(),
        data: await getSnapshot(user.id),
      },
      {
        headers: {
          "Cache-Control": "private, no-store",
          "Content-Disposition": 'attachment; filename="finora-dados.json"',
        },
      },
    );
  } catch {
    return Response.json(
      {
        error:
          "Não foi possível exportar. Verifique sua sessão e a configuração do banco.",
      },
      { status: 401 },
    );
  }
}
