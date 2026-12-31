import { expect, test, type Locator } from "@playwright/test";

async function fieldIsVisible(field: Locator) {
  await expect(field).toBeInViewport();
  expect(
    await field.evaluate((input) => {
      const field = input.getBoundingClientRect();
      const dialog = input.closest("dialog")!.getBoundingClientRect();
      const footer = input
        .closest("dialog")!
        .querySelector(".dialog-footer")!
        .getBoundingClientRect();
      return (
        field.height >= 44 &&
        field.top >= dialog.top &&
        field.bottom <= Math.min(dialog.bottom, footer.top)
      );
    }),
  ).toBe(true);
}

test("nova movimentação mantém os campos acessíveis em telas baixas", async ({
  page,
}) => {
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 320, height: 568 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto("/demo", { waitUntil: "networkidle" });
    const opener = page.getByRole("button", {
      name: "Nova transação",
      exact: true,
    });
    await opener.click();
    const dialog = page.getByRole("dialog", {
      name: "Nova movimentação",
      exact: true,
    });
    await expect(dialog).toBeVisible();
    const amount = dialog.getByLabel("Valor (R$)", { exact: true });
    await amount.scrollIntoViewIfNeeded();
    await fieldIsVisible(amount);
    await amount.pressSequentially("123456");
    await expect(amount).toHaveValue("R$ 1.234,56");
    await dialog.getByText("Mais detalhes", { exact: true }).click();
    const notes = dialog.getByLabel("Observações (opcional)", { exact: true });
    await notes.focus();
    await notes.scrollIntoViewIfNeeded();
    await fieldIsVisible(notes);
    await notes.fill("Movimentação de teste");
    await expect(
      dialog.getByRole("button", { name: "Salvar", exact: true }),
    ).toBeInViewport();
    await expect(
      dialog.getByRole("button", { name: "Fechar", exact: true }),
    ).toBeInViewport();
    await expect(page.locator("body")).toHaveCSS("overflow", "hidden");
    await dialog.getByRole("button", { name: "Fechar", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator("body")).not.toHaveCSS("overflow", "hidden");
  }
});

test("janela acompanha a altura e o deslocamento do viewport visual", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    // Model the keyboard reducing only visualViewport, as on mobile Safari.
    const viewport = Object.assign(new EventTarget(), {
      height: 844,
      offsetTop: 0,
    });
    Object.defineProperty(window, "visualViewport", {
      configurable: true,
      value: viewport,
    });
  });
  await page.goto("/demo", { waitUntil: "networkidle" });
  await page
    .getByRole("button", { name: "Nova transação", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  const amount = dialog.getByLabel("Valor (R$)", { exact: true });
  await amount.fill("123456");
  await amount.focus();
  await page.evaluate(() => {
    Object.assign(window.visualViewport!, { height: 350, offsetTop: 100 });
    window.visualViewport!.dispatchEvent(new Event("resize"));
    window.visualViewport!.dispatchEvent(new Event("scroll"));
  });
  await expect
    .poll(async () => {
      const box = (await dialog.boundingBox())!;
      return box.y >= 100 && box.y + box.height <= 450;
    })
    .toBe(true);
  await fieldIsVisible(amount);
  await expect(amount).toHaveValue("R$ 1.234,56");
  const save = dialog.getByRole("button", { name: "Salvar", exact: true });
  const saveBox = (await save.boundingBox())!;
  expect(saveBox.y + saveBox.height).toBeLessThanOrEqual(450);
  await page.evaluate(() => {
    Object.assign(window.visualViewport!, { height: 844, offsetTop: 0 });
    window.visualViewport!.dispatchEvent(new Event("resize"));
  });
  await expect
    .poll(async () => (await dialog.boundingBox())!.height)
    .toBeGreaterThan(350);
  await dialog.getByRole("button", { name: "Fechar", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator("body")).not.toHaveCSS("overflow", "hidden");
});

test("formulário continua utilizável ao reduzir a área disponível", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/", { waitUntil: "networkidle" });
  await page
    .getByRole("button", { name: "Nova transação", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  const amount = dialog.getByLabel("Valor (R$)", { exact: true });
  await amount.fill("123456");
  await amount.focus();
  // Models reduced space; an actual iPhone keyboard still needs device testing.
  await page.setViewportSize({ width: 390, height: 350 });
  await amount.scrollIntoViewIfNeeded();
  await fieldIsVisible(amount);
  await expect(amount).toHaveValue("R$ 1.234,56");
  await expect(
    dialog.getByRole("button", { name: "Salvar", exact: true }),
  ).toBeInViewport();
  await expect(
    dialog.getByRole("button", { name: "Fechar", exact: true }),
  ).toBeInViewport();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.locator("body")).not.toHaveCSS("overflow", "hidden");
});
