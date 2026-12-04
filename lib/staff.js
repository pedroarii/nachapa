import { fromNodeHeaders } from "better-auth/node";
import { auth } from "lib/auth.js";
import database from "infra/database.js";

// Quem está logado no painel e de qual loja. Null quando não há sessão válida
// ou a conta não está ligada a nenhuma loja.
export async function findStaff(request) {
  const session = await auth.api.getSession({
    headers: fromNodeHeaders(request.headers),
  });
  if (!session?.user?.storeId) return null;

  const result = await database.query({
    text: "SELECT id, slug, name FROM stores WHERE id = $1;",
    values: [session.user.storeId],
  });
  if (result.rowCount === 0) return null;

  return {
    user: { id: session.user.id, name: session.user.name },
    store: result.rows[0],
  };
}

export const LOGIN_PATH = "/painel/entrar";

// getServerSideProps das páginas do painel: sem sessão, vai para o login.
export function withStaff(getProps = async () => ({})) {
  return async (context) => {
    if (process.env.ORDERING_ENABLED !== "true") return { notFound: true };

    const staff = await findStaff(context.req);
    if (!staff) {
      return { redirect: { destination: LOGIN_PATH, permanent: false } };
    }
    context.res.setHeader("Cache-Control", "private, no-store");
    const props = await getProps(context, staff);
    return { props: { staff, ...props } };
  };
}
