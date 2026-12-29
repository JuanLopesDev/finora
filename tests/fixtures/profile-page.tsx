// Copiado temporariamente pelo executor E2E. Nunca faz parte do app publicado.
import { FinanceApp } from "@/components/finance-app";
export default function Fixture() {
  return (
    <FinanceApp
      mode="live"
      userId="profile-test-user"
      email="teste@example.com"
    />
  );
}
