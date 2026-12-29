import sharp from "sharp";
export async function sanitizeAvatar(input: Buffer) {
  const image = sharp(input, { limitInputPixels: 24000000, animated: false });
  const meta = await image.metadata();
  if (
    !["jpeg", "png", "webp"].includes(meta.format ?? "") ||
    (meta.pages ?? 1) > 1
  )
    throw new Error("INVALID_IMAGE");
  return image
    .rotate()
    .resize(512, 512, { fit: "cover" })
    .webp({ quality: 85 })
    .toBuffer();
}
