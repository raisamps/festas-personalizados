// Ajuste pontual: o critério inicial marcou 18 fichas como incompletas; só estas 7 têm problema real.
import { createRequire } from "node:module";
const require = createRequire(new URL("../../api/package.json", import.meta.url));
const pg = require("pg");
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const reais = ["BOLSA DE NEOPRENE GRANDE", "CANECA 325 ML GLITTER", "JALECO POLIÉSTER", "MOUSE PAD EVA CORAÇÃO", "NECESSAIRE CETIM", "NECESSAIRE NEOPREME", "NECESSAIRE OXFORD"];
const r = await pool.query("update products set incomplete_recipe = false where incomplete_recipe and name <> all($1)", [reais]);
console.log("desmarcadas:", r.rowCount);
const q = await pool.query("select name from products where incomplete_recipe order by name");
console.log("incompletas agora:", q.rows.map((x) => x.name));
await pool.end();
