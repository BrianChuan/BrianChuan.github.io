/**
 * Shared Auth & Security Helpers for Cloudflare Pages Functions
 * - PBKDF2-SHA256 password hashing (100,000 iterations, random 16-byte salt)
 * - Transparent legacy SHA-256 verification + automatic D1 upgrade on login
 * - HMAC-SHA256 stateless JWT (never stores plaintext password in token)
 */

const PBKDF2_ITERATIONS = 100000;
const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...extraHeaders
    }
  });
}

function bytesToHex(bytes) {
  return Array.from(bytes)
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");
}

function hexToBytes(hex) {
  if (!hex || hex.length % 2 !== 0) return new Uint8Array(0);
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function base64UrlEncode(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlDecode(str) {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (str.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function timingSafeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const encoder = new TextEncoder();
  const aBytes = encoder.encode(a);
  const bBytes = encoder.encode(b);
  const maxLen = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (aBytes[i] || 0) ^ (bBytes[i] || 0);
  }
  return diff === 0;
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return bytesToHex(new Uint8Array(buf));
}

async function pbkdf2Hex(password, saltBytes, iterations) {
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    { name: "PBKDF2" },
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: saltBytes,
      iterations,
      hash: "SHA-256"
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(bits));
}

/**
 * Generates a salted PBKDF2-SHA256 hash string: pbkdf2$<iterations>$<saltHex>$<hashHex>
 */
export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const derivedHex = await pbkdf2Hex(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${bytesToHex(salt)}$${derivedHex}`;
}

/**
 * Verifies a password against either the new PBKDF2 format or a legacy unsalted SHA-256 hex digest.
 * Returns { valid: boolean, needsUpgrade: boolean }.
 */
export async function verifyPassword(password, storedHash) {
  if (!password || !storedHash) {
    return { valid: false, needsUpgrade: false };
  }

  if (storedHash.startsWith("pbkdf2$")) {
    const parts = storedHash.split("$");
    if (parts.length !== 4) return { valid: false, needsUpgrade: false };
    const iterations = parseInt(parts[1], 10);
    const saltBytes = hexToBytes(parts[2]);
    const expectedHex = parts[3];
    if (!iterations || saltBytes.length === 0 || !expectedHex) {
      return { valid: false, needsUpgrade: false };
    }
    const derivedHex = await pbkdf2Hex(password, saltBytes, iterations);
    return { valid: timingSafeEqual(derivedHex, expectedHex), needsUpgrade: false };
  }

  // Legacy unsalted SHA-256 hex fallback
  const legacyHex = await sha256Hex(password);
  const valid = timingSafeEqual(legacyHex, storedHash.toLowerCase());
  return { valid, needsUpgrade: valid };
}

async function getSigningKey(env) {
  const secret =
    env.JWT_SECRET ||
    env.APP_PASSWORD ||
    env.GEMINI_API_KEY ||
    "brianchuan-dev-fallback-secret-set-JWT_SECRET-in-cloudflare";

  if (!env.JWT_SECRET) {
    console.warn("[Auth] JWT_SECRET is not set in Cloudflare environment variables; using fallback secret.");
  }

  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

/**
 * Issues an HMAC-SHA256 JWT containing only username (sub) and expiration (exp).
 */
export async function signToken(username, env, extra = {}) {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "HS256", typ: "JWT" };
  const payload = {
    sub: username,
    iat: now,
    exp: now + TOKEN_TTL_SECONDS,
    ...extra
  };

  const encoder = new TextEncoder();
  const encodedHeader = base64UrlEncode(encoder.encode(JSON.stringify(header)));
  const encodedPayload = base64UrlEncode(encoder.encode(JSON.stringify(payload)));
  const signingInput = `${encodedHeader}.${encodedPayload}`;

  const key = await getSigningKey(env);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(signingInput));
  const encodedSig = base64UrlEncode(new Uint8Array(signature));

  return `${signingInput}.${encodedSig}`;
}

/**
 * Verifies an HMAC-SHA256 JWT and returns the decoded payload, or null if invalid/expired.
 */
export async function verifyToken(token, env) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const [encodedHeader, encodedPayload, encodedSig] = parts;
  const signingInput = `${encodedHeader}.${encodedPayload}`;

  try {
    const key = await getSigningKey(env);
    const sigBytes = base64UrlDecode(encodedSig);
    const validSig = await crypto.subtle.verify(
      "HMAC",
      key,
      sigBytes,
      new TextEncoder().encode(signingInput)
    );
    if (!validSig) return null;

    const payloadJson = new TextDecoder().decode(base64UrlDecode(encodedPayload));
    const payload = JSON.parse(payloadJson);

    const now = Math.floor(Date.now() / 1000);
    if (!payload.sub || (payload.exp && payload.exp < now)) {
      return null;
    }
    return payload;
  } catch (e) {
    return null;
  }
}

/**
 * Extracts JWT from Authorization: Bearer <token> (preferred) or legacy X-Sync-Token header.
 */
export function extractToken(request) {
  const authHeader = request.headers.get("Authorization");
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  const syncHeader = request.headers.get("X-Sync-Token");
  if (syncHeader) {
    return syncHeader.trim();
  }
  return null;
}

/**
 * Authenticates an incoming request using JWT and resolves the user record from D1 (or env fallback).
 */
export async function authenticateRequest(request, env) {
  const token = extractToken(request);
  if (!token) return null;

  const payload = await verifyToken(token, env);
  if (!payload || !payload.sub) return null;

  const username = payload.sub;
  let googleScriptUrl = env.GOOGLE_SCRIPT_URL || "";

  if (env.DB) {
    const { results } = await env.DB.prepare(
      "SELECT id, username, display_name, google_script_url, role FROM users WHERE username = ?"
    ).bind(username).all();

    if (results.length > 0) {
      const user = results[0];
      if (user.google_script_url) {
        googleScriptUrl = user.google_script_url;
      }
      return {
        id: user.id,
        username: user.username,
        displayName: user.display_name || user.username,
        role: user.role || "user",
        googleScriptUrl,
        hasGoogleSheets: Boolean(googleScriptUrl),
        storage: "d1"
      };
    }
  }

  // Env-var fallback compatibility
  if (env.APP_USERNAME && timingSafeEqual(username, env.APP_USERNAME)) {
    return {
      id: null,
      username,
      displayName: env.APP_DISPLAY_NAME || username,
      role: "admin",
      googleScriptUrl,
      hasGoogleSheets: Boolean(googleScriptUrl),
      storage: googleScriptUrl ? "sheets" : "local"
    };
  }

  return null;
}
