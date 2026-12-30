import { expect, test, type Page } from "@playwright/test";

async function navigate(page: Page, name: string) {
  const mobile = page.getByRole("navigation", { name: "Navegação mobile" });
  if (await mobile.isVisible()) {
    await mobile.getByRole("button", { name: "Mais", exact: true }).click();
  }
  await page
    .getByRole("button", { name, exact: true })
    .filter({ visible: true })
    .first()
    .click();
}

test("digitação, edição, exclusão, colagem e envio preservam os reais", async ({
  page,
}) => {
  await page.goto("/demo", { waitUntil: "networkidle" });
  await page
    .getByRole("button", { name: "Nova transação", exact: true })
    .click();
  const amount = page.getByLabel("Valor (R$)", { exact: true });
  await amount.pressSequentially("123456");
  await expect(amount).toHaveValue("R$ 1.234,56");
  await amount.press("Backspace");
  await expect(amount).toHaveValue("R$ 123,45");
  await amount.evaluate((input: HTMLInputElement) =>
    input.setSelectionRange(7, 7),
  );
  await amount.press("Backspace");
  await expect(amount).toHaveValue("R$ 12,45");
  await amount.fill("");
  await expect(amount).toHaveValue("");
  await amount.pressSequentially("-123456");
  await expect(amount).toHaveValue("-R$ 1.234,56");
  for (const text of ["1234.56", "R$ 1.234,56", "1000"]) {
    await amount.selectText();
    await amount.evaluate((input, text) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData("text/plain", text);
      input.dispatchEvent(
        new ClipboardEvent("paste", {
          clipboardData,
          bubbles: true,
          cancelable: true,
        }),
      );
    }, text);
    await expect(amount).toHaveValue(
      text === "1000" ? "R$ 1.000,00" : "R$ 1.234,56",
    );
  }
  await page.getByRole("button", { name: "Fechar", exact: true }).click();
  await navigate(page, "Minhas contas");
  await page
    .getByRole("button", { name: "Adicionar conta", exact: true })
    .click();
  await page.getByLabel("Nome", { exact: true }).fill("Teste de máscara");
  await page.getByLabel("Saldo inicial (R$)", { exact: true }).fill("1.234,56");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "Este ambiente é demonstrativo",
  );
});

test("todos os cadastros monetários usam a máscara", async ({ page }) => {
  await page.goto("/demo", { waitUntil: "networkidle" });
  const forms = [
    ["Minhas contas", "Adicionar conta", "Saldo inicial (R$)"],
    ["Cartões", "Adicionar cartão", "Limite (R$)"],
    ["Planejamento", "Novo", "Limite do mês (R$)"],
    ["Planejamento", "Nova meta", "Valor desejado (R$)"],
    [
      "Planejamento",
      "Contribuir ou retirar",
      "Valor reservado ou retirado (R$)",
    ],
  ];
  for (const [section, button, label] of forms) {
    await navigate(page, section);
    await page.getByRole("button", { name: button, exact: true }).click();
    const input = page.getByLabel(label, { exact: true });
    if (label === "Saldo inicial (R$)") {
      await expect(input).toHaveValue("R$ 0,00");
      await input.press("End");
      await input.press("Backspace");
      await expect(input).toHaveValue("");
    }
    await input.fill("");
    await input.pressSequentially("123456");
    await expect(input).toHaveValue("R$ 1.234,56");
    await expect(input).toHaveAttribute("inputmode", "decimal");
    if (label.includes("retirado")) {
      await input.fill("-123456");
      await expect(input).toHaveValue("-R$ 1.234,56");
    }
    await page.getByRole("button", { name: "Fechar", exact: true }).click();
  }
});
