import MenuPage from "components/menu/MenuPage.js";
import { NotFoundError } from "infra/errors.js";
import menu from "models/menu.js";
import store from "models/store.js";

// Enquanto não há roteamento por subdomínio (#12), a raiz mostra a XGordo.
const STORE_SLUG = "xgordo";

export async function getServerSideProps({ res }) {
  try {
    const { id, slug, name } = await store.findOneBySlug(STORE_SLUG);
    const categories = await menu.getMenu(id);

    res.setHeader(
      "Cache-Control",
      "public, s-maxage=60, stale-while-revalidate=600",
    );

    return { props: { store: { slug, name }, categories } };
  } catch (error) {
    if (error instanceof NotFoundError) {
      return { notFound: true };
    }
    throw error;
  }
}

export default MenuPage;
