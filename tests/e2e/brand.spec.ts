import { expect, test } from "@playwright/test";
import { brand } from "../../src/lib/brand";

test("identidade do Finora no login e no painel, em ambos os temas", async ({
  page,
}, info) => {
  await page.goto("/login");
  const logo = page.getByRole("link", { name: "Finora, início" });
  await expect(logo).toBeVisible();
  await expect(logo.locator(".brand-lockup > path")).toHaveAttribute(
    "d",
    brand.markPath,
  );
  await page.screenshot({
    path: `/tmp/finora-brand-login-${info.project.name}.png`,
  });

  await page.goto("/demo");
  await expect(logo).toBeVisible();
  await expect(logo).toHaveCSS("color", "rgb(16, 75, 59)");
  await expect(logo.locator(".brand-lockup > path")).toHaveAttribute(
    "d",
    brand.markPath,
  );
  await page.screenshot({
    path: `/tmp/finora-brand-demo-${info.project.name}.png`,
  });

  await page.getByRole("button", { name: "Alternar tema" }).click();
  await expect(logo).toHaveCSS("color", "rgb(246, 243, 233)");
  await page.screenshot({
    path: `/tmp/finora-brand-dark-${info.project.name}.png`,
  });
  await page.getByRole("button", { name: "Alternar tema" }).click();
  await expect(logo).toHaveCSS("color", "rgb(16, 75, 59)");

  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("ícones PWA e ícones do navegador estão disponíveis nas dimensões corretas", async ({
  page,
}) => {
  await page.goto("/login");
  const manifest = await page.request.get("/manifest.webmanifest");
  expect(manifest.ok()).toBe(true);
  const data = await manifest.json();
  expect(data.theme_color).toBe(brand.green);
  expect(data.icons).toHaveLength(3);
  expect(data.icons[2].purpose).toBe("maskable");

  const icons: { src: string; size: number }[] = data.icons.map(
    (icon: { src: string; sizes: string }) => ({
      src: icon.src,
      size: Number(icon.sizes.split("x")[0]),
    }),
  );
  for (const [rel, size] of [
    ["icon", 192],
    ["apple-touch-icon", 180],
  ] as const) {
    const src = await page.locator(`link[rel="${rel}"]`).getAttribute("href");
    expect(src).toBeTruthy();
    icons.push({ src: src!, size });
  }
  for (const { src, size } of icons) {
    expect(
      await page.evaluate(async (url) => {
        const image = new Image();
        image.src = url;
        await image.decode();
        return [image.naturalWidth, image.naturalHeight];
      }, src),
    ).toEqual([size, size]);
  }
});
