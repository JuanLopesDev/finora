import Link from "next/link";
export default function Offline() {
  return (
    <main className="auth-page">
      <div className="auth-card">
        <p className="eyebrow">FINORA</p>
        <h1>Você está offline.</h1>
        <p>
          Se o aplicativo já estiver aberto, seus dados sincronizados continuam
          disponíveis. Novas movimentações ficam pendentes de validação.
        </p>
        <p>
          Uma nova abertura sem conexão apresenta esta página para proteger seus
          dados privados.
        </p>
        <Link className="button primary" href="/">
          Tentar novamente
        </Link>
      </div>
    </main>
  );
}
