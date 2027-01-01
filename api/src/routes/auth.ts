import bcrypt from "bcryptjs";
import { Router } from "express";
import { count, eq } from "drizzle-orm";
import { z } from "zod";
import { db, users } from "../db/index.js";
import { requireAuth, signToken } from "../lib/auth.js";

export const authRouter = Router();

const credentials = z.object({
  email: z.string().email().transform((v) => v.toLowerCase()),
  password: z.string().min(6, "A senha precisa ter ao menos 6 caracteres."),
});

authRouter.get("/auth/status", async (_req, res) => {
  const [{ total }] = await db.select({ total: count() }).from(users);
  res.json({ needsSetup: total === 0, businessName: process.env["BUSINESS_NAME"] ?? "Festas Personalizadas" });
});

/** Só o primeiro cadastro é livre; depois, apenas usuários logados criam novos acessos. */
authRouter.post("/auth/register", async (req, res, next) => {
  const [{ total }] = await db.select({ total: count() }).from(users);
  if (total > 0) return requireAuth(req, res, next);
  next();
}, async (req, res) => {
  const body = credentials.extend({ name: z.string().min(1) }).parse(req.body);
  const [exists] = await db.select().from(users).where(eq(users.email, body.email));
  if (exists) {
    res.status(409).json({ error: "E-mail já cadastrado." });
    return;
  }
  const [user] = await db
    .insert(users)
    .values({ name: body.name, email: body.email, passwordHash: await bcrypt.hash(body.password, 10) })
    .returning();
  res.status(201).json({ token: signToken({ id: user.id }), user: { id: user.id, name: user.name, email: user.email } });
});

authRouter.post("/auth/login", async (req, res) => {
  const body = credentials.parse(req.body);
  const [user] = await db.select().from(users).where(eq(users.email, body.email));
  if (!user || !(await bcrypt.compare(body.password, user.passwordHash))) {
    res.status(401).json({ error: "E-mail ou senha incorretos." });
    return;
  }
  res.json({ token: signToken({ id: user.id }), user: { id: user.id, name: user.name, email: user.email } });
});

authRouter.get("/auth/me", requireAuth, async (req, res) => {
  const [user] = await db.select().from(users).where(eq(users.id, req.user!.id));
  if (!user) {
    res.status(401).json({ error: "Usuário não encontrado." });
    return;
  }
  res.json({ id: user.id, name: user.name, email: user.email });
});
