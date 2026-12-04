import menu from "models/menu.js";
import order from "models/order.js";
import payment from "models/payment.js";
import store from "models/store.js";
import orchestrator from "tests/orchestrator.js";

// Fala com o sandbox de verdade; só roda onde a chave existe (.env.development.local).
const describeSandbox = process.env.ASAAS_API_KEY ? describe : describe.skip;

describeSandbox("payment.createPix no sandbox do Asaas", () => {
  beforeAll(async () => {
    await orchestrator.waitForAllServices();
    await orchestrator.clearDatabase();
    await orchestrator.runPendingMigrations();
  });

  test("returns a PIX copy-and-paste code and a QR code image", async () => {
    const shop = await store.create({ slug: "loja-sandbox", name: "Loja" });
    const category = await menu.createCategory(shop.id, { name: "Batatas" });
    const batata = await menu.createProduct(shop.id, {
      categoryId: category.id,
      name: "Batata simples",
      priceCents: 1500,
    });
    const created = await order.create(shop.id, {
      customerName: "Cliente Sandbox",
      customerPhone: "62999998888",
      customerCpf: "529.982.247-25",
      fulfillment: "pickup",
      items: [{ productId: batata.id, selection: {}, quantity: 1 }],
    });

    const pix = await payment.createPix(shop.id, created.id);

    expect(pix.payload).toMatch(/^000201/);
    expect(pix.encoded_image.length).toBeGreaterThan(100);
    expect(pix.expires_at).toEqual(expect.any(String));
  });
});
