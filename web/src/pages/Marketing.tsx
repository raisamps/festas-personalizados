import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { brl, get, num, post, today, type Customer, type Occasion, type Product } from "../api";
import { ErrorBox, Modal } from "../ui";

interface QuoteItemDraft {
  id: string;
  productId: number | null;
  description: string;
  technicalFront: string;
  material: string;
  quantity: number;
  unitPrice: number;
}

interface LocalQuote {
  id: string;
  quoteNumber: string;
  customerId: number | null;
  customerName: string;
  customerPhone: string;
  companyName?: string;
  occasionId: number | null;
  occasionName: string;
  eventDate: string;
  dueDate: string;
  items: QuoteItemDraft[];
  matrixFee: number;
  shippingFee: number;
  discount: number;
  productionDays: string;
  validityDays: string;
  paymentTerms: string;
  createdAt: string;
  convertedOrderId?: number;
}

const TECHNICAL_FRONTS = [
  "Costura Fina Sob Medida",
  "Bordado de Alta Precisão",
  "Encadernação Autoral",
  "Sublimação HD",
  "Combo Integrado",
];

const WHATSAPP_TEMPLATES = [
  {
    id: "cerimonialistas",
    category: "Cerimonialistas & Casamentos",
    title: "Apresentação para Cerimonialistas",
    target: "Assessores, wedding planners e produtores de eventos sociais",
    text: `Olá, [Nome]! Tudo bem? ✨

Acompanho com muita admiração a sensibilidade e o nível de entrega que você traz para cada casamento e celebração.

Gostaria de compartilhar em primeira mão um momento muito especial por aqui: o nosso ateliê evoluiu e agora nos apresentamos como *MS Bespoke*.

Unimos quatro frentes técnicas exclusivas — *costura fina sob medida, bordado de alta precisão, encadernação autoral e sublimação de alta definição* — para desenvolver projetos únicos que traduzem o DNA de cada evento (caixas de padrinhos, cadernos de votos com tecidos nobres, menus, robes e lembranças afetivas).

Sei o quanto prazos impecáveis e acabamento refinado são inegociáveis para você e seus clientes. Gostaria de enviar um kit de apresentação/amostras físicas de texturas e acabamentos para o seu escritório.

Qual o melhor endereço para envio? Fico à disposição para quando surgir a próxima ocasião especial! 🤍`,
  },
  {
    id: "corporativo",
    category: "Corporativo & B2B",
    title: "Prospecção Corporativa & RH",
    target: "Agências de Live Marketing, Produtores e Gestores de RH / Endomarketing",
    text: `Olá, [Nome], espero que esteja tendo uma excelente semana!

Estou entrando em contato para apresentar a *MS Bespoke*, nosso estúdio especializado em projetos táteis e brindes corporativos sob medida para eventos e ações de relacionamento de alto padrão.

Atuamos com a integração de *costura fina, bordado computadorizado de alta precisão, encadernação artesanal de luxo e sublimação HD*, atendendo demandas como:
✦ Kits de onboarding e boas-vindas executivas
✦ Cadernos e blocos institucionais com gravação/bordado de logo
✦ Presentes personalizados para palestrantes, diretoria e convenções

Trabalhamos com rigoroso controle de qualidade, respeito absoluto ao brand guideline da sua empresa e emissão de nota fiscal para faturamento corporativo.

Se estiver planejando a próxima convenção ou ação institucional, posso estruturar uma proposta personalizada com simulações de acabamento. O que acha de conversarmos a respeito?`,
  },
  {
    id: "antigos_clientes",
    category: "Antigos Clientes",
    title: "Reativação Afetiva da Base",
    target: "Clientes que já compraram no passado",
    text: `Olá, [Nome], tudo bem? 🤍

Passando com muito carinho para compartilhar uma novidade com você, que já faz parte da nossa história!

O nosso ateliê cresceu e amadureceu: agora somos a *MS Bespoke*.

A essência e o carinho artesanal que você já conhece continuam os mesmos, mas agora ampliamos nossas técnicas de costura fina, bordados personalizados, encadernação e estampas exclusivas para ocasiões ainda mais marcantes — de lembranças íntimas a celebrações completas.

Para celebrar essa nova fase com quem esteve conosco desde o início, preparei uma condição especial para a sua próxima encomenda este mês.

Se tiver alguma data especial ou projeto em mente, vai ser um prazer desenhar algo sob medida para você novamente! ✨`,
  },
  {
    id: "atendimento_direct",
    category: "Atendimento & Direct",
    title: "Resposta Rápida a Pedidos de Orçamento",
    target: "Leads que chegam perguntando 'qual o valor?' no Direct/WhatsApp",
    text: `Olá, [Nome]! Que alegria receber sua mensagem! 🤍

Como trabalhamos com o conceito *Bespoke* (totalmente sob medida), cada projeto é desenhado de acordo com a quantidade, materiais escolhidos e a identidade visual do seu evento.

Para eu montar uma proposta personalizada sem compromisso, me conta:
1. Qual o tipo de evento e a data prevista?
2. Qual a quantidade aproximada de peças que você precisa?
3. Há algum item ou acabamento específico que chamou sua atenção?

Assim que me passar esses detalhes, preparo uma apresentação completa para você! ✨`,
  },
  {
    id: "post1_teaser",
    category: "Redes Sociais",
    title: "Post 1 — Teaser de Transição (Feed/Reels)",
    target: "Legenda para vídeo de bastidores / close no ateliê",
    text: `Durante muito tempo, o nosso ateliê foi o lugar onde ideias ganharam forma com cuidado artesanal e afeto.

Mas, à medida que cada projeto crescia e novos eventos chegavam até nós, sentimos que era hora de dar um passo adiante: amadurecer a nossa identidade para refletir com ainda mais precisão a excelência, o acabamento fino e a exclusividade de tudo o que criamos hoje.

Estamos evoluindo. O mesmo propósito, a mesma dedicação minuciosa em cada ponto e cada dobra — agora preparados para um novo momento.

Nos próximos dias, apresento a vocês a nossa nova casa. ✨

#FeitoSobMedida #DetalhesQueImportam #ArtesanatoDeAltoPadrão #EventosExclusivos #PersonalizaçãoComSignificado`,
  },
  {
    id: "post2_revelacao",
    category: "Redes Sociais",
    title: "Post 2 — Revelação Oficial do Novo Nome",
    target: "Carrossel do novo logotipo e significado das raízes",
    text: `Prazer, somos a MS Bespoke. ✦

Um novo nome que nasce de duas raízes muito especiais:

Na alta alfaiataria inglesa, Bespoke define aquilo que é criado exclusivamente sob encomenda, pensado milímetro a milímetro para uma única pessoa ou ocasião.

Já as iniciais MS carregam a minha história e o meu maior propósito: os sobrenomes Martinez Spadacini e o nome da minha filha, Maitê — o símbolo de tudo o que é construído com legado, presença e cuidado genuíno.

A MS Bespoke une costura fina, bordado de precisão, encadernação autoral e sublimação de alta definição em um só estúdio, desenvolvendo projetos sob medida por tipo de evento.

Mudamos o nome e refinamos o nosso olhar, mas a nossa essência permanece intacta: autenticidade, personalização e significado em cada peça que sai das nossas mãos.

Seja bem-vinda(o) a essa nova fase. 🤍

#MSBespoke #PapelariaFina #BordadoPersonalizado #EncadernaçãoArtesanal #EventosCorporativos #CasamentosExclusivos`,
  },
];

const STORAGE_KEY = "ms_bespoke_saved_quotes_v1";

/** Scripts de WhatsApp (menu Marketing) ou propostas (menu Orçamentos e Pedidos); compartilham clientes e envio pelo WhatsApp. */
export default function MarketingTools({ view }: { view: "whatsapp" | "quotes" }) {
  const navigate = useNavigate();
  const tab = view;
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [occasions, setOccasions] = useState<Occasion[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [quotes, setQuotes] = useState<LocalQuote[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // WhatsApp quick personalizer
  const [waCustomerName, setWaCustomerName] = useState("");
  const [waPhone, setWaPhone] = useState("");
  const [waCategory, setWaCategory] = useState("Todas");

  // New Quote Modal
  const [showNewQuoteModal, setShowNewQuoteModal] = useState(false);
  const [previewQuote, setPreviewQuote] = useState<LocalQuote | null>(null);
  const [error, setError] = useState("");

  // Form State
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>("");
  const [manualCustomerName, setManualCustomerName] = useState("");
  const [manualPhone, setManualPhone] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [occasionId, setOccasionId] = useState<string>("");
  const [eventDate, setEventDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [matrixFee, setMatrixFee] = useState("0");
  const [shippingFee, setShippingFee] = useState("0");
  const [discount, setDiscount] = useState("0");
  const [productionDays, setProductionDays] = useState("15 a 20 dias úteis");
  const [validityDays, setValidityDays] = useState("10 dias");
  const [paymentTerms, setPaymentTerms] = useState("50% de sinal na aprovação + 50% na entrega");
  const [items, setItems] = useState<QuoteItemDraft[]>([
    {
      id: "it_1",
      productId: null,
      description: "Nécessaire em Linho com Bordado Monograma",
      technicalFront: "Costura Fina Sob Medida",
      material: "Linho Misto Cru, forro impermeável e bordado acetinado",
      quantity: 30,
      unitPrice: 48,
    },
  ]);

  useEffect(() => {
    Promise.all([
      get<Customer[]>("/customers"),
      get<Occasion[]>("/occasions"),
      get<Product[]>("/products"),
    ])
      .then(([c, o, p]) => {
        setCustomers(c);
        setOccasions(o);
        setProducts(p.filter((pr) => pr.active));
      })
      .catch((err) => setError(err.message));

    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        setQuotes(JSON.parse(saved));
      } catch {}
    }
  }, []);

  function saveQuotes(newQuotes: LocalQuote[]) {
    setQuotes(newQuotes);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(newQuotes));
  }

  function copyText(text: string, id: string) {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2500);
  }

  function openWhatsApp(text: string, phone?: string) {
    const p = (phone || waPhone).replace(/\D/g, "");
    const enc = encodeURIComponent(text);
    const url = p ? `https://wa.me/55${p}?text=${enc}` : `https://wa.me/?text=${enc}`;
    window.open(url, "_blank");
  }

  function handleSelectProduct(idx: number, prodIdStr: string) {
    const prodId = Number(prodIdStr);
    const found = products.find((p) => p.id === prodId);
    if (!found) return;
    setItems((prev) =>
      prev.map((it, i) =>
        i === idx
          ? {
              ...it,
              productId: found.id,
              description: found.name,
              unitPrice: found.price,
            }
          : it,
      ),
    );
  }

  function addItem() {
    setItems((prev) => [
      ...prev,
      {
        id: `it_${Date.now()}`,
        productId: null,
        description: "Caderno de Votos Revestido em Tecido",
        technicalFront: "Encadernação Autoral",
        material: "Capa dura revestida, folha pólen 90g e fita gorgurão",
        quantity: 20,
        unitPrice: 55,
      },
    ]);
  }

  function removeItem(id: string) {
    setItems((prev) => prev.filter((i) => i.id !== id));
  }

  function calculateTotals(quoteItems: QuoteItemDraft[], mFee: number, sFee: number, disc: number) {
    const subtotal = quoteItems.reduce((acc, it) => acc + (it.quantity || 0) * (it.unitPrice || 0), 0);
    const total = Math.max(0, subtotal + mFee + sFee - disc);
    const signal50 = total * 0.5;
    const balance50 = total * 0.5;
    return { subtotal, total, signal50, balance50 };
  }

  function formatProposalText(q: LocalQuote) {
    const totals = calculateTotals(q.items, q.matrixFee, q.shippingFee, q.discount);
    const itemsText = q.items
      .map(
        (it, idx) =>
          `Item ${idx + 1}: *${it.description}*\n` +
          `• Técnica: ${it.technicalFront}\n` +
          `• Acabamento/Material: ${it.material}\n` +
          `• Quantidade: ${it.quantity} un. | Valor Unitário: ${brl(it.unitPrice)} | Subtotal: ${brl(
            it.quantity * it.unitPrice,
          )}`,
      )
      .join("\n\n");

    return `✦ *MS BESPOKE — PROPOSTA DE PROJETO SOB MEDIDA* ✦
Autenticidade • Personalização • Significado
Proposta Nº: *${q.quoteNumber}*

*DADOS DO CLIENTE & EVENTO*
Cliente: *${q.customerName}*${q.companyName ? ` (${q.companyName})` : ""}
Ocasião: *${q.occasionName}*
Data do Evento: ${q.eventDate ? q.eventDate.split("-").reverse().join("/") : "A definir"}
Data de Entrega: ${q.dueDate ? q.dueDate.split("-").reverse().join("/") : "A combinar"}

━━━━━━━━━━━━━━━━━━━━━━━━
*ESCOPO & ITENS DO PROJETO*
━━━━━━━━━━━━━━━━━━━━━━━━
${itemsText}

━━━━━━━━━━━━━━━━━━━━━━━━
*RESUMO FINANCEIRO*
━━━━━━━━━━━━━━━━━━━━━━━━
Subtotal Itens: ${brl(totals.subtotal)}
${q.matrixFee > 0 ? `Taxa de Matriz/Bordado: ${brl(q.matrixFee)}\n` : ""}${
      q.shippingFee > 0 ? `Frete / Logística: ${brl(q.shippingFee)}\n` : ""
    }${q.discount > 0 ? `Desconto Especial: - ${brl(q.discount)}\n` : ""}*INVESTIMENTO TOTAL:* *${brl(totals.total)}*

*CONDIÇÕES DE PAGAMENTO:*
• 50% de Sinal na Confirmação: *${brl(totals.signal50)}*
• 50% Saldo na Entrega: *${brl(totals.balance50)}*
(${q.paymentTerms})

━━━━━━━━━━━━━━━━━━━━━━━━
*PRAZOS & DIRETRIZES BESPOKE*
━━━━━━━━━━━━━━━━━━━━━━━━
• Prazo de Confecção: *${q.productionDays}* (após validação de layout e sinal).
• Validade da Proposta: *${q.validityDays}*.
• Todo projeto é executado de forma artesanal e exclusiva sob encomenda.

Ficamos à disposição para tornar seu evento memorável! 🤍`;
  }

  async function handleSaveQuote(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    let custId: number | null = selectedCustomerId ? Number(selectedCustomerId) : null;
    let custName = manualCustomerName.trim();
    let custPhone = manualPhone.trim();

    if (custId) {
      const found = customers.find((c) => c.id === custId);
      if (found) {
        custName = found.name;
        custPhone = found.phone || custPhone;
      }
    } else if (custName) {
      try {
        const created = await post<Customer>("/customers", {
          name: custName,
          phone: custPhone || null,
          email: null,
          notes: companyName ? `Empresa: ${companyName}` : null,
        });
        custId = created.id;
        setCustomers((prev) => [...prev, created]);
      } catch {}
    }

    if (!custName) {
      setError("Informe o nome do cliente.");
      return;
    }

    const occFound = occasions.find((o) => o.id === Number(occasionId));
    const nextNum = (quotes.length + 1).toString().padStart(3, "0");

    const newQuote: LocalQuote = {
      id: `q_${Date.now()}`,
      quoteNumber: `ORC-${nextNum}/${new Date().getFullYear()}`,
      customerId: custId,
      customerName: custName,
      customerPhone: custPhone,
      companyName: companyName.trim() || undefined,
      occasionId: occFound ? occFound.id : null,
      occasionName: occFound ? occFound.name : "Personalizado",
      eventDate,
      dueDate,
      items,
      matrixFee: num(matrixFee),
      shippingFee: num(shippingFee),
      discount: num(discount),
      productionDays,
      validityDays,
      paymentTerms,
      createdAt: today(),
    };

    saveQuotes([newQuote, ...quotes]);
    setShowNewQuoteModal(false);
    setPreviewQuote(newQuote);
  }

  async function handleConvertToOrder(q: LocalQuote) {
    setError("");
    try {
      let custId = q.customerId;
      if (!custId) {
        const created = await post<Customer>("/customers", {
          name: q.customerName,
          phone: q.customerPhone || null,
          notes: q.companyName ? `Empresa: ${q.companyName}` : null,
        });
        custId = created.id;
      }

      const orderBody = {
        customerId: custId,
        occasionId: q.occasionId,
        eventDate: q.eventDate || null,
        dueDate: q.dueDate || null,
        discount: q.discount,
        notes: `Orçamento MS Bespoke: ${q.quoteNumber}\nPrazos: ${q.productionDays}\nCondições: ${q.paymentTerms}`,
        items: q.items.map((it) => ({
          productId: it.productId,
          description: `${it.description} (${it.technicalFront})`,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
        })),
      };

      const res = await post<{ id: number }>("/orders", orderBody);

      // Marca o orçamento como convertido
      const updated = quotes.map((item) => (item.id === q.id ? { ...item, convertedOrderId: res.id } : item));
      saveQuotes(updated);

      if (previewQuote && previewQuote.id === q.id) {
        setPreviewQuote({ ...previewQuote, convertedOrderId: res.id });
      }

      alert(`🎉 Orçamento convertido no Pedido #${res.id} com sucesso!`);
      navigate("/pedidos?aba=pedidos");
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const categories = [
    "Todas",
    "Cerimonialistas & Casamentos",
    "Corporativo & B2B",
    "Antigos Clientes",
    "Atendimento & Direct",
    "Redes Sociais",
  ];

  const filteredTemplates =
    waCategory === "Todas"
      ? WHATSAPP_TEMPLATES
      : WHATSAPP_TEMPLATES.filter((t) => t.category === waCategory);

  return (
    <div className="page marketing-page">
      <div className="head">
        <p className="muted" style={{ margin: 0 }}>
          {tab === "whatsapp"
            ? "Mensagens prontas para cada tipo de contato. Escolha, personalize o nome e envie pelo WhatsApp."
            : "Gere propostas sob medida, envie pelo WhatsApp e converta em pedido com um clique."}
        </p>
        {tab === "quotes" && (
          <div className="actions" style={{ marginTop: 0 }}>
            <button className="primary" onClick={() => setShowNewQuoteModal(true)}>
              + Novo orçamento
            </button>
          </div>
        )}
      </div>

      <ErrorBox message={error} />

      {/* TAB 1: WHATSAPP */}
      {tab === "whatsapp" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {/* Quick Customizer Bar */}
          <div className="card">
            <h3 style={{ marginTop: 0, marginBottom: 10, fontSize: 15 }}>Personalizador Rápido de Mensagens</h3>
            <div className="row" style={{ alignItems: "flex-end" }}>
              <div style={{ flex: 1 }}>
                <label>Nome do Cliente / Assessor</label>
                <input
                  placeholder="Ex: Fernanda ou Camila"
                  value={waCustomerName}
                  onChange={(e) => setWaCustomerName(e.target.value)}
                />
              </div>
              <div style={{ flex: 1 }}>
                <label>WhatsApp com DDD</label>
                <input
                  placeholder="Ex: 11999998888"
                  value={waPhone}
                  onChange={(e) => setWaPhone(e.target.value)}
                />
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                {customers.length > 0 && (
                  <select
                    onChange={(e) => {
                      const found = customers.find((c) => c.id === Number(e.target.value));
                      if (found) {
                        setWaCustomerName(found.name);
                        setWaPhone(found.phone || "");
                      }
                    }}
                    defaultValue=""
                  >
                    <option value="" disabled>
                      Puxar de cliente salvo...
                    </option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          </div>

          {/* Category Filter Chips */}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setWaCategory(cat)}
                style={{
                  background: waCategory === cat ? "#7A5A1C" : "var(--card-bg, #fff)",
                  color: waCategory === cat ? "#fff" : "inherit",
                  border: "1px solid var(--border)",
                  borderRadius: 20,
                  padding: "6px 14px",
                  fontSize: 13,
                  cursor: "pointer",
                }}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Cards Grid */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(400px, 1fr))", gap: 16 }}>
            {filteredTemplates.map((t) => {
              const personalized = t.text.replace(/\[Nome\]/g, waCustomerName.trim() || "[Nome]");
              const isCopied = copiedId === t.id;

              return (
                <div className="card" key={t.id} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <div>
                    <span style={{ fontSize: 11, fontWeight: 700, color: "#7A5A1C", textTransform: "uppercase" }}>
                      {t.category}
                    </span>
                    <h3 style={{ margin: "4px 0 2px 0", fontSize: 16 }}>{t.title}</h3>
                    <p className="muted" style={{ fontSize: 12, margin: 0 }}>
                      🎯 {t.target}
                    </p>
                  </div>

                  <div
                    style={{
                      background: "rgba(0,0,0,0.03)",
                      border: "1px solid var(--border)",
                      borderRadius: 8,
                      padding: 12,
                      fontSize: 13,
                      lineHeight: 1.6,
                      whiteSpace: "pre-wrap",
                      flex: 1,
                    }}
                  >
                    {personalized}
                  </div>

                  <div style={{ display: "flex", gap: 8, marginTop: "auto" }}>
                    <button onClick={() => copyText(personalized, t.id)} style={{ flex: 1 }}>
                      {isCopied ? "✓ Copiado!" : "Copiar Mensagem"}
                    </button>
                    <button
                      className="primary"
                      onClick={() => openWhatsApp(personalized)}
                      style={{ background: "#25D366", borderColor: "#25D366", color: "#fff", flex: 1 }}
                    >
                      Enviar no WhatsApp
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: PROPOSTAS & ORÇAMENTOS */}
      {tab === "quotes" && (
        <div>
          {quotes.length === 0 ? (
            <div className="card" style={{ textAlign: "center", padding: "40px 20px" }}>
              <h3>Nenhuma Proposta Gerada Ainda</h3>
              <p className="muted" style={{ maxWidth: 500, margin: "0 auto 20px auto" }}>
                Estruture orçamentos sofisticados para noivas, empresas e eventos especiais com as 4 frentes técnicas MS Bespoke e converta em pedidos no sistema com 1 clique!
              </p>
              <button className="primary" onClick={() => setShowNewQuoteModal(true)}>
                + Criar Primeiro Orçamento MS Bespoke
              </button>
            </div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))", gap: 16 }}>
              {quotes.map((q) => {
                const totals = calculateTotals(q.items, q.matrixFee, q.shippingFee, q.discount);
                const isConverted = !!q.convertedOrderId;

                return (
                  <div className="card" key={q.id} style={{ display: "flex", flexDirection: "column", gap: 12, border: isConverted ? "1.5px solid #2A9D8F" : undefined }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <strong style={{ color: "#7A5A1C" }}>{q.quoteNumber}</strong>
                          <span
                            style={{
                              fontSize: 11,
                              padding: "2px 8px",
                              borderRadius: 6,
                              background: isConverted ? "rgba(42, 157, 143, 0.15)" : "rgba(122, 90, 28, 0.1)",
                              color: isConverted ? "#2A9D8F" : "#7A5A1C",
                              fontWeight: 600,
                            }}
                          >
                            {isConverted ? `Pedido #${q.convertedOrderId} ✓` : "Orçamento Aberto"}
                          </span>
                        </div>
                        <h3 style={{ margin: "4px 0 2px 0", fontSize: 16 }}>{q.customerName}</h3>
                        {q.companyName && <p className="muted" style={{ margin: 0, fontSize: 12 }}>🏢 {q.companyName}</p>}
                      </div>

                      <div style={{ textAlign: "right" }}>
                        <span style={{ fontSize: 11, color: "var(--muted)" }}>Total</span>
                        <div style={{ fontSize: 17, fontWeight: 700, color: "#7A5A1C" }}>
                          {brl(totals.total)}
                        </div>
                      </div>
                    </div>

                    <div style={{ fontSize: 12, display: "flex", gap: 12, color: "var(--muted)" }}>
                      <span>🎉 {q.occasionName}</span>
                      {q.dueDate && <span>📅 Entrega: {q.dueDate.split("-").reverse().join("/")}</span>}
                    </div>

                    <div style={{ background: "rgba(0,0,0,0.02)", borderRadius: 6, padding: 8, fontSize: 12 }}>
                      <strong>{q.items.length} item(ns):</strong>
                      {q.items.slice(0, 2).map((it, idx) => (
                        <div key={idx} style={{ color: "var(--text)" }}>
                          • {it.quantity}x {it.description} ({it.technicalFront})
                        </div>
                      ))}
                      {q.items.length > 2 && <span className="muted">+{q.items.length - 2} outro(s)...</span>}
                    </div>

                    <div style={{ display: "flex", gap: 8, marginTop: "auto", paddingTop: 8 }}>
                      <button onClick={() => setPreviewQuote(q)} style={{ flex: 1 }}>
                        Visualizar / Enviar
                      </button>
                      {!isConverted ? (
                        <button
                          className="primary"
                          onClick={() => handleConvertToOrder(q)}
                          style={{ background: "#2A9D8F", borderColor: "#2A9D8F", color: "#fff", flex: 1 }}
                        >
                          Virar Pedido
                        </button>
                      ) : (
                        <button onClick={() => navigate("/pedidos?aba=pedidos")} style={{ flex: 1 }}>
                          Ver Pedido
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MODAL: NOVO ORÇAMENTO */}
      {showNewQuoteModal && (
        <Modal title="Novo Orçamento MS Bespoke" onClose={() => setShowNewQuoteModal(false)}>
          <form onSubmit={handleSaveQuote} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {/* 1. Cliente e Evento */}
            <fieldset style={{ border: "1px solid var(--border)", borderRadius: 8, padding: 12 }}>
              <legend style={{ fontWeight: 700, color: "#7A5A1C" }}>1. Dados do Cliente & Evento</legend>
              <div className="row">
                <div style={{ flex: 1 }}>
                  <label>Cliente Cadastrado</label>
                  <select
                    value={selectedCustomerId}
                    onChange={(e) => {
                      setSelectedCustomerId(e.target.value);
                      const f = customers.find((c) => c.id === Number(e.target.value));
                      if (f) {
                        setManualCustomerName(f.name);
                        setManualPhone(f.phone || "");
                      }
                    }}
                  >
                    <option value="">Novo Cliente (digitar abaixo)</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div style={{ flex: 1 }}>
                  <label>Nome do Cliente *</label>
                  <input
                    value={manualCustomerName}
                    onChange={(e) => setManualCustomerName(e.target.value)}
                    placeholder="Nome completo ou noiva"
                    required
                  />
                </div>
              </div>

              <div className="row">
                <div style={{ flex: 1 }}>
                  <label>Empresa / Razão Social (opcional)</label>
                  <input
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Para B2B ou agências"
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <label>WhatsApp com DDD</label>
                  <input
                    value={manualPhone}
                    onChange={(e) => setManualPhone(e.target.value)}
                    placeholder="11999998888"
                  />
                </div>
              </div>

              <div className="row">
                <div style={{ flex: 1 }}>
                  <label>Ocasião / Tipo de Evento</label>
                  <select value={occasionId} onChange={(e) => setOccasionId(e.target.value)}>
                    <option value="">Selecione...</option>
                    {occasions.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div style={{ flex: 1 }}>
                  <label>Data do Evento</label>
                  <input type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
                </div>
                <div style={{ flex: 1 }}>
                  <label>Data de Entrega Desejada</label>
                  <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
                </div>
              </div>
            </fieldset>

            {/* 2. Itens do Projeto */}
            <fieldset style={{ border: "1px solid var(--border)", borderRadius: 8, padding: 12 }}>
              <legend style={{ fontWeight: 700, color: "#7A5A1C" }}>
                2. Itens do Projeto ({items.length})
              </legend>

              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {items.map((it, idx) => (
                  <div
                    key={it.id}
                    style={{
                      background: "rgba(0,0,0,0.02)",
                      border: "1px solid var(--border)",
                      borderRadius: 8,
                      padding: 10,
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <strong>Item #{idx + 1}</strong>
                      {items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeItem(it.id)}
                          style={{ color: "#E76F51", background: "none", border: "none", cursor: "pointer" }}
                        >
                          ✕ Remover
                        </button>
                      )}
                    </div>

                    <div className="row">
                      {products.length > 0 && (
                        <div style={{ flex: 1 }}>
                          <label>Puxar de Produto Cadastrado</label>
                          <select
                            value={it.productId ?? ""}
                            onChange={(e) => handleSelectProduct(idx, e.target.value)}
                          >
                            <option value="">Personalizado (livre)</option>
                            {products.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} ({brl(p.price)})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                      <div style={{ flex: 2 }}>
                        <label>Descrição do Item *</label>
                        <input
                          value={it.description}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, description: e.target.value } : item)),
                            )
                          }
                          required
                        />
                      </div>
                    </div>

                    <div className="row">
                      <div style={{ flex: 1 }}>
                        <label>Frente Técnica</label>
                        <select
                          value={it.technicalFront}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, technicalFront: e.target.value } : item,
                              ),
                            )
                          }
                        >
                          {TECHNICAL_FRONTS.map((tf) => (
                            <option key={tf} value={tf}>
                              {tf}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div style={{ flex: 2 }}>
                        <label>Material & Acabamento Fino</label>
                        <input
                          value={it.material}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, material: e.target.value } : item)),
                            )
                          }
                          placeholder="Ex: Linho cru com forro impermeável e bordado ouro velho"
                        />
                      </div>
                    </div>

                    <div className="row">
                      <div style={{ flex: 1 }}>
                        <label>Quantidade (un)</label>
                        <input
                          type="number"
                          min="1"
                          value={it.quantity}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, quantity: Math.max(1, parseInt(e.target.value) || 1) } : item,
                              ),
                            )
                          }
                          required
                        />
                      </div>
                      <div style={{ flex: 1 }}>
                        <label>Valor Unitário (R$)</label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={it.unitPrice}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, unitPrice: parseFloat(e.target.value) || 0 } : item,
                              ),
                            )
                          }
                          required
                        />
                      </div>
                      <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "flex-end" }}>
                        <span style={{ fontSize: 13, fontWeight: 700 }}>
                          Subtotal: {brl((it.quantity || 0) * (it.unitPrice || 0))}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}

                <button type="button" onClick={addItem}>
                  + Adicionar Outro Item
                </button>
              </div>
            </fieldset>

            {/* 3. Taxas & Prazos */}
            <fieldset style={{ border: "1px solid var(--border)", borderRadius: 8, padding: 12 }}>
              <legend style={{ fontWeight: 700, color: "#7A5A1C" }}>3. Taxas, Descontos & Prazos</legend>
              <div className="row">
                <div style={{ flex: 1 }}>
                  <label>Taxa de Matriz/Bordado (R$)</label>
                  <input value={matrixFee} onChange={(e) => setMatrixFee(e.target.value)} />
                </div>
                <div style={{ flex: 1 }}>
                  <label>Frete / Entrega (R$)</label>
                  <input value={shippingFee} onChange={(e) => setShippingFee(e.target.value)} />
                </div>
                <div style={{ flex: 1 }}>
                  <label>Desconto (R$)</label>
                  <input value={discount} onChange={(e) => setDiscount(e.target.value)} />
                </div>
              </div>

              <div className="row">
                <div style={{ flex: 1 }}>
                  <label>Prazo de Confecção</label>
                  <input value={productionDays} onChange={(e) => setProductionDays(e.target.value)} />
                </div>
                <div style={{ flex: 1 }}>
                  <label>Validade da Proposta</label>
                  <input value={validityDays} onChange={(e) => setValidityDays(e.target.value)} />
                </div>
              </div>

              <div className="row">
                <div style={{ flex: 1 }}>
                  <label>Condições de Pagamento</label>
                  <input value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} />
                </div>
              </div>

              {/* Totalizador */}
              {(() => {
                const totals = calculateTotals(items, num(matrixFee), num(shippingFee), num(discount));
                return (
                  <div
                    style={{
                      background: "rgba(122, 90, 28, 0.08)",
                      border: "1px solid rgba(122, 90, 28, 0.2)",
                      borderRadius: 8,
                      padding: 12,
                      marginTop: 10,
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 13 }}>Sinal 50%: <strong>{brl(totals.signal50)}</strong></div>
                      <div style={{ fontSize: 13 }}>Saldo Entrega 50%: <strong>{brl(totals.balance50)}</strong></div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <span style={{ fontSize: 12, color: "var(--muted)" }}>TOTAL DA PROPOSTA</span>
                      <div style={{ fontSize: 20, fontWeight: 800, color: "#7A5A1C" }}>
                        {brl(totals.total)}
                      </div>
                    </div>
                  </div>
                );
              })()}
            </fieldset>

            <div className="actions" style={{ justifyContent: "flex-end" }}>
              <button type="button" onClick={() => setShowNewQuoteModal(false)}>
                Cancelar
              </button>
              <button className="primary" type="submit">
                Salvar & Gerar Proposta
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* MODAL: PREVIEW DA PROPOSTA COMERCIAL */}
      {previewQuote && (
        <Modal
          title={`Proposta Comercial: ${previewQuote.quoteNumber}`}
          onClose={() => setPreviewQuote(null)}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {/* Visual Doc Preview */}
            <div
              style={{
                background: "#FAF7F2",
                border: "1px solid #E5DCCF",
                borderRadius: 12,
                padding: 20,
                color: "#2C2523",
                fontFamily: "inherit",
              }}
            >
              <div style={{ textAlign: "center", borderBottom: "1px solid #E5DCCF", paddingBottom: 14 }}>
                <div style={{ display: "inline-block", background: "#F2DCBB", color: "#7A5A1C", padding: "4px 12px", borderRadius: 8, fontSize: 14, fontWeight: 800, letterSpacing: 2 }}>
                  MS BESPOKE
                </div>
                <div style={{ fontSize: 11, color: "#8C7B75", letterSpacing: 1, marginTop: 4 }}>
                  AUTENTICIDADE • PERSONALIZAÇÃO • SIGNIFICADO
                </div>
                <h2 style={{ fontSize: 18, margin: "8px 0 0 0" }}>PROPOSTA DE PROJETO SOB MEDIDA</h2>
                <div style={{ fontSize: 13, color: "#7A5A1C", fontWeight: 700 }}>{previewQuote.quoteNumber}</div>
              </div>

              <div style={{ padding: "14px 0", borderBottom: "1px solid #E5DCCF", fontSize: 13, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <div><strong>Cliente:</strong> {previewQuote.customerName} {previewQuote.companyName ? `(${previewQuote.companyName})` : ""}</div>
                <div><strong>Ocasião:</strong> {previewQuote.occasionName}</div>
                <div><strong>Data do Evento:</strong> {previewQuote.eventDate ? previewQuote.eventDate.split("-").reverse().join("/") : "A definir"}</div>
                <div><strong>Entrega Desejada:</strong> {previewQuote.dueDate ? previewQuote.dueDate.split("-").reverse().join("/") : "A combinar"}</div>
              </div>

              <div style={{ padding: "14px 0", borderBottom: "1px solid #E5DCCF" }}>
                <strong style={{ fontSize: 12, letterSpacing: 1, color: "#7A5A1C" }}>ESCOPO TÉCNICO & ITENS</strong>
                <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 8 }}>
                  {previewQuote.items.map((it, idx) => (
                    <div key={idx} style={{ background: "#fff", border: "1px solid #E5DCCF", borderRadius: 6, padding: 10, fontSize: 13 }}>
                      <div style={{ fontWeight: 700 }}>{idx + 1}. {it.description}</div>
                      <div style={{ fontSize: 12, color: "#7A5A1C" }}>Frente Técnica: {it.technicalFront}</div>
                      <div style={{ fontSize: 12, color: "#555" }}>Acabamento: {it.material}</div>
                      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4, fontWeight: 600 }}>
                        <span>{it.quantity} un. x {brl(it.unitPrice)}</span>
                        <span>{brl(it.quantity * it.unitPrice)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Totais */}
              {(() => {
                const totals = calculateTotals(previewQuote.items, previewQuote.matrixFee, previewQuote.shippingFee, previewQuote.discount);
                return (
                  <div style={{ padding: "14px 0", borderBottom: "1px solid #E5DCCF", fontSize: 13 }}>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span>Subtotal Itens:</span>
                      <strong>{brl(totals.subtotal)}</strong>
                    </div>
                    {previewQuote.matrixFee > 0 && (
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span>Taxa de Matriz:</span>
                        <span>{brl(previewQuote.matrixFee)}</span>
                      </div>
                    )}
                    {previewQuote.shippingFee > 0 && (
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span>Frete/Entrega:</span>
                        <span>{brl(previewQuote.shippingFee)}</span>
                      </div>
                    )}
                    {previewQuote.discount > 0 && (
                      <div style={{ display: "flex", justifyContent: "space-between", color: "#E76F51" }}>
                        <span>Desconto Especial:</span>
                        <span>- {brl(previewQuote.discount)}</span>
                      </div>
                    )}
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 16, fontWeight: 800, color: "#7A5A1C", marginTop: 8, paddingTop: 8, borderTop: "1px dashed #E5DCCF" }}>
                      <span>INVESTIMENTO TOTAL:</span>
                      <span>{brl(totals.total)}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginTop: 4 }}>
                      <span>Sinal 50% na Aprovação:</span>
                      <strong>{brl(totals.signal50)}</strong>
                    </div>
                  </div>
                );
              })()}

              <div style={{ fontSize: 11, color: "#777", marginTop: 10, lineHeight: 1.5 }}>
                • Prazo de confecção: {previewQuote.productionDays}<br />
                • Validade da proposta: {previewQuote.validityDays}<br />
                • Condições: {previewQuote.paymentTerms}
              </div>
            </div>

            {/* Actions */}
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button onClick={() => copyText(formatProposalText(previewQuote), "prop")} style={{ flex: 1 }}>
                {copiedId === "prop" ? "✓ Proposta Copiada!" : "Copiar Texto Formatado"}
              </button>
              <button
                className="primary"
                onClick={() => openWhatsApp(formatProposalText(previewQuote), previewQuote.customerPhone)}
                style={{ background: "#25D366", borderColor: "#25D366", color: "#fff", flex: 1 }}
              >
                Enviar no WhatsApp
              </button>

              {!previewQuote.convertedOrderId ? (
                <button
                  className="primary"
                  onClick={() => handleConvertToOrder(previewQuote)}
                  style={{ background: "#2A9D8F", borderColor: "#2A9D8F", color: "#fff", flex: 1 }}
                >
                  Virar Pedido Oficial
                </button>
              ) : (
                <button onClick={() => navigate("/pedidos?aba=pedidos")} style={{ flex: 1 }}>
                  Ver Pedido #{previewQuote.convertedOrderId}
                </button>
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
