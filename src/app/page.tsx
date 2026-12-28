import { redirect } from "next/navigation";
import { configured, supabaseServer } from "@/lib/supabase/server";
import { FinanceApp } from "@/components/finance-app";
export default async function Home() {
  if (!configured()) return <FinanceApp mode="setup" />;
  const client = await supabaseServer();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) redirect("/login");
  return <FinanceApp mode="live" userId={user.id} email={user.email} />;
}
