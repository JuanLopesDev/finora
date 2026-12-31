import type { Page } from "@playwright/test";

export async function navigate(page: Page, name: string) {
  const mobile = page.getByRole("navigation", { name: "Navegação mobile" });
  if (await mobile.isVisible()) {
    if (name === "Minhas contas" || name === "Cartões") {
      await mobile
        .getByRole("button", { name: "Carteira", exact: true })
        .click();
      await page
        .getByRole("navigation", { name: "Carteira", exact: true })
        .getByRole("button", { name, exact: true })
        .click();
    } else if (name === "Relatórios") {
      await mobile.getByRole("button", { name: "Início", exact: true }).click();
      await page
        .getByRole("button", { name, exact: true })
        .filter({ visible: true })
        .click();
    } else if (name === "Agenda") {
      await mobile
        .getByRole("button", { name: "Planejamento", exact: true })
        .click();
      await page
        .getByRole("button", { name, exact: true })
        .filter({ visible: true })
        .click();
    } else {
      await mobile
        .getByRole("button", {
          name: name === "Visão geral" ? "Início" : name,
          exact: true,
        })
        .click();
    }
  } else if (name === "Perfil") {
    await page
      .getByRole("button", { name: "Abrir meu perfil", exact: true })
      .click();
  } else {
    await page
      .getByRole("navigation", { name: "Menu principal" })
      .getByRole("button", { name, exact: true })
      .click();
  }
}

export async function toggleDemoTheme(page: Page) {
  const mobile = await page
    .getByRole("navigation", { name: "Navegação mobile" })
    .isVisible();
  if (mobile) await navigate(page, "Perfil");
  await page
    .getByRole("button", { name: "Alternar tema", exact: true })
    .click();
  if (mobile) await navigate(page, "Visão geral");
}
