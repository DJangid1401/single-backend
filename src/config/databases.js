import dns from "node:dns";
import mongoose from "mongoose";
import { store } from "../store/index.js";
import { COMPANY_KEYS, env } from "./env.js";

// On Windows where Node c-ares sees only loopback DNS, fallback to public resolvers for mongodb+srv SRV records.
const currentDnsServers = dns.getServers();
if (
  currentDnsServers.length === 0 ||
  currentDnsServers.every((s) => s === "127.0.0.1" || s === "::1")
) {
  dns.setServers(["8.8.8.8", "1.1.1.1"]);
}

const connections = {};

export async function connectAllDatabases() {
  const entries = await Promise.all(
    COMPANY_KEYS.map(async (key) => {
      if (connections[key] && connections[key].readyState === 1) {
        return [key, connections[key]];
      }
      const conn = mongoose.createConnection(env.dbUris[key], {
        serverSelectionTimeoutMS: 15000,
        maxPoolSize: 10,
      });
      await conn.asPromise();
      connections[key] = conn;
      store.dispatch({
        type: "db/setStatus",
        payload: { key, status: "connected", dbName: conn.name },
      });
      return [key, conn];
    }),
  );

  return Object.fromEntries(entries);
}

export function getConnection(companyKey) {
  const conn = connections[companyKey];
  if (!conn) {
    throw new Error(`Database connection for "${companyKey}" is not initialized`);
  }
  return conn;
}

export function getDatabaseHealth() {
  const states = {
    0: "disconnected",
    1: "connected",
    2: "connecting",
    3: "disconnecting",
  };
  return Object.fromEntries(
    COMPANY_KEYS.map((key) => {
      const conn = connections[key];
      return [
        key,
        {
          status: conn ? states[conn.readyState] || "unknown" : "uninitialized",
          dbName: conn?.name || null,
          host: conn?.host || null,
        },
      ];
    }),
  );
}

export async function closeAllDatabases() {
  await Promise.all(
    Object.values(connections).map((conn) => (conn ? conn.close() : Promise.resolve())),
  );
}
