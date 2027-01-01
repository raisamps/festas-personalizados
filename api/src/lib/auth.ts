import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";

export interface AuthUser {
  id: number;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

const isHosted = process.env["NODE_ENV"] === "production" || Boolean(process.env["NETLIFY"] || process.env["AWS_LAMBDA_FUNCTION_NAME"]);
const SECRET = process.env["JWT_SECRET"] ?? (isHosted ? "" : "dev-only-secret-change-me");
if (!SECRET) throw new Error("JWT_SECRET deve ser definido em produção.");

const TTL_SECONDS = 60 * 60 * 24 * 30;
const b64 = (input: Buffer | string) => Buffer.from(input).toString("base64url");
const sign = (data: string) => crypto.createHmac("sha256", SECRET).update(data).digest("base64url");

export function signToken(user: AuthUser): string {
  const header = b64(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = b64(JSON.stringify({ ...user, exp: Math.floor(Date.now() / 1000) + TTL_SECONDS }));
  return `${header}.${payload}.${sign(`${header}.${payload}`)}`;
}

export function verifyToken(token: string): AuthUser | null {
  const [header, payload, signature] = token.split(".");
  if (!header || !payload || !signature) return null;
  const expected = Buffer.from(sign(`${header}.${payload}`));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (typeof data.exp !== "number" || data.exp < Date.now() / 1000) return null;
    return { id: data.id };
  } catch {
    return null;
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const user = header?.startsWith("Bearer ") ? verifyToken(header.slice(7)) : null;
  if (!user) {
    res.status(401).json({ error: "Não autenticado." });
    return;
  }
  req.user = user;
  next();
}
