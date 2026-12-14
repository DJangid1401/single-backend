import dotenv from "dotenv";

dotenv.config();

const primaryUri = process.env.MONGODB_URI_SIONA;
if (!primaryUri) {
  throw new Error("MONGODB_URI_SIONA is required in .env");
}

function buildFallbackUri(baseUri, dbName) {
  const url = new URL(baseUri);
  url.pathname = `/${dbName}`;
  return url.toString();
}

export const env = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || "development",
  clusterEnabled: process.env.CLUSTER_ENABLED !== "false",
  clusterWorkers: Number(process.env.CLUSTER_WORKERS || 0),
  jwtSecret: process.env.JWT_SECRET || "siona_erp_unified_jwt_secret_2026",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
  interErpSecret: process.env.INTER_ERP_SECRET || "siona_plasto_1918121426",
  corsOrigin: process.env.CORS_ORIGIN || "*",
  googleClientId: process.env.GOOGLE_CLIENT_ID || "",
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
  googleCallbackUrl: process.env.GOOGLE_CALLBACK_URL || "http://localhost:5000/api/v1/auth/google/callback",
  googleDefaultRole: process.env.GOOGLE_DEFAULT_ROLE === "user" ? "user" : "admin",
  dbUris: {
    siona: primaryUri,
    swati: process.env.MONGODB_URI_SWATI || buildFallbackUri(primaryUri, "swati_erp"),
    sudhi: process.env.MONGODB_URI_SUDHI || buildFallbackUri(primaryUri, "sudhi_erp"),
    vilaano: process.env.MONGODB_URI_VILAANO || buildFallbackUri(primaryUri, "vilaano_erp"),
  },
};

export const COMPANY_KEYS = ["siona", "swati", "sudhi", "vilaano"];

export function normalizeCompanyKey(value) {
  const key = String(value || "").trim().toLowerCase();
  if (COMPANY_KEYS.includes(key)) return key;
  return null;
}
