import express from "express";
import path from "node:path";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { app } from "./app.js";
import { UPLOAD_DIR } from "./routes/uploads.js";

// Fotos dos produtos são públicas para a futura vitrine; os nomes de arquivo são aleatórios.
// (Quando o Supabase Storage está configurado, as URLs já apontam direto para ele.)
app.use("/uploads", express.static(UPLOAD_DIR, { maxAge: "7d" }));

// Serve o site compilado (web/dist) quando existir.
const webDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../web/dist");
if (existsSync(webDist)) {
  app.use(express.static(webDist));
  app.get(/^\/(?!api\/).*/, (_req, res) => {
    res.sendFile(path.join(webDist, "index.html"));
  });
}

const port = Number(process.env["PORT"] ?? 3100);
app.listen(port, () => {
  console.log(`API em http://localhost:${port}/api`);
});
