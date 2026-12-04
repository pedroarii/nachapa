import { betterAuth } from "better-auth";
import { admin } from "better-auth/plugins";
import { Pool } from "pg";

// Login da equipe das lojas (Painel da Chapa). Ninguém se cadastra sozinho:
// as contas são criadas pelo script `npm run users:create`.
export const auth = betterAuth({
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: {
    // Previews da Vercel têm um endereço por deploy.
    allowedHosts: ["localhost:3000", "*.vercel.app", "*.xgordo.com.br"],
    // Usado fora de uma requisição, como no script que cria contas.
    fallback: process.env.BETTER_AUTH_URL || "http://localhost:3000",
  },
  database: new Pool({
    connectionString: process.env.DATABASE_URL,
    // Poucas conexões e liberadas logo: cada função da Vercel tem o seu pool.
    max: 3,
    idleTimeoutMillis: 10_000,
  }),
  telemetry: { enabled: false },
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: 10,
  },
  rateLimit: {
    enabled: true,
    // Em memória não serve na Vercel: cada função teria o seu contador.
    storage: "database",
    modelName: "rate_limits",
    fields: { lastRequest: "last_request" },
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
    },
  },
  advanced: {
    database: { generateId: "uuid" },
    ipAddress: {
      // A Vercel preenche esse cabeçalho; o x-forwarded-for vem do cliente.
      ipAddressHeaders: ["x-vercel-forwarded-for", "x-real-ip"],
    },
  },
  user: {
    modelName: "users",
    fields: {
      emailVerified: "email_verified",
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
    additionalFields: {
      storeId: {
        type: "string",
        fieldName: "store_id",
        required: false,
        input: false,
      },
    },
  },
  session: {
    modelName: "sessions",
    fields: {
      expiresAt: "expires_at",
      ipAddress: "ip_address",
      userAgent: "user_agent",
      userId: "user_id",
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
  },
  account: {
    modelName: "accounts",
    fields: {
      accountId: "account_id",
      providerId: "provider_id",
      userId: "user_id",
      accessToken: "access_token",
      refreshToken: "refresh_token",
      idToken: "id_token",
      accessTokenExpiresAt: "access_token_expires_at",
      refreshTokenExpiresAt: "refresh_token_expires_at",
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
  },
  verification: {
    modelName: "verifications",
    fields: {
      expiresAt: "expires_at",
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
  },
  plugins: [
    admin({
      schema: {
        user: {
          fields: { banReason: "ban_reason", banExpires: "ban_expires" },
        },
        session: { fields: { impersonatedBy: "impersonated_by" } },
      },
    }),
  ],
});
