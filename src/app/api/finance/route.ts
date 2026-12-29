import { requireUser } from "@/lib/supabase/server";
import {
  executeCommand,
  getSnapshot,
  ConflictError,
} from "@/modules/finance/application/service";
import { ZodError } from "zod";
const headers = { "Cache-Control": "private, no-store" };
function failure(error: unknown) {
  if (error instanceof ZodError)
    return Response.json(
      { error: error.issues[0]?.message ?? "Dados inválidos." },
      { status: 400, headers },
    );
  if (error instanceof Error && error.message === "UNAUTHENTICATED")
    return Response.json(
      { error: "Entre na sua conta." },
      { status: 401, headers },
    );
  if (error instanceof ConflictError)
    return Response.json({ error: error.message }, { status: 409, headers });
  // Mensagens de banco não devem revelar SQL nem dados privados.
  if (
    error instanceof Error &&
    !("query" in error) &&
    !("code" in error) &&
    !("cause" in error)
  )
    return Response.json({ error: error.message }, { status: 400, headers });
  // Registre apenas códigos técnicos permitidos; nunca SQL, parâmetros ou mensagens.
  const codes: string[] = [];
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current && typeof current === "object"; depth++) {
    const entry = current as { code?: unknown; cause?: unknown };
    if (typeof entry.code === "string" && /^[A-Z0-9_]{2,40}$/.test(entry.code))
      codes.push(entry.code);
    current = entry.cause;
  }
  console.error("FINORA_API_FAILURE", { codes });
  return Response.json(
    {
      error:
        "Não foi possível concluir. Tente novamente; a operação não será duplicada.",
    },
    { status: 500, headers },
  );
}
export async function GET() {
  try {
    const user = await requireUser();
    return Response.json(await getSnapshot(user.id), { headers });
  } catch (error) {
    return failure(error);
  }
}
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin)
    return Response.json(
      { error: "Origem não autorizada." },
      { status: 403, headers },
    );
  if (Number(request.headers.get("content-length") ?? 0) > 16384)
    return Response.json(
      { error: "Requisição muito grande." },
      { status: 413, headers },
    );
  try {
    const user = await requireUser();
    const text = await request.text();
    if (text.length > 16384)
      return Response.json(
        { error: "Requisição muito grande." },
        { status: 413, headers },
      );
    return Response.json(await executeCommand(user.id, JSON.parse(text)), {
      headers,
    });
  } catch (error) {
    return failure(error);
  }
}
