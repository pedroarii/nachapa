import { toNodeHandler } from "better-auth/node";
import { auth } from "lib/auth.js";

// O Better Auth lê o corpo da requisição por conta própria.
export const config = { api: { bodyParser: false } };

export default toNodeHandler(auth.handler);
