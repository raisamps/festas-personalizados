import serverless from "serverless-http";
import { app } from "../src/app.js";

// O nome "server" (e não "api") evita conflito com a pasta api/ dentro do pacote da function.
// A regra de redirect do netlify.toml envia /api/* para /.netlify/functions/server/api/*;
// o basePath tira o prefixo da function e o Express enxerga /api/... como no servidor local.
export const handler = serverless(app, { basePath: "/.netlify/functions/server" });
