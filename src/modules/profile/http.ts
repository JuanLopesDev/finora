import { ZodError } from "zod";
export const privateHeaders = { "Cache-Control": "private, no-store" };
export function sameOrigin(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin)
    throw new Error("ORIGIN");
}
export function profileFailure(e: unknown) {
  if (e instanceof ZodError)
    return Response.json(
      { error: e.issues[0]?.message ?? "Dados inválidos." },
      { status: 400, headers: privateHeaders },
    );
  if (e instanceof Error && e.message === "UNAUTHENTICATED")
    return Response.json(
      { error: "Entre na sua conta." },
      { status: 401, headers: privateHeaders },
    );
  if (e instanceof Error && e.message === "ORIGIN")
    return Response.json(
      { error: "Origem não autorizada." },
      { status: 403, headers: privateHeaders },
    );
  return Response.json(
    { error: "Não foi possível salvar. Confira a conexão e tente novamente." },
    { status: 500, headers: privateHeaders },
  );
}
