const TOKEN_KEY = "festas_token";

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t: string | null) =>
  t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY);

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export async function api<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const token = getToken();
  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401 && token) {
    setToken(null);
    window.location.reload();
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(data.error ?? `Erro ${res.status}`, res.status);
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

export const get = <T,>(path: string) => api<T>("GET", path);
export const post = <T,>(path: string, body?: unknown) => api<T>("POST", path, body ?? {});
export const put = <T,>(path: string, body: unknown) => api<T>("PUT", path, body);
export const patch = <T,>(path: string, body: unknown) => api<T>("PATCH", path, body);
export const del = (path: string) => api<void>("DELETE", path);

// ---- Tipos ----
export interface Supply { id: number; name: string; category: string; unit: string; stockQty: number; minQty: number; unitCost: number; supplier: string | null }
export interface Machine {
  id: number; name: string; type: string; notes: string | null; hourlyCost: number;
  purchasePrice: number | null; lifeYears: number | null; hoursPerMonth: number | null;
  powerWatts: number | null; maintenancePct: number | null; energyTariff: number | null;
}

/** Custo por hora = depreciação + energia + manutenção. */
export function machineHourly(m: { price: number; lifeYears: number; hoursPerMonth: number; watts: number; maintPct: number; tariff: number }) {
  const hoursPerYear = m.hoursPerMonth * 12;
  const depreciation = m.price > 0 && m.lifeYears > 0 && hoursPerYear > 0 ? m.price / (m.lifeYears * hoursPerYear) : 0;
  const maintenance = m.price > 0 && hoursPerYear > 0 ? (m.price * (m.maintPct / 100)) / hoursPerYear : 0;
  const energy = (m.watts / 1000) * m.tariff;
  return { depreciation, maintenance, energy, total: depreciation + maintenance + energy };
}
export type Line = "casamentos" | "corporativo" | "festas";
export const LINE_LABEL: Record<Line, string> = { casamentos: "Casamentos e celebrações", corporativo: "Corporativo e agências", festas: "Festas e ocasiões" };
export interface Occasion { id: number; name: string; line: Line }
export interface Customer { id: number; name: string; phone: string | null; email: string | null; notes: string | null }
export interface Cost {
  suppliesCost: number; machineCost: number; laborCost: number; fixedCost: number; total: number;
  marginPct: number; suggestedPrice: number;
}
export interface Product {
  id: number; name: string; description: string | null; occasionId: number | null; machineId: number | null;
  price: number; laborMinutes: number; laborHourlyRate: number; marginPct: number | null; incompleteRecipe: boolean;
  photoUrl: string | null; active: boolean; cost: Cost | null;
}
export interface FixedExpense { id: number; name: string; amount: number }
export interface CostConfig { expenses: FixedExpense[]; monthlyTotal: number; productiveHours: number; perHour: number; defaultMarginPct: number }
export interface RecipeLine { id: number; supplyId: number; quantity: number; name: string; unit: string; unitCost: number }
export interface OrderRow {
  id: number; status: string; eventDate: string | null; dueDate: string | null; customerName: string;
  occasionName: string | null; total: number; paid: number; balance: number;
}
export interface OrderItem { id: number; productId: number | null; description: string; quantity: number; unitPrice: number; unitCost: number }
export interface Transaction { id: number; type: "receita" | "despesa"; amount: number; category: string; description: string; date: string; orderId: number | null }
export interface OrderDetail {
  id: number; status: string; customerId: number; occasionId: number | null; eventDate: string | null; dueDate: string | null;
  discount: number; notes: string | null; stockDeducted: boolean; customer: Customer; items: OrderItem[]; payments: Transaction[];
  total: number; cost: number; paid: number; balance: number; margin: number;
}

export const STATUS_LABEL: Record<string, string> = {
  orcamento: "Orçamento", aprovado: "Aprovado", producao: "Em produção", pronto: "Pronto", entregue: "Entregue", cancelado: "Cancelado",
};
export const STATUSES = Object.keys(STATUS_LABEL);

export const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
/** Custo de insumo: mostra até 4 casas, porque cm e folha custam frações de centavo. */
export const brlUnit = (n: number) =>
  n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: 4 });
export const fmtDate = (d: string | null) => (d ? d.split("-").reverse().join("/") : "—");
export const today = () => new Date().toLocaleDateString("sv-SE");
export const num = (v: string) => (v.trim() === "" ? 0 : Number(v.replace(",", ".")));

/** Reduz fotos grandes (celular) para caber no limite de ~6 MB das Netlify Functions. */
async function shrinkImage(file: File, maxSide = 1600): Promise<Blob> {
  if (file.size <= 1_500_000) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.85));
    return blob ?? file;
  } catch {
    return file;
  }
}

export async function uploadImage(original: File): Promise<{ url: string }> {
  const file = await shrinkImage(original);
  const token = getToken();
  const res = await fetch("/api/uploads", {
    method: "POST",
    headers: { "Content-Type": file.type, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: file,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? `Erro ${res.status}`, res.status);
  return data as { url: string };
}
