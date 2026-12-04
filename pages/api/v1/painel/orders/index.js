import { staffRoute } from "lib/staff-api.js";
import kitchen from "models/kitchen.js";

export default staffRoute("GET", async (request, response, staff) => {
  const orders = await kitchen.listBoard(staff.store.id);
  return response.status(200).json({ orders });
});
