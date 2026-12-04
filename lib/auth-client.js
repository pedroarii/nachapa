import { createAuthClient } from "better-auth/react";

// Cliente do login no navegador; fala com /api/auth do próprio site.
export const authClient = createAuthClient();
