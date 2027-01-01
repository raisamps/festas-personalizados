import serverless from "serverless-http";
import { app } from "../src/app.js";

// A regra de redirect do netlify.toml envia /api/* para /.netlify/functions/api/api/*;
// o basePath tira o prefixo da função e o Express enxerga /api/... como no servidor local.
export const handler = serverless(app, { basePath: "/.netlify/functions/api" });
