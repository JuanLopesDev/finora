import { it, expect, vi } from "vitest";
import sharp from "sharp";
import {
  initials,
  profilePatch,
  validateImage,
  MAX_IMAGE_BYTES,
} from "@/modules/profile/contracts";
import { sanitizeAvatar } from "@/modules/profile/image";
import { sameOrigin } from "@/modules/profile/http";
it("iniciais de nomes completos, vazios e com espaços", () => {
  expect(initials(" Juan  Lopes Silverio ")).toBe("JS");
  expect(initials("Ana")).toBe("A");
  expect(initials("")).toBe("V");
});
it("valida campos permitidos e imagens", () => {
  expect(() => profilePatch.parse({ name: "  " })).toThrow();
  expect(() => profilePatch.parse({ avatar_path: "outro/arquivo" })).toThrow();
  expect(() => profilePatch.parse({ theme: "unknown" })).toThrow();
  expect(() => validateImage("image/svg+xml", 100)).toThrow();
  expect(() => validateImage("image/png", MAX_IMAGE_BYTES + 1)).toThrow();
  expect(() => validateImage("image/webp", 100)).not.toThrow();
});
it("reencoda imagens e rejeita arquivos disfarçados", async () => {
  const original = await sharp({
    create: { width: 800, height: 600, channels: 3, background: "#087f63" },
  })
    .png()
    .toBuffer();
  const result = await sanitizeAvatar(original);
  const meta = await sharp(result).metadata();
  expect(meta).toMatchObject({ width: 512, height: 512, format: "webp" });
  expect(meta.exif).toBeUndefined();
  await expect(sanitizeAvatar(Buffer.from("<svg/>"))).rejects.toThrow();
});
it("protege operações autenticadas por cookie contra outra origem", () => {
  expect(() =>
    sameOrigin(
      new Request("https://finora.example/api/profile", {
        headers: { origin: "https://other.example" },
      }),
    ),
  ).toThrow();
  expect(() =>
    sameOrigin(
      new Request("https://finora.example/api/profile", {
        headers: { origin: "https://finora.example" },
      }),
    ),
  ).not.toThrow();
});
vi.mock("@/lib/supabase/server", () => ({
  requireUser: vi.fn(async () => {
    throw new Error("UNAUTHENTICATED");
  }),
  supabaseServer: vi.fn(),
}));
it("rejeita visitante e origem externa nas rotas de perfil", async () => {
  const profile = await import("@/app/api/profile/route");
  expect((await profile.GET()).status).toBe(401);
  expect(
    (
      await profile.PATCH(
        new Request("https://finora.example/api/profile", {
          method: "PATCH",
          headers: { origin: "https://evil.example" },
        }),
      )
    ).status,
  ).toBe(403);
  const avatar = await import("@/app/api/profile/avatar/route");
  expect(
    (
      await avatar.DELETE(
        new Request("https://finora.example/api/profile/avatar", {
          method: "DELETE",
          headers: { origin: "https://finora.example" },
        }),
      )
    ).status,
  ).toBe(401);
});
