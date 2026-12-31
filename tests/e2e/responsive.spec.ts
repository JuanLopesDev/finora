import { expect, test, type Page } from "@playwright/test";

async function fitsScreen(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
}

async function navigate(page: Page, name: string) {
  const mobile = page.getByRole("navigation", { name: "Navegação mobile" });
  if (await mobile.isVisible()) {
    await mobile.getByRole("button", { name: "Mais", exact: true }).click();
    await page
      .getByRole("navigation", { name: "Todas as áreas", exact: true })
      .getByRole("button", { name, exact: true })
      .click();
  } else {
    await page
      .getByRole("navigation", { name: "Menu principal" })
      .getByRole("button", { name, exact: true })
      .click();
  }
}

for (const width of [320, 390, 600, 768, 1024, 1440]) {
  test(`layout cabe na tela e mantém as informações em ${width}px`, async ({
    page,
  }, info) => {
    test.skip(
      info.project.name !== "desktop",
      "Varredura de larguras independente do dispositivo.",
    );
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/demo");
    await expect(page.locator(".metric")).toHaveCount(3);
    for (const metric of await page.locator(".metric").all()) {
      await expect(metric).toBeVisible();
    }
    await expect(page.getByText("Período", { exact: true })).toBeVisible();
    await fitsScreen(page);
    // Check content widths, not just body overflow hidden by a container.
    for (const card of await page.locator(".metrics > article").all()) {
      expect(
        await card.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      ).toBe(true);
    }
    for (const section of [
      "Transações",
      "Minhas contas",
      "Cartões",
      "Planejamento",
      "Relatórios",
      "Calendário",
    ]) {
      await navigate(page, section);
      await expect(
        page.getByRole("heading", { level: 1, name: section, exact: true }),
      ).toBeVisible();
      await fitsScreen(page);
    }
    await navigate(page, "Visão geral");
    await page
      .getByRole("button", { name: "Nova transação", exact: true })
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    const box = (await dialog.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y + box.height).toBeLessThanOrEqual(844);
    expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThan(2);
    expect(
      await page
        .locator("body")
        .evaluate((el) => getComputedStyle(el).overflow),
    ).toBe("hidden");
    await dialog
      .getByLabel("Valor (R$)", { exact: true })
      .pressSequentially("123456");
    await expect(dialog.getByLabel("Valor (R$)", { exact: true })).toHaveValue(
      "R$ 1.234,56",
    );
    await dialog
      .getByRole("button", { name: "Salvar", exact: true })
      .scrollIntoViewIfNeeded();
    await expect(
      dialog.getByRole("button", { name: "Salvar", exact: true }),
    ).toBeInViewport();
    await dialog.getByRole("button", { name: "Fechar", exact: true }).click();
    expect(
      await page
        .locator("body")
        .evaluate((el) => getComputedStyle(el).overflow),
    ).not.toBe("hidden");
    await fitsScreen(page);
    await page
      .getByRole("button", { name: "Alternar tema", exact: true })
      .click();
    await expect(page.locator(".finora")).toHaveClass("finora dark");
    await fitsScreen(page);
    await page.screenshot({
      path: `/tmp/finora-responsive-dark-${width}.png`,
      fullPage: true,
    });
    await page
      .getByRole("button", { name: "Alternar tema", exact: true })
      .click();
    await page.screenshot({
      path: `/tmp/finora-responsive-${width}.png`,
      fullPage: true,
    });
  });
}

test("login e cadastro cabem em celular estreito e na horizontal", async ({
  page,
}) => {
  for (const viewport of [
    { width: 320, height: 568 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto("/login");
    await fitsScreen(page);
    await page
      .getByRole("button", { name: "Criar conta", exact: true })
      .click();
    await expect(page.getByLabel("Nome", { exact: true })).toBeVisible();
    await fitsScreen(page);
    await page
      .getByRole("button", { name: "Criar minha conta", exact: true })
      .scrollIntoViewIfNeeded();
    await expect(
      page.getByRole("button", { name: "Criar minha conta", exact: true }),
    ).toBeInViewport();
  }
});
