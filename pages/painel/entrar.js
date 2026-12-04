import Head from "next/head";
import { useRouter } from "next/router";
import { useState } from "react";
import { authClient } from "lib/auth-client.js";
import { findStaff } from "lib/staff.js";
import styles from "components/painel/painel.module.css";

export async function getServerSideProps({ req }) {
  if (process.env.ORDERING_ENABLED !== "true") return { notFound: true };
  if (await findStaff(req)) {
    return { redirect: { destination: "/painel", permanent: false } };
  }
  return { props: {} };
}

const MESSAGES = {
  401: "E-mail ou senha incorretos.",
  429: "Muitas tentativas. Espere um minuto e tente de novo.",
};

export default function Entrar() {
  const router = useRouter();
  const [status, setStatus] = useState({ sending: false, error: null });

  async function handleSubmit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setStatus({ sending: true, error: null });

    const { error } = await authClient.signIn.email({
      email: form.get("email"),
      password: form.get("password"),
    });
    if (error) {
      setStatus({
        sending: false,
        error:
          MESSAGES[error.status] ?? "Não foi possível entrar. Tente de novo.",
      });
      return;
    }
    router.replace("/painel");
  }

  return (
    <>
      <Head>
        <title>Entrar | Painel da Chapa</title>
        <meta name="robots" content="noindex" />
      </Head>
      <main className={styles.loginPage}>
        <form className={styles.loginCard} onSubmit={handleSubmit}>
          <p className={styles.kicker}>nachapa</p>
          <h1 className={styles.loginTitle}>Painel da Chapa</h1>
          <label className={styles.field}>
            <span>E-mail</span>
            <input
              name="email"
              type="email"
              autoComplete="username"
              required
              className={styles.input}
            />
          </label>
          <label className={styles.field}>
            <span>Senha</span>
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
              className={styles.input}
            />
          </label>
          {status.error && (
            <p className={styles.error} role="alert">
              {status.error}
            </p>
          )}
          <button
            type="submit"
            className={styles.primary}
            disabled={status.sending}
          >
            {status.sending ? "Entrando…" : "Entrar"}
          </button>
        </form>
      </main>
    </>
  );
}
