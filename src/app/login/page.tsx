"use client";
import { useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
function LoginForm() {
  const params = useSearchParams();
  const router = useRouter();
  const [mode, setMode] = useState(
    params.get("mode") === "update"
      ? "update"
      : params.get("mode") === "reset"
        ? "reset"
        : "login",
  );
  const [message, setMessage] = useState(
    params.get("error")
      ? "O link expirou ou não pôde ser validado. Solicite um novo link."
      : "",
  );
  const [busy, setBusy] = useState(false);
  const configured =
    !!process.env.NEXT_PUBLIC_SUPABASE_URL &&
    !!process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!configured) return;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setMessage("");
    try {
      const client = supabaseBrowser();
      const email = String(data.get("email") ?? "");
      const password = String(data.get("password") ?? "");
      const callback = `${location.origin}/auth/callback`;
      const result =
        mode === "signup"
          ? await client.auth.signUp({
              email,
              password,
              options: {
                emailRedirectTo: callback,
                data: { name: String(data.get("name") ?? "").trim() },
              },
            })
          : mode === "reset"
            ? await client.auth.resetPasswordForEmail(email, {
                redirectTo: `${callback}?recovery=1`,
              })
            : mode === "update"
              ? await client.auth.updateUser({ password })
              : await client.auth.signInWithPassword({ email, password });
      if (result.error) {
        setMessage(
          "Não foi possível concluir. Confira os dados e tente novamente.",
        );
        return;
      }
      if (mode === "login" || mode === "update") {
        router.replace("/");
        router.refresh();
      } else
        setMessage(
          mode === "signup"
            ? "Cadastro enviado. Confira seu e-mail para confirmar a conta."
            : "Se houver uma conta para este e-mail, você receberá um link de recuperação.",
        );
    } catch {
      setMessage("Não foi possível conectar ao serviço. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-page">
      <Link href="/" className="logo">
        f<span>inora</span>
        <i>●</i>
      </Link>
      <div className="auth-card">
        <p className="eyebrow">SEU DINHEIRO, COM CLAREZA</p>
        <h1>
          {mode === "signup"
            ? "Comece uma nova relação com seu dinheiro."
            : mode === "reset"
              ? "Recupere seu acesso."
              : mode === "update"
                ? "Escolha uma nova senha."
                : "Bem-vindo de volta."}
        </h1>
        <p>Mais organização para fazer seus planos acontecerem.</p>
        {!configured && (
          <div className="notice">
            Supabase ainda não configurado. Preencha as variáveis do projeto
            para habilitar sua conta.
          </div>
        )}
        <form onSubmit={submit}>
          {mode === "signup" && (
            <label>
              Nome
              <input name="name" required maxLength={80} autoComplete="name" />
            </label>
          )}
          {mode !== "update" && (
            <label>
              E-mail
              <input name="email" type="email" required autoComplete="email" />
            </label>
          )}
          {mode !== "reset" && (
            <label>
              Senha
              <input
                name="password"
                type="password"
                required
                minLength={8}
                autoComplete={
                  mode === "login" ? "current-password" : "new-password"
                }
              />
            </label>
          )}
          <Button disabled={busy || !configured}>
            {busy
              ? "Aguarde…"
              : mode === "signup"
                ? "Criar minha conta"
                : mode === "reset"
                  ? "Enviar link"
                  : mode === "update"
                    ? "Salvar senha"
                    : "Entrar"}
          </Button>
        </form>
        <p role="status">{message}</p>
        <div className="auth-links">
          <button
            onClick={() => {
              setMode(mode === "signup" ? "login" : "signup");
              setMessage("");
            }}
          >
            {mode === "signup" ? "Já tenho conta" : "Criar conta"}
          </button>
          <button
            onClick={() => {
              setMode("reset");
              setMessage("");
            }}
          >
            Esqueci minha senha
          </button>
        </div>
      </div>
      <Link href="/demo">Conhecer a demonstração →</Link>
    </main>
  );
}
export default function Login() {
  return (
    <Suspense fallback={<p>Carregando…</p>}>
      <LoginForm />
    </Suspense>
  );
}
