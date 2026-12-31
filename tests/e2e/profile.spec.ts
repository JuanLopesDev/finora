import { test, expect } from "@playwright/test";
import sharp from "sharp";
test.skip(
  !process.env.FINORA_PROFILE_FIXTURE,
  "Execute node scripts/test-profile.mjs para montar a fixture isolada.",
);
test("perfil: nome, tema, recorte, exclusão e persistência da UI", async ({
  page,
}) => {
  let saved = {
    name: "Juan Lopes",
    theme: "system",
    syncNotices: true,
    avatarUrl: null as string | null,
    deletionRequestedAt: null as string | null,
  };
  await page.route("**/api/finance", (route) =>
    route.fulfill({
      json: {
        accounts: [],
        events: [],
        cards: [],
        invoices: [],
        budgets: [],
        goals: [],
      },
    }),
  );
  await page.route("**/api/profile", async (route) => {
    if (route.request().method() === "PATCH")
      saved = { ...saved, ...route.request().postDataJSON() };
    await route.fulfill({ json: saved });
  });
  await page.route("**/api/profile/avatar", async (route) => {
    saved.avatarUrl =
      route.request().method() === "DELETE"
        ? null
        : "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=";
    await route.fulfill({ json: { ok: true } });
  });
  await page.route("**/api/profile/deletion-request", async (route) => {
    saved.deletionRequestedAt = new Date().toISOString();
    await route.fulfill({ json: { ok: true } });
  });
  await page.goto("/profile-test-fixture");
  await page.getByRole("button", { name: "Abrir meu perfil" }).click();
  await expect(
    page.getByRole("heading", { name: "Meu perfil e personalização" }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "Todas as áreas", exact: true })
      .getByRole("button", { name: "Minhas contas", exact: true }),
  ).toBeVisible();
  await page.getByLabel("Nome", { exact: true }).fill("Juan Silverio");
  await page.getByRole("button", { name: "Salvar dados pessoais" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Nome atualizado." }),
  ).toBeVisible();
  expect(saved.name).toBe("Juan Silverio");
  await page
    .getByRole("combobox", { name: "Tema", exact: true })
    .selectOption("dark");
  await expect(page.locator(".finora")).toHaveClass("finora dark");
  await page.getByLabel("Mostrar avisos de sincronização concluída").uncheck();
  await expect.poll(() => saved.syncNotices).toBe(false);
  await page.getByLabel("Enviar ou trocar foto").setInputFiles({
    name: "photo.png",
    mimeType: "image/png",
    buffer: await sharp({
      create: { width: 640, height: 480, channels: 3, background: "#087f63" },
    })
      .png()
      .toBuffer(),
  });
  await expect(page.getByLabel("Prévia do recorte da foto")).toBeVisible();
  await page.getByLabel("Zoom", { exact: true }).fill("1.5");
  await page.getByRole("button", { name: "Salvar foto", exact: true }).click();
  await expect(page.getByAltText("Sua foto de perfil")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Abrir meu perfil" }).click();
  await expect(page.getByLabel("Nome", { exact: true })).toHaveValue(
    "Juan Silverio",
  );
  await expect(
    page.getByRole("combobox", { name: "Tema", exact: true }),
  ).toHaveValue("dark");
  await expect(page.getByAltText("Sua foto de perfil")).toBeVisible();
  page.on("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Remover foto", exact: true }).click();
  await expect(page.getByAltText("Sua foto de perfil")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Solicitar exclusão da conta", exact: true })
    .click();
  await page
    .getByLabel("Digite EXCLUIR MINHA CONTA")
    .fill("EXCLUIR MINHA CONTA");
  await page.getByRole("button", { name: "Confirmar solicitação" }).click();
  await expect(
    page.getByText(/Solicitação de exclusão registrada em/),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: `/tmp/finora-profile-${test.info().project.name}.png`,
    fullPage: true,
  });
});
