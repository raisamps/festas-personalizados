import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import { ZodError } from "zod";
import { requireAuth } from "./lib/auth.js";
import { authRouter } from "./routes/auth.js";
import { basicsRouter } from "./routes/basics.js";
import { costConfigRouter } from "./routes/costConfig.js";
import { financeRouter } from "./routes/finance.js";
import { lojaRouter } from "./routes/loja.js";
import { ordersRouter } from "./routes/orders.js";
import { productsRouter } from "./routes/products.js";
import { strategyRouter } from "./routes/strategy.js";
import { suppliesRouter } from "./routes/supplies.js";
import { uploadsRouter } from "./routes/uploads.js";

/** App Express sem listen/estáticos: usado pelo servidor local (index.ts) e pela Netlify Function. */
export const app = express();
app.use(cors());
app.use(express.json({ limit: "1mb" }));

app.get("/api/healthz", (_req, res) => {
  res.json({ ok: true });
});

app.use("/api", authRouter);
app.use("/api", lojaRouter);
app.use("/api", requireAuth, suppliesRouter, basicsRouter, costConfigRouter, strategyRouter, productsRouter, ordersRouter, financeRouter, uploadsRouter);

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof ZodError) {
    res.status(400).json({ error: err.issues.map((i) => i.message).join("; ") });
    return;
  }
  if ((err as { type?: string })?.type === "entity.parse.failed") {
    res.status(400).json({ error: "JSON inválido." });
    return;
  }
  if ((err as { type?: string })?.type === "entity.too.large") {
    res.status(413).json({ error: "Arquivo grande demais (máximo 10 MB)." });
    return;
  }
  console.error(err);
  res.status(500).json({ error: "Erro interno do servidor." });
});
