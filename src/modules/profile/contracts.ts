import { z } from "zod";
export const profilePatch = z
  .object({
    name: z.string().trim().min(1, "Informe seu nome.").max(80).optional(),
    theme: z.enum(["light", "dark", "system"]).optional(),
    syncNotices: z.boolean().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, "Nenhuma alteração informada.");
export type Profile = {
  name: string;
  theme: "light" | "dark" | "system";
  syncNotices: boolean;
  avatarUrl: string | null;
  deletionRequestedAt: string | null;
};
export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.length
    ? (
        parts[0][0] + (parts.length > 1 ? parts.at(-1)![0] : "")
      ).toLocaleUpperCase("pt-BR")
    : "V";
}
export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export function validateImage(type: string, size: number) {
  if (!IMAGE_TYPES.includes(type))
    throw new Error("Use uma imagem JPEG, PNG ou WebP.");
  if (size <= 0 || size > MAX_IMAGE_BYTES)
    throw new Error("A imagem deve ter até 3 MB.");
}
