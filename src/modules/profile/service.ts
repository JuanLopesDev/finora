import { sql } from "drizzle-orm";
import { database } from "@/lib/db";
import { profilePatch } from "./contracts";
export async function ensureProfile(userId: string, name = "") {
  await database().execute(
    sql`insert into profiles(user_id,name) values(${userId},${name.slice(0, 80)}) on conflict(user_id) do nothing`,
  );
}
export async function readProfile(userId: string) {
  const [row] = await database().execute<{
    name: string;
    theme: "light" | "dark" | "system";
    syncNotices: boolean;
    avatarPath: string | null;
    deletionRequestedAt: string | null;
  }>(
    sql`select p.name,p.theme,p.sync_notices as "syncNotices",p.avatar_path as "avatarPath",(select requested_at::text from account_deletion_requests where user_id=${userId}) as "deletionRequestedAt" from profiles p where p.user_id=${userId}`,
  );
  return row;
}
export async function patchProfile(userId: string, input: unknown) {
  const p = profilePatch.parse(input);
  await database().execute(
    sql`update profiles set name=coalesce(${p.name ?? null},name),theme=coalesce(${p.theme ?? null},theme),sync_notices=coalesce(${p.syncNotices ?? null},sync_notices),updated_at=now() where user_id=${userId}`,
  );
}
export async function setAvatar(userId: string, path: string | null) {
  if (path && (!path.startsWith(userId + "/") || path.includes("..")))
    throw new Error("Imagem inválida.");
  return database().transaction(async (tx) => {
    const [old] = await tx.execute<{ avatarPath: string | null }>(
      sql`select avatar_path as "avatarPath" from profiles where user_id=${userId} for update`,
    );
    await tx.execute(
      sql`update profiles set avatar_path=${path},updated_at=now() where user_id=${userId}`,
    );
    return old?.avatarPath;
  });
}
export async function requestDeletion(userId: string, confirmation: string) {
  if (confirmation !== "EXCLUIR MINHA CONTA")
    throw new Error("Digite EXCLUIR MINHA CONTA para confirmar.");
  await database().execute(
    sql`insert into account_deletion_requests(user_id) values(${userId}) on conflict(user_id) do nothing`,
  );
}

export async function clearAvatarIfCurrent(userId: string, path: string) {
  await database().execute(
    sql`update profiles set avatar_path=null,updated_at=now() where user_id=${userId} and avatar_path=${path}`,
  );
}
