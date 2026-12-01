import { NotFoundError } from "infra/errors.js";
import menu from "models/menu.js";
import store from "models/store.js";
import { getServerSideProps } from "pages/index.js";

jest.mock("models/store.js", () => ({ findOneBySlug: jest.fn() }));
jest.mock("models/menu.js", () => ({ getMenu: jest.fn() }));

function createContext() {
  return { res: { setHeader: jest.fn() } };
}

beforeEach(() => {
  jest.resetAllMocks();
});

describe("home page getServerSideProps", () => {
  test("loads the XGordo menu and passes only public store fields", async () => {
    delete process.env.ORDERING_ENABLED;
    store.findOneBySlug.mockResolvedValue({
      id: "store-id",
      slug: "xgordo",
      name: "X Gordo Express",
      created_at: new Date(),
    });
    menu.getMenu.mockResolvedValue([
      { id: "c1", name: "Lanches", products: [] },
    ]);

    const result = await getServerSideProps(createContext());

    expect(store.findOneBySlug).toHaveBeenCalledWith("xgordo");
    expect(menu.getMenu).toHaveBeenCalledWith("store-id");
    expect(result).toEqual({
      props: {
        store: { slug: "xgordo", name: "X Gordo Express" },
        categories: [{ id: "c1", name: "Lanches", products: [] }],
        orderingEnabled: false,
      },
    });
  });

  test.each([
    ["true", true],
    ["false", false],
    [undefined, false],
  ])(
    "turns ordering on only when ORDERING_ENABLED is %p",
    async (value, expected) => {
      const original = process.env.ORDERING_ENABLED;
      if (value === undefined) delete process.env.ORDERING_ENABLED;
      else process.env.ORDERING_ENABLED = value;
      store.findOneBySlug.mockResolvedValue({
        id: "s",
        slug: "xgordo",
        name: "X",
      });
      menu.getMenu.mockResolvedValue([]);

      try {
        const { props } = await getServerSideProps(createContext());
        expect(props.orderingEnabled).toBe(expected);
      } finally {
        if (original === undefined) delete process.env.ORDERING_ENABLED;
        else process.env.ORDERING_ENABLED = original;
      }
    },
  );

  test("lets the CDN cache the page for a short time", async () => {
    store.findOneBySlug.mockResolvedValue({
      id: "s",
      slug: "xgordo",
      name: "X",
    });
    menu.getMenu.mockResolvedValue([]);
    const context = createContext();

    await getServerSideProps(context);

    expect(context.res.setHeader).toHaveBeenCalledWith(
      "Cache-Control",
      expect.stringMatching(/s-maxage=\d+, stale-while-revalidate=\d+/),
    );
  });

  test("returns 404 when the store does not exist", async () => {
    store.findOneBySlug.mockRejectedValue(
      new NotFoundError("Loja não encontrada."),
    );

    expect(await getServerSideProps(createContext())).toEqual({
      notFound: true,
    });
  });

  test("rethrows unexpected errors", async () => {
    store.findOneBySlug.mockRejectedValue(new Error("connection refused"));

    await expect(getServerSideProps(createContext())).rejects.toThrow(
      "connection refused",
    );
  });
});
