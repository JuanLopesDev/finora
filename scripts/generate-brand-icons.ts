import { writeFile } from "node:fs/promises";
import sharp from "sharp";
import { brand } from "../src/lib/brand";

// Regenerate from the repository root: node --import tsx scripts/generate-brand-icons.ts
// Standard icon uses rounded corners; maskable and Apple variants have a full
// bleed background so the operating system can apply its own shape.
function iconSvg(maskable: boolean, fullBleed = maskable) {
  const height = maskable ? 304 : 350;
  const scale = height / brand.markHeight;
  const width = brand.markWidth * scale;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${fullBleed ? 0 : 112}" fill="${brand.green}"/>
  <path d="${brand.markPath}" fill="${brand.ivory}" transform="translate(${(512 - width) / 2} ${(512 - height) / 2}) scale(${scale})"/>
</svg>
`;
}

async function main() {
  const standard = iconSvg(false);
  const maskable = iconSvg(true);
  const apple = iconSvg(false, true);
  await writeFile("public/icons/icon.svg", standard);

  const targets = [
    ["public/icons/icon-192.png", 192, standard],
    ["public/icons/icon-512.png", 512, standard],
    ["public/icons/maskable-512.png", 512, maskable],
    ["src/app/icon.png", 192, standard],
    ["src/app/apple-icon.png", 180, apple],
  ] as const;

  await Promise.all(
    targets.map(([path, size, svg]) =>
      sharp(Buffer.from(svg)).resize(size, size).png().toFile(path),
    ),
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
