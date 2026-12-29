"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Button } from "./ui/button";
import { initials, validateImage } from "@/modules/profile/contracts";
import { profileFetch, useProfile } from "./use-profile";
type ProfileState = ReturnType<typeof useProfile>;
function CropPhoto({
  url,
  onSave,
  onCancel,
  busy,
}: {
  url: string;
  onSave: (blob: Blob) => Promise<void>;
  onCancel: () => void;
  busy: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const image = useRef<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1),
    [x, setX] = useState(50),
    [y, setY] = useState(50);
  const [ready, setReady] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      image.current = img;
      setReady(true);
    };
    img.onerror = () => setError("Não foi possível abrir a imagem.");
    img.src = url;
    return () => {
      img.onload = null;
      img.onerror = null;
    };
  }, [url]);
  useEffect(() => {
    const img = image.current,
      ctx = canvas.current?.getContext("2d");
    if (!img || !ctx || !ready) return;
    const side = Math.min(img.naturalWidth, img.naturalHeight) / zoom;
    ctx.clearRect(0, 0, 512, 512);
    ctx.drawImage(
      img,
      ((img.naturalWidth - side) * x) / 100,
      ((img.naturalHeight - side) * y) / 100,
      side,
      side,
      0,
      0,
      512,
      512,
    );
  }, [zoom, x, y, ready]);
  return (
    <div className="crop-editor">
      <h3>Recortar foto</h3>
      <p className="muted">
        Ajuste o enquadramento. A prévia abaixo será sua foto de perfil.
      </p>
      <canvas
        ref={canvas}
        width={512}
        height={512}
        aria-label="Prévia do recorte da foto"
      />
      {error && <p role="alert">{error}</p>}
      <label>
        Zoom
        <input
          type="range"
          min="1"
          max="3"
          step="0.05"
          value={zoom}
          onChange={(e) => setZoom(+e.target.value)}
        />
      </label>
      <label>
        Posição horizontal
        <input
          type="range"
          min="0"
          max="100"
          value={x}
          onChange={(e) => setX(+e.target.value)}
        />
      </label>
      <label>
        Posição vertical
        <input
          type="range"
          min="0"
          max="100"
          value={y}
          onChange={(e) => setY(+e.target.value)}
        />
      </label>
      <div className="profile-actions">
        <Button
          disabled={busy || !ready}
          onClick={() =>
            canvas.current?.toBlob(
              (blob) => {
                if (blob) void onSave(blob);
                else setError("Não foi possível preparar a foto.");
              },
              "image/webp",
              0.9,
            )
          }
        >
          {busy ? "Enviando…" : "Salvar foto"}
        </Button>
        <Button variant="outline" disabled={busy} onClick={onCancel}>
          Cancelar recorte
        </Button>
      </div>
    </div>
  );
}
export function ProfileSettings({
  state,
  email,
  logout,
}: {
  state: ProfileState;
  email?: string;
  logout: () => Promise<void>;
}) {
  const p = state.query.data;
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [failed, setFailed] = useState(false),
    [photo, setPhoto] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [syncDraft, setSyncDraft] = useState<boolean | null>(null);
  const [nameDraft, setName] = useState<string | null>(null);
  const name = nameDraft ?? p?.name ?? "";
  useEffect(
    () => () => {
      if (photo) URL.revokeObjectURL(photo);
    },
    [photo],
  );
  async function run(task: () => Promise<void>, success: string) {
    setBusy(true);
    setMessage("");
    setFailed(false);
    try {
      await task();
      if (success) setMessage(success);
    } catch (e) {
      setFailed(true);
      setMessage(e instanceof Error ? e.message : "Não foi possível concluir.");
    } finally {
      setBusy(false);
    }
  }
  async function security(
    event: React.FormEvent<HTMLFormElement>,
    action: "email" | "password",
  ) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    await run(async () => {
      const result = await profileFetch("/api/profile/security", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...fields }),
      });
      form.reset();
      setMessage(result.message);
    }, "");
  }
  if (state.query.isPending)
    return (
      <section className="panel" role="status">
        Carregando seu perfil…
      </section>
    );
  if (state.query.isError)
    return (
      <section className="panel">
        <p role="alert">Não foi possível carregar seu perfil.</p>
        <Button onClick={() => state.query.refetch()}>Tentar novamente</Button>
      </section>
    );
  return (
    <div className="profile-settings">
      <header className="profile-heading">
        <p className="eyebrow">SEU ESPAÇO</p>
        <h1>Meu perfil e personalização</h1>
        <p className="muted">
          Suas informações e preferências, em todos os dispositivos.
        </p>
      </header>
      <p
        className={failed ? "notice" : "profile-feedback"}
        role={failed ? "alert" : "status"}
        aria-live="polite"
      >
        {message}
      </p>
      <div className="profile-grid">
        <section className="panel">
          <h2>Foto e dados pessoais</h2>
          <div className="profile-identity">
            <span className="avatar profile-avatar">
              {p?.avatarUrl ? (
                <img src={p.avatarUrl} alt="Sua foto de perfil" />
              ) : (
                initials(p?.name || email || "")
              )}
            </span>
            <div>
              <strong>{p?.name || "Seu perfil"}</strong>
              <p className="muted profile-email">{email}</p>
            </div>
          </div>
          <label className="profile-upload">
            Enviar ou trocar foto
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                try {
                  validateImage(file.type, file.size);
                  setPhoto(URL.createObjectURL(file));
                  setMessage("");
                } catch (error) {
                  setFailed(true);
                  setMessage((error as Error).message);
                }
              }}
            />
          </label>
          <p className="muted">
            JPEG, PNG ou WebP, até 3 MB. A foto fica em armazenamento privado.
          </p>
          {p?.avatarUrl && (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                if (confirm("Remover sua foto de perfil?"))
                  void run(async () => {
                    await profileFetch("/api/profile/avatar", {
                      method: "DELETE",
                    });
                    await state.refresh();
                  }, "Foto removida.");
              }}
            >
              Remover foto
            </Button>
          )}
          {photo && (
            <CropPhoto
              key={photo}
              url={photo}
              busy={busy}
              onCancel={() => setPhoto("")}
              onSave={(blob) =>
                run(async () => {
                  const form = new FormData();
                  form.append("avatar", blob, "avatar.webp");
                  await profileFetch("/api/profile/avatar", {
                    method: "POST",
                    body: form,
                  });
                  setPhoto("");
                  await state.refresh();
                }, "Foto de perfil atualizada.")
              }
            />
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run(() => state.patch({ name }), "Nome atualizado.");
            }}
          >
            <label>
              Nome
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                maxLength={80}
                autoComplete="name"
              />
            </label>
            <Button disabled={busy}>
              {busy ? "Salvando…" : "Salvar dados pessoais"}
            </Button>
          </form>
        </section>
        <section className="panel">
          <h2>Aparência e preferências</h2>
          <label>
            Tema
            <select
              value={state.theme}
              disabled={busy}
              onChange={(e) =>
                void run(
                  () =>
                    state.patch({
                      theme: e.target.value as "light" | "dark" | "system",
                    }),
                  "Tema salvo.",
                )
              }
            >
              <option value="system">Acompanhar o sistema</option>
              <option value="light">Claro</option>
              <option value="dark">Escuro</option>
            </select>
          </label>
          <label className="profile-check">
            <input
              type="checkbox"
              checked={syncDraft ?? p?.syncNotices ?? true}
              disabled={busy}
              onChange={(e) => {
                const value = e.target.checked;
                setSyncDraft(value);
                void run(async () => {
                  try {
                    await state.patch({ syncNotices: value });
                  } finally {
                    setSyncDraft(null);
                  }
                }, "Preferência salva.");
              }}
            />
            Mostrar avisos de sincronização concluída
          </label>
          <p className="muted">
            Erros e conflitos continuam visíveis para proteger suas operações.
            Push e lembretes por e-mail ainda não estão disponíveis.
          </p>
          <h2>Conta</h2>
          <p className="muted">Você está conectado como {email}.</p>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => void logout()}
          >
            Sair da sessão
          </Button>
          <p>
            <a href="/api/export">Exportar meus dados financeiros</a>
          </p>
          {p?.deletionRequestedAt ? (
            <p role="status">
              Solicitação de exclusão registrada em{" "}
              {new Date(p.deletionRequestedAt).toLocaleDateString("pt-BR")}.
              Aguarda processamento administrativo; os dados ainda não foram
              apagados.
            </p>
          ) : (
            <>
              <Button variant="outline" onClick={() => setDeleting(!deleting)}>
                Solicitar exclusão da conta
              </Button>
              {deleting && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const data = new FormData(e.currentTarget);
                    void run(async () => {
                      await profileFetch("/api/profile/deletion-request", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          confirmation: data.get("confirmation"),
                        }),
                      });
                      await state.refresh();
                      setDeleting(false);
                    }, "Solicitação registrada. Seus dados ainda não foram apagados.");
                  }}
                >
                  <p>
                    A exclusão inclui perfil, fotos e dados financeiros após o
                    processamento. Exporte seus dados antes de solicitar. Esta
                    ação registra um pedido; não apaga a conta imediatamente.
                  </p>
                  <label>
                    Digite EXCLUIR MINHA CONTA
                    <input
                      name="confirmation"
                      required
                      pattern="EXCLUIR MINHA CONTA"
                      autoComplete="off"
                    />
                  </label>
                  <Button disabled={busy}>Confirmar solicitação</Button>
                </form>
              )}
            </>
          )}
        </section>
        <section className="panel">
          <h2>Alterar e-mail</h2>
          <p className="muted">
            Atual: {email}. Confirme sua senha e siga os links enviados pelo
            Supabase para concluir a troca.
          </p>
          <form onSubmit={(e) => void security(e, "email")}>
            <label>
              Novo e-mail
              <input
                name="email"
                type="email"
                required
                autoComplete="email"
                maxLength={254}
              />
            </label>
            <label>
              Senha atual
              <input
                name="currentPassword"
                type="password"
                required
                autoComplete="current-password"
                maxLength={256}
              />
            </label>
            <Button disabled={busy}>Solicitar alteração de e-mail</Button>
          </form>
        </section>
        <section className="panel">
          <h2>Alterar senha</h2>
          <form onSubmit={(e) => void security(e, "password")}>
            <label>
              Senha atual
              <input
                name="currentPassword"
                type="password"
                required
                autoComplete="current-password"
                maxLength={256}
              />
            </label>
            <label>
              Nova senha
              <input
                name="password"
                type="password"
                required
                minLength={12}
                maxLength={128}
                autoComplete="new-password"
              />
            </label>
            <label>
              Confirmar nova senha
              <input
                name="confirmation"
                type="password"
                required
                minLength={12}
                maxLength={128}
                autoComplete="new-password"
              />
            </label>
            <p className="muted">
              Use pelo menos 12 caracteres. A senha atual é validada antes da
              alteração.
            </p>
            <label>
              Código de segurança (quando solicitado)
              <input
                name="nonce"
                autoComplete="one-time-code"
                maxLength={128}
              />
            </label>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const { error } =
                    await supabaseBrowser().auth.reauthenticate();
                  if (error)
                    throw new Error(
                      "Não foi possível enviar o código. Tente novamente.",
                    );
                }, "Código de segurança solicitado. Confira o e-mail da sua conta.")
              }
            >
              Enviar código de segurança
            </Button>
            <Button disabled={busy}>Salvar nova senha</Button>
          </form>
          <p>
            <a href="/login?mode=reset">Esqueci minha senha</a>
          </p>
        </section>
      </div>
    </div>
  );
}
