import { test, expect } from "@playwright/test";
test("demonstração explícita, navegação, formulário e privacidade", async ({
  page,
}) => {
  await page.goto("/demo");
  await expect(
    page.getByRole("heading", { name: "Um olhar para suas finanças." }),
  ).toBeVisible();
  await expect(
    page.getByText("Demonstração · dados fictícios para conhecer a interface"),
  ).toBeVisible();
  await expect(page.getByText("R$ 12.972,40")).toBeVisible();
  if (process.env.FINORA_PREVIEW_DIR) {
    await page.waitForTimeout(500);
    await page.screenshot({
      path: `${process.env.FINORA_PREVIEW_DIR}/finora-${page.viewportSize()!.width < 600 ? "iphone" : "desktop"}.png`,
      fullPage: true,
    });
  }
  await page
    .getByRole("button", { name: "Ocultar valores", exact: true })
    .click();
  await expect(page.getByText("R$ 12.972,40")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Mostrar valores", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Nova transação", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Fechar", exact: true }).click();
  const mobile = await page
    .getByRole("navigation", { name: "Navegação mobile" })
    .isVisible();
  await (
    mobile
      ? page
          .getByRole("navigation", { name: "Navegação mobile" })
          .getByRole("button", { name: "Planejamento" })
      : page.getByRole("button", { name: "Planejamento", exact: true }).first()
  ).click();
  await expect(
    page.getByRole("heading", { name: "Orçamentos por categoria" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();
});
test("modo sem credenciais é explícito", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByText("Configuração inicial · conecte o Supabase para começar"),
  ).toBeVisible();
});
test("API não autoriza visitante nem POST de outra origem", async ({
  request,
}) => {
  const get = await request.get("/api/finance");
  expect(get.ok()).toBeFalsy();
  const post = await request.post("/api/finance", {
    headers: { Origin: "https://invalid.example" },
    data: {},
  });
  expect(post.status()).toBe(403);
});
