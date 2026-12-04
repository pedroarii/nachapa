import Head from "next/head";
import { useRouter } from "next/router";
import Board from "components/painel/Board.js";
import { authClient } from "lib/auth-client.js";
import { withStaff } from "lib/staff.js";
import kitchen from "models/kitchen.js";
import styles from "components/painel/painel.module.css";

export const getServerSideProps = withStaff(async (context, staff) => {
  const orders = await kitchen.listBoard(staff.store.id);
  // Datas viram texto para atravessar do servidor para a página.
  return { orders: JSON.parse(JSON.stringify(orders)) };
});

export default function Painel({ staff, orders }) {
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
      <main>
        <Board initialOrders={orders} />
      </main>
    </>
  );
}
