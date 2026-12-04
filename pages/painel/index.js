import Head from "next/head";
import { useRouter } from "next/router";
import { authClient } from "lib/auth-client.js";
import { withStaff } from "lib/staff.js";
import styles from "components/painel/painel.module.css";

export const getServerSideProps = withStaff();

export default function Painel({ staff }) {
  const router = useRouter();

  async function handleSignOut() {
    await authClient.signOut();
    router.replace("/painel/entrar");
  }

  return (
    <>
      <Head>
        <title>{`Painel da Chapa | ${staff.store.name}`}</title>
        <meta name="robots" content="noindex" />
      </Head>
      <header className={styles.topbar}>
        <div>
          <p className={styles.kicker}>Painel da Chapa</p>
          <h1 className={styles.storeName}>{staff.store.name}</h1>
        </div>
        <div className={styles.who}>
          <span>{staff.user.name}</span>
          <button
            type="button"
            className={styles.ghost}
            onClick={handleSignOut}
          >
            Sair
          </button>
        </div>
      </header>
      <main className={styles.board}>
        <p className={styles.empty}>Os pedidos pagos vão aparecer aqui.</p>
      </main>
    </>
  );
}
