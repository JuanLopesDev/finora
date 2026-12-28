// Captura opcional com dados fictícios. Não captura contas reais.
import { spawnSync } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import chromium from "@sparticuz/chromium";
const destination = path.resolve(process.argv[2] ?? "preview");
await mkdir(destination, { recursive: true });
const executable =
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ??
  (process.platform === "linux" ? await chromium.executablePath() : undefined);
const result = spawnSync(
  process.platform === "win32" ? "pnpm.cmd" : "pnpm",
  ["test:e2e"],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      FINORA_PREVIEW_DIR: destination,
      ...(executable
        ? { PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH: executable }
        : {}),
    },
  },
);
process.exitCode = result.status ?? 1;
