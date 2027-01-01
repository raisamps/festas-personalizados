import { Router } from "express";
import express from "express";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** Pasta local (modo desenvolvimento / servidor próprio). */
// (No bundle CJS da Netlify Function import.meta.url não existe; lá o disco não é usado, pois as fotos vão ao Storage.)
const here = import.meta.url ? path.dirname(fileURLToPath(import.meta.url)) : process.cwd();
export const UPLOAD_DIR = path.resolve(here, "../../../dados/uploads");

const EXT: Record<string, string> = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp" };

// Com SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY as fotos vão para o Supabase Storage (necessário na Netlify,
// onde o disco é efêmero). Sem elas, grava em dados/uploads.
const SUPABASE_URL = (process.env["SUPABASE_URL"] ?? "").replace(/\/+$/, "");
const SERVICE_KEY = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
const BUCKET = process.env["SUPABASE_BUCKET"] ?? "produtos";
const useStorage = Boolean(SUPABASE_URL && SERVICE_KEY);

const authHeaders = { Authorization: `Bearer ${SERVICE_KEY}`, apikey: SERVICE_KEY };

let bucketReady: Promise<void> | null = null;
/** Cria o bucket público na primeira gravação (se já existir, o Supabase responde erro e seguimos). */
function ensureBucket() {
  bucketReady ??= fetch(`${SUPABASE_URL}/storage/v1/bucket`, {
    method: "POST",
    headers: { ...authHeaders, "Content-Type": "application/json" },
    body: JSON.stringify({ id: BUCKET, name: BUCKET, public: true }),
  }).then(() => undefined, () => { bucketReady = null; });
  return bucketReady;
}

async function saveToStorage(name: string, body: Buffer, contentType: string): Promise<string> {
  await ensureBucket();
  const r = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${name}`, {
    method: "POST",
    headers: { ...authHeaders, "Content-Type": contentType },
    body: new Uint8Array(body),
  });
  if (!r.ok) throw new Error(`Supabase Storage ${r.status}: ${await r.text()}`);
  return `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${name}`;
}

export const uploadsRouter = Router();

/** Recebe a imagem como corpo bruto (Content-Type da imagem) e devolve a URL pública. */
uploadsRouter.post("/uploads", express.raw({ type: Object.keys(EXT), limit: "10mb" }), async (req, res) => {
  const contentType = req.headers["content-type"]?.split(";")[0] ?? "";
  const ext = EXT[contentType];
  if (!ext || !Buffer.isBuffer(req.body) || req.body.length === 0) {
    res.status(400).json({ error: "Envie uma imagem JPG, PNG ou WEBP." });
    return;
  }
  const name = `${crypto.randomBytes(12).toString("hex")}${ext}`;
  if (useStorage) {
    res.status(201).json({ url: await saveToStorage(name, req.body, contentType) });
    return;
  }
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  fs.writeFileSync(path.join(UPLOAD_DIR, name), req.body);
  res.status(201).json({ url: `/uploads/${name}` });
});
