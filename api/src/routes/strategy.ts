import { eq } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import { db, strategySections } from "../db/index.js";

export const strategyRouter = Router();

/** Seções editáveis da estratégia. Só traz de partida o que já está no brandbook; missão e visão ficam para você escrever. */
export const STRATEGY_SECTIONS = [
  {
    key: "essencia",
    title: "Essência da marca",
    hint: "História, nome e proposta de valor.",
    seed: `O nome MS Bespoke nasce da união entre o conceito internacional Bespoke, vindo da tradicional alfaiataria inglesa, onde cada peça é desenhada e executada exclusivamente sob encomenda, e as iniciais MS, que carregam os sobrenomes Martinez Spadacini e o nome da Maitê.

Proposta única de valor:
"Materializamos a identidade do seu evento em peças únicas, onde cada costura, bordado, encadernação e estampa transforma momentos em memórias tangíveis."

Slogan: Autenticidade, personalização e significado.`,
  },
  { key: "missao", title: "Missão", hint: "Por que o ateliê existe e o que entrega a quem o contrata.", seed: "" },
  { key: "visao", title: "Visão", hint: "Onde o ateliê quer chegar nos próximos anos.", seed: "" },
  {
    key: "valores",
    title: "Valores",
    hint: "Princípios que guiam as decisões.",
    seed: `Pilares da marca (do brandbook):

1. Autenticidade: projetos autorais, desenvolvidos do zero para refletir o DNA de cada empresa ou anfitrião, fugindo de soluções genéricas.
2. Personalização: curadoria de tecidos, papéis especiais, cores e acabamentos técnicos adequados ao porte e ao estilo de cada ocasião.
3. Significado: objetos pensados para permanecer na rotina e na memória afetiva de convidados, clientes e colaboradores.`,
  },
  {
    key: "marketing",
    title: "Estratégia de marketing",
    hint: "Público, posicionamento, canais, ofertas e metas.",
    seed: `Linhas de atendimento:
- Corporativo e agências
- Casamentos e celebrações
- Maternidade e momentos intimistas

Canais: Instagram @msbespoke, WhatsApp e vitrine em msbespoke.com.br.`,
  },
  { key: "planejamento", title: "Planejamento", hint: "Metas do ano, campanhas e datas importantes. As tarefas ficam no Calendário.", seed: "" },
] as const;

strategyRouter.get("/strategy", async (_req, res) => {
  const rows = await db.select().from(strategySections);
  const saved = new Map(rows.map((r) => [r.key, r]));
  res.json(
    STRATEGY_SECTIONS.map((s) => ({
      key: s.key,
      title: s.title,
      hint: s.hint,
      content: saved.get(s.key)?.content ?? s.seed,
      updatedAt: saved.get(s.key)?.updatedAt ?? null,
    })),
  );
});

strategyRouter.put("/strategy/:key", async (req, res) => {
  const key = z.enum(STRATEGY_SECTIONS.map((s) => s.key) as [string, ...string[]]).parse(req.params["key"]);
  const { content } = z.object({ content: z.string().max(20_000, "Texto longo demais.") }).parse(req.body);
  const [row] = await db
    .insert(strategySections)
    .values({ key, content })
    .onConflictDoUpdate({ target: strategySections.key, set: { content, updatedAt: new Date() } })
    .returning();
  res.json({ key: row.key, content: row.content, updatedAt: row.updatedAt });
});

strategyRouter.delete("/strategy/:key", async (req, res) => {
  await db.delete(strategySections).where(eq(strategySections.key, String(req.params["key"])));
  res.status(204).end();
});
