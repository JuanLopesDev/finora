import { test, expect } from "@playwright/test";
import { navigate } from "./support/navigation";

test("menu mobile termina em Perfil e mantém todas as áreas acessíveis", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/demo");
  const nav = page.getByRole("navigation", { name: "Navegação mobile" });
  await expect(nav.getByRole("button")).toHaveText([
    "Início",
    "Transações",
    "Carteira",
    "Planejamento",
    "Perfil",
  ]);
  await expect(
    page.getByRole("button", { name: "Nova transação", exact: true }),
  ).toHaveCount(1);
  await navigate(page, "Perfil");
  await expect(
    page.getByRole("heading", { name: "Meu perfil", exact: true }),
  ).toBeVisible();
  await expect(nav.getByRole("button", { name: "Perfil" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(
    page.getByRole("navigation", { name: "Todas as áreas" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Nova transação", exact: true }),
  ).toHaveCount(0);

  for (const section of ["Minhas contas", "Cartões", "Agenda"]) {
    await navigate(page, section);
    await expect(
      page.getByRole("heading", { name: section, exact: true, level: 1 }),
    ).toBeVisible();
    await expect(page.getByLabel("Período", { exact: true })).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Nova transação", exact: true }),
    ).toHaveCount(0);
  }
  await navigate(page, "Relatórios");
  await expect(
    page.getByRole("heading", { name: "Entradas e saídas", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Período", { exact: true })).toBeVisible();
});

test("busca e filtros não interferem no resumo, e o período só afeta os dados mensais", async ({
  page,
}) => {
  await page.goto("/demo");
  const initial = await page
    .locator(".recent-panel .transaction-list")
    .innerText();
  expect(initial).toContain("Internet");
  await navigate(page, "Transações");
  await page
    .getByRole("textbox", { name: "Buscar transações" })
    .fill("sem resultados aqui");
  await expect(
    page.getByText("Nenhum resultado para os filtros."),
  ).toBeVisible();
  await navigate(page, "Visão geral");
  await expect(page.locator(".recent-panel .transaction-list")).toHaveText(
    initial,
    { useInnerText: true },
  );
  const balance = await page.locator(".balance-card strong").innerText();
  await page.getByLabel("Período", { exact: true }).fill("2020-01");
  await expect(page.locator(".balance-card strong")).toHaveText(balance);
  await expect(page.locator(".recent-panel")).toContainText(
    "Nenhuma movimentação neste período.",
  );
  await navigate(page, "Planejamento");
  await page.getByRole("button", { name: "Novo", exact: true }).click();
  await expect(page.getByLabel("Mês", { exact: true })).toHaveValue("2020-01");
  await page.getByRole("button", { name: "Fechar", exact: true }).click();
});

test("compra e pagamento abrem no cartão selecionado; agenda inicia como prevista", async ({
  page,
}) => {
  await page.goto("/demo");
  await navigate(page, "Cartões");
  await page
    .getByRole("button", { name: "Registrar compra", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Tipo", { exact: true })).toHaveValue(
    "card_purchase",
  );
  await expect(dialog.getByLabel("Cartão", { exact: true })).toHaveValue(
    "demo-card",
  );
  await expect(dialog.getByLabel("Parcelas", { exact: true })).toBeVisible();
  await expect(dialog.getByLabel("Conta", { exact: true })).toHaveCount(0);
  await expect(dialog.getByLabel("Situação", { exact: true })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Fechar" }).click();
  await page.getByRole("button", { name: "Pagar fatura", exact: true }).click();
  await expect(dialog.getByLabel("Tipo", { exact: true })).toHaveValue(
    "card_payment",
  );
  await expect(dialog.getByLabel("Cartão", { exact: true })).toHaveValue(
    "demo-card",
  );
  await expect(dialog.getByLabel("Conta", { exact: true })).toBeVisible();
  await expect(dialog.getByLabel("Parcelas", { exact: true })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Fechar" }).click();
  await navigate(page, "Agenda");
  await page
    .getByRole("button", { name: "Agendar despesa", exact: true })
    .click();
  await expect(dialog.getByLabel("Situação", { exact: true })).toHaveValue(
    "planned",
  );
  await expect(dialog.getByLabel("Vencimento", { exact: true })).toHaveValue(
    /\d{4}-\d{2}-\d{2}/,
  );
  await expect(
    dialog.getByLabel("Vencimento", { exact: true }),
  ).toHaveAttribute("required", "");
  await dialog.getByRole("button", { name: "Fechar", exact: true }).click();
});

test("cadastro rápido mantém Salvar visível sem rolar, inclusive no celular estreito", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/demo");
  await page
    .getByRole("button", { name: "Nova transação", exact: true })
    .click();
  const modal = page.getByRole("dialog");
  await expect(
    modal.getByRole("button", { name: "Salvar", exact: true }),
  ).toBeInViewport();
  await expect(
    modal.getByLabel("Observações (opcional)", { exact: true }),
  ).not.toBeVisible();
  await modal.getByText("Mais detalhes", { exact: true }).click();
  await expect(
    modal.getByLabel("Observações (opcional)", { exact: true }),
  ).toBeVisible();
  await expect(
    modal.getByRole("button", { name: "Salvar", exact: true }),
  ).toBeInViewport();
});
