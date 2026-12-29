import { mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { spawnSync } from "node:child_process";
const dir = "src/app/profile-test-fixture";
await mkdir(dir);
try {
  await writeFile(
    `${dir}/page.tsx`,
    await readFile("tests/fixtures/profile-page.tsx"),
  );
  const r = spawnSync(
    "pnpm",
    ["exec", "playwright", "test", "profile.spec.ts"],
    { stdio: "inherit", env: { ...process.env, FINORA_PROFILE_FIXTURE: "1" } },
  );
  process.exitCode = r.status ?? 1;
} finally {
  await rm(dir, { recursive: true, force: true });
  // Retira tipos gerados para a rota temporária antes de typecheck/build.
  await rm(".next/dev/types", { recursive: true, force: true });
  const types = spawnSync("pnpm", ["exec", "next", "typegen"], {stdio:"inherit"});
  if(types.status !== 0) process.exitCode = types.status ?? 1;
}
