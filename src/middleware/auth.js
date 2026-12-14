import jwt from "jsonwebtoken";
import { env, normalizeCompanyKey } from "../config/env.js";
import { getCompanyModels } from "../models/index.js";

export function signToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      company_code: user.company_code,
      full_name: user.full_name || "",
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn },
  );
}

export async function authenticate(req, _res, next) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) {
    req.user = null;
    return next();
  }

  const token = header.slice(7).trim();
  try {
    const decoded = jwt.verify(token, env.jwtSecret);
    const companyKey = normalizeCompanyKey(decoded.company_code) || "siona";
    const { User } = getCompanyModels(companyKey);
    const user = await User.findById(decoded.sub);
    req.user = user ? user.toJSON() : null;
  } catch {
    req.user = null;
  }
  return next();
}

export function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: "Authentication required" });
  }
  return next();
}

export function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: "Authentication required" });
  }
  if (req.user.role !== "admin") {
    return res.status(403).json({ error: "Admin role required" });
  }
  return next();
}

export function verifySyncSecret(req, res, next) {
  const secret = req.headers["x-sync-secret"];
  if (!secret || secret !== env.interErpSecret) {
    return res.status(401).json({ error: "Invalid or missing x-sync-secret" });
  }
  return next();
}
