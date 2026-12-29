"use client";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Profile } from "@/modules/profile/contracts";
export async function profileFetch(path: string, init?: RequestInit) {
  const response = await fetch(path, { ...init, cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? "Não foi possível concluir.");
  return data;
}
export function useProfile(userId: string, enabled: boolean) {
  const client = useQueryClient();
  const query = useQuery<Profile>({
    queryKey: ["profile", userId],
    enabled,
    queryFn: () => profileFetch("/api/profile"),
    staleTime: 30000,
    refetchInterval: 300000,
    refetchOnWindowFocus: true,
  });
  const [localTheme, setLocalTheme] = useState<Profile["theme"]>("system");
  const [systemDark, setSystemDark] = useState(false);
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const change = () => setSystemDark(media.matches);
    change();
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  const theme = query.data?.theme ?? localTheme;
  async function patch(
    input: Partial<Pick<Profile, "name" | "theme" | "syncNotices">>,
  ) {
    if (!enabled) {
      if (input.theme) setLocalTheme(input.theme);
      return;
    }
    const p = await profileFetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    client.setQueryData(["profile", userId], p);
  }
  return {
    query,
    patch,
    dark: theme === "dark" || (theme === "system" && systemDark),
    theme,
    refresh: () => client.invalidateQueries({ queryKey: ["profile", userId] }),
  };
}
