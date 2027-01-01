import { useEffect, useMemo, useState } from "react";
import { type Occasion } from "../api";
import "./loja.css";

interface LojaOccasion extends Occasion { line: "casamentos" | "corporativo" | "festas" }
interface LojaProduct { id: number; name: string; description: string | null; occasionId: number | null; photoUrl: string | null }
interface Config { businessName: string; whatsapp: string; instagram: string }

const LINES: { key: LojaOccasion["line"]; title: string; text: string }[] = [
  { key: "corporativo", title: "Corporativo e agências", text: "Kits de boas-vindas, cadernos para convenções, presentes para palestrantes e brindes de fim de ano, com padronização rigorosa em lote e pontualidade de entrega." },
  { key: "casamentos", title: "Casamentos e celebrações", text: "Caixas para padrinhos, cadernos de votos bordados, menus, papelaria de mesa e lembranças duráveis, com monogramas exclusivos alinhados à decoração." },
  { key: "festas", title: "Maternidade e momentos intimistas", text: "Livros do bebê, kits de maternidade bordados, lembranças de batizado e outras datas afetivas. Delicadeza nos detalhes para eternizar marcos familiares." },
];

const TECHNIQUES = [
  ["Costura fina sob medida", "Nécessaires, porta-passaportes, ecobags, estojos e embalagens reutilizáveis em linho, algodão cru e tecidos nobres."],
  ["Bordado de alta precisão", "Monogramas, brasões e logotipos com definição milimétrica, densidade equilibrada e fios selecionados."],
  ["Encadernação autoral", "Cadernos executivos, livros de votos e assinaturas, menus e caixas rígidas, com opção de hot stamping e baixo-relevo."],
  ["Sublimação de alta definição", "Estampas exclusivas com fidelidade de cor em tecidos, fitas, almofadas, lenços e acessórios."],
];

const PILLARS = [
  ["Autenticidade", "Projetos autorais, desenvolvidos do zero para refletir o DNA de cada empresa ou anfitrião, longe de soluções genéricas."],
  ["Personalização", "Curadoria de tecidos, papéis especiais, cores e acabamentos adequados ao porte e ao estilo de cada ocasião."],
  ["Significado", "Objetos pensados para permanecer na rotina e na memória afetiva de convidados, clientes e colaboradores."],
];

async function getJson<T>(path: string): Promise<T> {
  const r = await fetch(`/api${path}`);
  if (!r.ok) throw new Error(`Erro ${r.status}`);
  return r.json() as Promise<T>;
}

export default function Loja() {
  const [cfg, setCfg] = useState<Config | null>(null);
  const [occasions, setOccasions] = useState<LojaOccasion[]>([]);
  const [products, setProducts] = useState<LojaProduct[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [line, setLine] = useState<LojaOccasion["line"] | "">("");
  const [occasionId, setOccasionId] = useState<number | "">("");
  const [picked, setPicked] = useState<number[]>([]);

  useEffect(() => {
    getJson<Config>("/loja/config").then((c) => { setCfg(c); document.title = `${c.businessName} — Personalizados sob medida`; }).catch(() => setLoadError(true));
    getJson<{ occasions: LojaOccasion[]; products: LojaProduct[] }>("/loja/catalogo")
      .then((d) => { setOccasions(d.occasions); setProducts(d.products); })
      .catch(() => setLoadError(true));
  }, []);

  const occById = useMemo(() => new Map(occasions.map((o) => [o.id, o])), [occasions]);
  const visibleOccasions = occasions.filter((o) => !line || o.line === line);
  const visibleProducts = products.filter((p) => {
    const o = p.occasionId ? occById.get(p.occasionId) : undefined;
    if (occasionId !== "") return p.occasionId === occasionId;
    if (line) return o?.line === line;
    return true;
  });

  const togglePick = (id: number) => setPicked((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const name = cfg?.businessName ?? "MS Bespoke";

  return (
    <div className="loja">
      <nav className="lj-side">
        <a href="#topo" className="lj-logo"><img src="/logo-emblema-noturno.png" alt={name} /></a>
        <a href="#linhas">Linhas</a>
        <a href="#historia">Nossa história</a>
        <a href="#catalogo">Catálogo</a>
        <a href="#como">Como funciona</a>
        <div className="sp" />
        <a href="#orcamento" className="lj-btn small">Pedir orçamento</a>
      </nav>

      <div className="lj-main">
      <section id="topo" className="lj-hero">
        <img className="lj-hero-logo" src="/logo-vertical.png" alt={`${name} — Autenticidade, personalização e significado`} />
        <h1>Materializamos a identidade do seu evento em peças únicas</h1>
        <p className="lj-lead">Cada costura, bordado, encadernação e estampa transforma momentos em memórias tangíveis. Projetos sob medida, desenvolvidos por tipo de evento.</p>
        <div className="lj-actions">
          <a href="#orcamento" className="lj-btn">Pedir orçamento</a>
          <a href="#catalogo" className="lj-btn ghost">Ver catálogo</a>
        </div>
      </section>

      <section id="linhas" className="lj-sec">
        <h2>Nossas linhas</h2>
        <div className="lj-lines">
          {LINES.map((l) => (
            <button
              key={l.key}
              className={`lj-line ${line === l.key ? "on" : ""}`}
              onClick={() => { setLine(line === l.key ? "" : l.key); setOccasionId(""); document.getElementById("catalogo")?.scrollIntoView({ behavior: "smooth" }); }}
            >
              <h3>{l.title}</h3>
              <p>{l.text}</p>
            </button>
          ))}
        </div>
      </section>

      <section className="lj-sec alt">
        <h2>Quatro técnicas artesanais em um só estúdio</h2>
        <ul className="lj-tech">
          {TECHNIQUES.map(([t, d]) => (<li key={t}><b>{t}</b><span>{d}</span></li>))}
        </ul>
      </section>

      <section id="historia" className="lj-sec">
        <h2>Nossa história</h2>
        <div className="lj-story">
          <p>
            O nome <b>MS Bespoke</b> nasce da união entre o conceito <i>Bespoke</i>, da tradicional alfaiataria inglesa de alto padrão, onde cada peça é criada
            exclusivamente sob encomenda, e as iniciais <b>MS</b>, que carregam os sobrenomes Martinez Spadacini e o nome da minha filha, Maitê.
          </p>
          <p>Essa origem traduz o compromisso do estúdio: tratar cada projeto com o cuidado de um legado familiar, do primeiro esboço ao arremate final.</p>
        </div>
        <ul className="lj-tech lj-pillars">
          {PILLARS.map(([t, d]) => (<li key={t}><b>{t}</b><span>{d}</span></li>))}
        </ul>
      </section>

      <section id="catalogo" className="lj-sec">
        <h2>Catálogo</h2>
        <div className="lj-chips">
          <button className={line === "" && occasionId === "" ? "on" : ""} onClick={() => { setLine(""); setOccasionId(""); }}>Tudo</button>
          {visibleOccasions.map((o) => (
            <button key={o.id} className={occasionId === o.id ? "on" : ""} onClick={() => setOccasionId(occasionId === o.id ? "" : o.id)}>{o.name}</button>
          ))}
        </div>
        {loadError && <p className="lj-empty">Não foi possível carregar o catálogo agora. Fale com a gente pelo formulário abaixo.</p>}
        {!loadError && visibleProducts.length === 0 && (
          <p className="lj-empty">O catálogo está sendo montado, peça a peça. Conte o que você precisa no formulário abaixo e desenhamos uma proposta para o seu evento.</p>
        )}
        <div className="lj-grid">
          {visibleProducts.map((p) => (
            <article key={p.id} className="lj-card">
              <div className="lj-photo">{p.photoUrl ? <img src={p.photoUrl} alt={p.name} loading="lazy" /> : <span>Foto em breve</span>}</div>
              <h3>{p.name}</h3>
              {p.occasionId && <small>{occById.get(p.occasionId)?.name}</small>}
              {p.description && <p>{p.description}</p>}
              <button className={`lj-btn small ${picked.includes(p.id) ? "ghost" : ""}`} onClick={() => togglePick(p.id)}>
                {picked.includes(p.id) ? "Remover do orçamento" : "Adicionar ao orçamento"}
              </button>
            </article>
          ))}
        </div>
      </section>

      <section id="como" className="lj-sec alt">
        <h2>Como funciona</h2>
        <ol className="lj-steps">
          <li><b>Conversa</b><span>Você conta a ocasião, a data e a quantidade.</span></li>
          <li><b>Proposta</b><span>Enviamos o orçamento com materiais e acabamentos.</span></li>
          <li><b>Aprovação</b><span>Fechamos os detalhes e o sinal para reservar a data.</span></li>
          <li><b>Produção e entrega</b><span>Produzimos e entregamos dentro do prazo combinado.</span></li>
        </ol>
      </section>

      <section id="orcamento" className="lj-sec">
        <h2>Pedir orçamento</h2>
        <p className="lj-sub">Sem compromisso. Respondemos pelo WhatsApp.</p>
        <QuoteForm cfg={cfg} occasions={occasions} products={products} picked={picked} onRemove={togglePick} />
      </section>

      <footer className="lj-foot">
        <b>{name}</b>
        <span>
          {cfg?.whatsapp && <a href={`https://wa.me/${cfg.whatsapp}`} target="_blank" rel="noreferrer">WhatsApp</a>}
          {cfg?.instagram && <a href={`https://instagram.com/${cfg.instagram.replace(/^@/, "")}`} target="_blank" rel="noreferrer">Instagram</a>}
        </span>
      </footer>
      </div>
    </div>
  );
}

function QuoteForm({ cfg, occasions, products, picked, onRemove }: {
  cfg: Config | null; occasions: LojaOccasion[]; products: LojaProduct[]; picked: number[]; onRemove: (id: number) => void;
}) {
  const [f, setF] = useState({ name: "", phone: "", email: "", occasionId: "" as number | "", eventDate: "", quantity: "", message: "" });
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");
  const [protocolo, setProtocolo] = useState<number | null>(null);
  const set = (k: keyof typeof f, v: string | number) => setF((s) => ({ ...s, [k]: v }));
  const chosen = products.filter((p) => picked.includes(p.id));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setState("sending");
    try {
      const r = await fetch("/api/loja/orcamento", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: f.name,
          phone: f.phone,
          email: f.email,
          occasionId: f.occasionId === "" ? null : f.occasionId,
          eventDate: f.eventDate || null,
          quantity: f.quantity ? Number(f.quantity) : null,
          message: f.message,
          productIds: picked,
        }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error ?? `Erro ${r.status}`);
      setProtocolo(data.protocolo);
      setState("done");
    } catch (err) {
      setError((err as Error).message);
      setState("idle");
    }
  }

  if (state === "done") {
    const occ = occasions.find((o) => o.id === f.occasionId)?.name;
    const text = `Olá! Acabei de pedir um orçamento pelo site (protocolo ${protocolo}). Sou ${f.name}${occ ? ` e o evento é: ${occ}` : ""}.`;
    return (
      <div className="lj-done">
        <h3>Pedido recebido</h3>
        <p>Obrigada, {f.name}! Entraremos em contato pelo WhatsApp informado. Protocolo {protocolo}.</p>
        {cfg?.whatsapp && <a className="lj-btn" target="_blank" rel="noreferrer" href={`https://wa.me/${cfg.whatsapp}?text=${encodeURIComponent(text)}`}>Falar agora pelo WhatsApp</a>}
      </div>
    );
  }

  return (
    <form className="lj-form" onSubmit={submit}>
      {chosen.length > 0 && (
        <div className="lj-picked">
          <b>Itens escolhidos</b>
          {chosen.map((p) => (<span key={p.id}>{p.name} <button type="button" onClick={() => onRemove(p.id)} aria-label={`Remover ${p.name}`}>×</button></span>))}
        </div>
      )}
      {error && <p className="lj-error">{error}</p>}
      <label>Seu nome<input value={f.name} onChange={(e) => set("name", e.target.value)} required maxLength={120} /></label>
      <label>WhatsApp (com DDD)<input value={f.phone} onChange={(e) => set("phone", e.target.value)} required inputMode="tel" /></label>
      <label>E-mail (opcional)<input type="email" value={f.email} onChange={(e) => set("email", e.target.value)} /></label>
      <label>Ocasião
        <select value={f.occasionId} onChange={(e) => set("occasionId", e.target.value === "" ? "" : Number(e.target.value))}>
          <option value="">Escolha…</option>
          {occasions.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
      </label>
      <label>Data do evento<input type="date" value={f.eventDate} onChange={(e) => set("eventDate", e.target.value)} /></label>
      <label>Quantidade aproximada<input type="number" min={1} value={f.quantity} onChange={(e) => set("quantity", e.target.value)} /></label>
      <label className="wide">Conte o que você imagina<textarea rows={4} maxLength={2000} value={f.message} onChange={(e) => set("message", e.target.value)} /></label>
      <button className="lj-btn" disabled={state === "sending"}>{state === "sending" ? "Enviando…" : "Enviar pedido"}</button>
    </form>
  );
}
