import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { sql } from "drizzle-orm";
import { database } from "@/lib/db";
import { requireUser, supabaseServer } from "@/lib/supabase/server";
import {
  sameOrigin,
  profileFailure,
  privateHeaders,
} from "@/modules/profile/http";
const schema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("email"),
      currentPassword: z.string().min(1).max(256),
      email: z.email().max(254),
    })
    .strict(),
  z
    .object({
      action: z.literal("password"),
      currentPassword: z.string().min(1).max(256),
      password: z.string().min(12, "Use pelo menos 12 caracteres.").max(128),
      confirmation: z.string(),
      nonce: z.string().trim().max(128).optional(),
    })
    .strict()
    .refine((p) => p.password === p.confirmation, "As senhas não coincidem."),
]);
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const user = await requireUser();
    const body = await request.text();
    if (body.length > 4096)
      return Response.json({ error: "Dados muito grandes." }, { status: 413 });
    const data = schema.parse(JSON.parse(body));
    const allowed = await database().transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${user.id + "security"},0))`,
      );
      const [n] = await tx.execute<{ count: number }>(
        sql`select count(*)::int count from profile_security_attempts where user_id=${user.id} and attempted_at>now()-interval '15 minutes'`,
      );
      if (n.count >= 5) return false;
      await tx.execute(
        sql`insert into profile_security_attempts(user_id) values(${user.id})`,
      );
      await tx.execute(
        sql`delete from profile_security_attempts where user_id=${user.id} and attempted_at<now()-interval '1 day'`,
      );
      return true;
    });
    if (!allowed)
      return Response.json(
        { error: "Muitas tentativas. Aguarde 15 minutos." },
        { status: 429 },
      );
    const verifier = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      },
    );
    const verified = await verifier.auth.signInWithPassword({
      email: user.email!,
      password: data.currentPassword,
    });
    if (verified.error || verified.data.user?.id !== user.id)
      return Response.json(
        { error: "Não foi possível confirmar a senha atual." },
        { status: 400 },
      );
    const client = await supabaseServer();
    const result =
      data.action === "email"
        ? await client.auth.updateUser(
            { email: data.email },
            { emailRedirectTo: new URL("/auth/callback", request.url).href },
          )
        : await client.auth.updateUser({
            password: data.password,
            current_password: data.currentPassword,
            nonce: data.nonce || undefined,
          });
    await verifier.auth.signOut({ scope: "local" });
    if (result.error)
      return Response.json(
        {
          error:
            "Alteração não concluída. Verifique os dados e a confirmação de segurança do Supabase. Se necessário, use a recuperação de senha.",
        },
        { status: 400 },
      );
    return Response.json(
      {
        message:
          data.action === "email"
            ? "Solicitação enviada. Confirme a alteração nos e-mails indicados pelo Supabase. Seu e-mail só muda após a confirmação."
            : "Senha alterada com sucesso.",
      },
      { headers: privateHeaders },
    );
  } catch (e) {
    return profileFailure(e);
  }
}
