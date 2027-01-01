import {
  boolean,
  date,
  integer,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const money = (name: string) => numeric(name, { precision: 12, scale: 2, mode: "number" });
const qty = (name: string) => numeric(name, { precision: 12, scale: 3, mode: "number" });
/** Custo unitário com 4 casas: insumos vendidos por cm ou folha custam frações de centavo. */
const unitMoney = (name: string) => numeric(name, { precision: 12, scale: 4, mode: "number" });

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/** Insumos: papel, tinta, fita, cola, embalagem... */
export const supplies = pgTable("supplies", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  category: text("category").notNull().default("Geral"),
  unit: text("unit").notNull().default("un"),
  stockQty: qty("stock_qty").notNull().default(0),
  minQty: qty("min_qty").notNull().default(0),
  /** Custo por unidade de medida. */
  unitCost: unitMoney("unit_cost").notNull().default(0),
  supplier: text("supplier"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const stockMovements = pgTable("stock_movements", {
  id: serial("id").primaryKey(),
  supplyId: integer("supply_id")
    .notNull()
    .references(() => supplies.id, { onDelete: "cascade" }),
  /** Positivo = entrada, negativo = saída. */
  quantity: qty("quantity").notNull(),
  reason: text("reason").notNull(),
  orderId: integer("order_id"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const machines = pgTable("machines", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  type: text("type").notNull().default("Outra"),
  notes: text("notes"),
  /** Custo por hora de uso (energia, desgaste). Entra no custo da ficha técnica. */
  hourlyCost: money("hourly_cost").notNull().default(0),
  // Dados da calculadora de custo por hora (opcionais).
  purchasePrice: money("purchase_price"),
  lifeYears: numeric("life_years", { precision: 5, scale: 1, mode: "number" }),
  hoursPerMonth: numeric("hours_per_month", { precision: 6, scale: 1, mode: "number" }),
  powerWatts: integer("power_watts"),
  maintenancePct: numeric("maintenance_pct", { precision: 5, scale: 1, mode: "number" }),
  energyTariff: numeric("energy_tariff", { precision: 6, scale: 3, mode: "number" }),
});

/** Linhas da vitrine; cada ocasião pertence a uma delas. */
export const LINES = ["casamentos", "corporativo", "festas"] as const;
export type Line = (typeof LINES)[number];

export const occasions = pgTable(
  "occasions",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    line: text("line").$type<Line>().notNull().default("festas"),
  },
  (t) => [uniqueIndex("occasions_name_uq").on(t.name)],
);

export const products = pgTable("products", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  occasionId: integer("occasion_id").references(() => occasions.id, { onDelete: "set null" }),
  machineId: integer("machine_id").references(() => machines.id, { onDelete: "set null" }),
  /** Preço de venda por unidade. */
  price: money("price").notNull().default(0),
  /** Tempo de produção por unidade, em minutos. */
  laborMinutes: integer("labor_minutes").notNull().default(0),
  /** Valor da hora de trabalho usado no custo. */
  laborHourlyRate: money("labor_hourly_rate").notNull().default(0),
  /** Margem sobre o custo para o preço sugerido (%). Vazio = usa a margem padrão das configurações. */
  marginPct: numeric("margin_pct", { precision: 7, scale: 2, mode: "number" }),
  /** Ficha importada com custo que parece incompleto; precisa de revisão. */
  incompleteRecipe: boolean("incomplete_recipe").notNull().default(false),
  photoUrl: text("photo_url"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/** Despesas fixas mensais (aluguel, luz, internet...). Rateadas por hora produtiva no custo dos produtos. */
export const fixedExpenses = pgTable("fixed_expenses", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  amount: money("amount").notNull().default(0),
});

/** Configuração única (uma linha, id = 1). */
export const settings = pgTable("settings", {
  id: integer("id").primaryKey().default(1),
  /** Horas por mês em que o ateliê produz; divide as despesas fixas. */
  productiveHoursPerMonth: numeric("productive_hours_per_month", { precision: 6, scale: 1, mode: "number" })
    .notNull()
    .default(120),
  /** Margem padrão sobre o custo (%). 100 = preço sugerido é o dobro do custo. */
  defaultMarginPct: numeric("default_margin_pct", { precision: 7, scale: 2, mode: "number" }).notNull().default(100),
});

/** Ficha técnica: insumos consumidos por unidade de produto. */
export const productSupplies = pgTable("product_supplies", {
  id: serial("id").primaryKey(),
  productId: integer("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  supplyId: integer("supply_id")
    .notNull()
    .references(() => supplies.id, { onDelete: "restrict" }),
  quantity: qty("quantity").notNull(),
});

export const customers = pgTable("customers", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  phone: text("phone"),
  email: text("email"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const ORDER_STATUSES = [
  "orcamento",
  "aprovado",
  "producao",
  "pronto",
  "entregue",
  "cancelado",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const orders = pgTable("orders", {
  id: serial("id").primaryKey(),
  customerId: integer("customer_id")
    .notNull()
    .references(() => customers.id, { onDelete: "restrict" }),
  occasionId: integer("occasion_id").references(() => occasions.id, { onDelete: "set null" }),
  status: text("status").$type<OrderStatus>().notNull().default("orcamento"),
  /** Data da festa/evento. */
  eventDate: date("event_date"),
  /** Data prometida de entrega. */
  dueDate: date("due_date"),
  discount: money("discount").notNull().default(0),
  notes: text("notes"),
  /** Evita baixar o estoque duas vezes. */
  stockDeducted: boolean("stock_deducted").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const orderItems = pgTable("order_items", {
  id: serial("id").primaryKey(),
  orderId: integer("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  productId: integer("product_id").references(() => products.id, { onDelete: "set null" }),
  description: text("description").notNull(),
  quantity: integer("quantity").notNull().default(1),
  unitPrice: money("unit_price").notNull().default(0),
  /** Custo unitário no momento do pedido (para margem histórica). */
  unitCost: money("unit_cost").notNull().default(0),
});

/** Lançamentos financeiros: receitas (sinal, saldo) e despesas. */
export const transactions = pgTable("transactions", {
  id: serial("id").primaryKey(),
  type: text("type").$type<"receita" | "despesa">().notNull(),
  amount: money("amount").notNull(),
  category: text("category").notNull().default("Geral"),
  description: text("description").notNull(),
  date: date("date").notNull(),
  orderId: integer("order_id").references(() => orders.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const EVENT_CATEGORIES = ["tarefa", "fixo", "producao", "divulgacao", "atendimento", "compras", "entrega", "pessoal"] as const;
export const RECURRENCES = ["none", "daily", "weekly", "monthly", "yearly"] as const;

/** Tarefas e compromissos do calendário (além das datas dos pedidos). Com recorrência, `date` é a primeira ocorrência. */
export const calendarEvents = pgTable("calendar_events", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  date: date("date").notNull(),
  notes: text("notes"),
  /** "HH:MM". Vazio = o dia todo. */
  startTime: text("start_time"),
  endTime: text("end_time"),
  category: text("category").notNull().default("tarefa"),
  freq: text("freq").$type<(typeof RECURRENCES)[number]>().notNull().default("none"),
  /** Repete a cada N dias, semanas, meses ou anos. */
  interval: integer("interval").notNull().default(1),
  /** Dias da semana (0 = domingo) separados por vírgula; só para freq = weekly. */
  weekdays: text("weekdays"),
  /** Última data da série; vazio = sem fim. */
  until: date("until"),
});

/** Ocorrências de uma série que foram puladas (excluídas só naquele dia) ou concluídas. */
export const calendarExceptions = pgTable(
  "calendar_exceptions",
  {
    id: serial("id").primaryKey(),
    eventId: integer("event_id")
      .notNull()
      .references(() => calendarEvents.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    kind: text("kind").$type<"skip" | "done">().notNull(),
  },
  (t) => [uniqueIndex("calendar_exceptions_uq").on(t.eventId, t.date, t.kind)],
);

/** Textos da estratégia da empresa (missão, visão, valores, marketing, planejamento). */
export const strategySections = pgTable("strategy_sections", {
  key: text("key").primaryKey(),
  content: text("content").notNull().default(""),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});
