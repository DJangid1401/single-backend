import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { env, normalizeCompanyKey } from "../config/env.js";
import { signToken } from "../middleware/auth.js";
import { getCompanyModels } from "../models/index.js";
import { renderCreated, renderError, renderJson } from "../views/apiResponse.js";

const DEFAULT_FRONTEND_BY_COMPANY = {
  siona: "http://localhost:3001",
  swati: "http://localhost:3002",
  sudhi: "http://localhost:3003",
  vilaano: "http://localhost:3004",
  dashboard: "http://localhost:3000",
};

const ALLOWED_LOCAL_ORIGINS = new Set([
  "http://localhost:3000",
  "http://localhost:3001",
  "http://localhost:3002",
  "http://localhost:3003",
  "http://localhost:3004",
  "http://127.0.0.1:3000",
  "http://127.0.0.1:3001",
  "http://127.0.0.1:3002",
  "http://127.0.0.1:3003",
  "http://127.0.0.1:3004",
]);

function validationError(message) {
  return Object.assign(new Error(message), { statusCode: 400 });
}

function isValidEmail(email) {
  return typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function parseRegisterBody(body = {}) {
  if (!isValidEmail(body.email)) throw validationError("Valid email is required");
  if (typeof body.password !== "string" || body.password.length < 6 || body.password.length > 128) {
    throw validationError("Password must be between 6 and 128 characters");
  }
  const role = body.role === undefined ? "user" : body.role;
  if (!["admin", "user"].includes(role)) throw validationError("role must be admin or user");
  const full_name = body.full_name === undefined ? "" : String(body.full_name);
  if (full_name.length > 120) throw validationError("full_name must be at most 120 characters");
  return {
    full_name,
    email: body.email.trim().toLowerCase(),
    password: body.password,
    role,
    company_code: body.company_code,
  };
}

function parseLoginBody(body = {}) {
  if (!isValidEmail(body.email)) throw validationError("Valid email is required");
  if (typeof body.password !== "string" || body.password.length < 1) {
    throw validationError("Password is required");
  }
  return {
    email: body.email.trim().toLowerCase(),
    password: body.password,
    company_code: body.company_code,
  };
}

function resolveTargetCompany(req, bodyCompanyCode) {
  return (
    normalizeCompanyKey(req.params.company) ||
    normalizeCompanyKey(bodyCompanyCode) ||
    normalizeCompanyKey(req.headers["x-company-code"]) ||
    "siona"
  );
}

function safeFrontendReturnTo(rawReturnTo, companyKey) {
  const fallbackOrigin = DEFAULT_FRONTEND_BY_COMPANY[companyKey] || "http://localhost:3001";
  if (!rawReturnTo) return `${fallbackOrigin}/`;
  try {
    const parsed = new URL(rawReturnTo);
    if (ALLOWED_LOCAL_ORIGINS.has(parsed.origin)) {
      return parsed.toString();
    }
  } catch {
    // ignore invalid URL
  }
  return `${fallbackOrigin}/`;
}

function redirectWithOAuthError(res, returnToUrl, message) {
  const parsed = new URL(returnToUrl);
  const loginUrl = new URL("/login", parsed.origin);
  loginUrl.searchParams.set("oauth_error", message);
  return res.redirect(loginUrl.toString());
}

export async function register(req, res) {
  const parsed = parseRegisterBody(req.body);
  const companyKey = resolveTargetCompany(req, parsed.company_code);
  const { User } = getCompanyModels(companyKey);

  const existing = await User.findOne({ email: parsed.email });
  if (existing) {
    return renderError(res, 409, "User already exists with this email");
  }

  const passwordHash = await bcrypt.hash(parsed.password, 10);
  const created = await User.create({
    full_name: parsed.full_name,
    email: parsed.email,
    passwordHash,
    role: parsed.role,
    company_code: companyKey.toUpperCase(),
    active: true,
  });

  const user = created.toJSON();
  delete user.passwordHash;
  const access_token = signToken(user);

  return renderCreated(res, { access_token, token_type: "Bearer", user, db: companyKey });
}

export async function login(req, res) {
  const parsed = parseLoginBody(req.body);
  const companyKey = resolveTargetCompany(req, parsed.company_code);
  const { User } = getCompanyModels(companyKey);

  const doc = await User.findOne({ email: parsed.email }).select("+passwordHash");
  if (!doc || !doc.active) {
    return renderError(res, 401, "Invalid email or password");
  }

  const valid = await bcrypt.compare(parsed.password, doc.passwordHash);
  if (!valid) {
    return renderError(res, 401, "Invalid email or password");
  }

  const user = doc.toJSON();
  delete user.passwordHash;
  const access_token = signToken(user);

  return renderJson(res, { access_token, token_type: "Bearer", user, db: companyKey });
}

export async function me(req, res) {
  return renderJson(res, req.user);
}

export function googleOAuthStatus(_req, res) {
  return renderJson(res, {
    configured: Boolean(env.googleClientId && env.googleClientSecret),
    callbackUrl: env.googleCallbackUrl,
  });
}

export function googleOAuthStart(req, res) {
  const companyKey = resolveTargetCompany(req, req.query.company);
  const returnTo = safeFrontendReturnTo(req.query.returnTo, companyKey);

  if (!env.googleClientId || !env.googleClientSecret) {
    return redirectWithOAuthError(
      res,
      returnTo,
      "Google OAuth is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in erp-backend/.env and restart.",
    );
  }

  const state = jwt.sign(
    { companyKey, returnTo, nonce: crypto.randomBytes(12).toString("hex") },
    env.jwtSecret,
    { expiresIn: "10m" },
  );

  const googleAuthUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  googleAuthUrl.searchParams.set("client_id", env.googleClientId);
  googleAuthUrl.searchParams.set("redirect_uri", env.googleCallbackUrl);
  googleAuthUrl.searchParams.set("response_type", "code");
  googleAuthUrl.searchParams.set("scope", "openid email profile");
  googleAuthUrl.searchParams.set("access_type", "offline");
  googleAuthUrl.searchParams.set("prompt", "select_account");
  googleAuthUrl.searchParams.set("state", state);

  return res.redirect(googleAuthUrl.toString());
}

export async function googleOAuthCallback(req, res) {
  const { code, state, error: oauthError } = req.query;
  let companyKey = "siona";
  let returnTo = "http://localhost:3001/";

  try {
    if (!state) throw new Error("Missing OAuth state");
    const decoded = jwt.verify(String(state), env.jwtSecret);
    companyKey = normalizeCompanyKey(decoded.companyKey) || "siona";
    returnTo = safeFrontendReturnTo(decoded.returnTo, companyKey);
  } catch {
    return redirectWithOAuthError(res, returnTo, "Invalid or expired Google OAuth state.");
  }

  if (oauthError) {
    return redirectWithOAuthError(res, returnTo, `Google sign-in cancelled (${oauthError}).`);
  }

  if (!code || !env.googleClientId || !env.googleClientSecret) {
    return redirectWithOAuthError(res, returnTo, "Google OAuth callback missing authorization code or server credentials.");
  }

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: String(code),
      client_id: env.googleClientId,
      client_secret: env.googleClientSecret,
      redirect_uri: env.googleCallbackUrl,
      grant_type: "authorization_code",
    }),
  });

  const tokenData = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokenData.access_token) {
    return redirectWithOAuthError(
      res,
      returnTo,
      tokenData.error_description || tokenData.error || "Failed to exchange Google OAuth code.",
    );
  }

  const userInfoRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });
  const profile = await userInfoRes.json().catch(() => ({}));
  if (!userInfoRes.ok || !profile.email || profile.email_verified === false) {
    return redirectWithOAuthError(res, returnTo, "Could not verify Google account email.");
  }

  const email = String(profile.email).trim().toLowerCase();
  const { User } = getCompanyModels(companyKey);
  let doc = await User.findOne({ email });

  if (!doc) {
    const randomHash = await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 10);
    doc = await User.create({
      full_name: profile.name || email.split("@")[0],
      email,
      passwordHash: randomHash,
      role: env.googleDefaultRole,
      company_code: companyKey.toUpperCase(),
      active: true,
    });
  } else if (!doc.active) {
    return redirectWithOAuthError(res, returnTo, "This user account is inactive.");
  }

  const user = doc.toJSON();
  delete user.passwordHash;
  const appJwt = signToken(user);

  const parsedReturn = new URL(returnTo);
  const loginRedirect = new URL("/login", parsedReturn.origin);
  loginRedirect.searchParams.set("returnTo", parsedReturn.pathname + parsedReturn.search);
  loginRedirect.hash = `oauth_token=${encodeURIComponent(appJwt)}`;
  return res.redirect(loginRedirect.toString());
}
