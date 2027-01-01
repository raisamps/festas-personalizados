import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, NavLink, Navigate, Route, Routes } from "react-router-dom";
import { get, getToken, post, setToken } from "./api";
import { ErrorBox } from "./ui";
import Dashboard from "./pages/Dashboard";
import OrdersHub from "./pages/OrdersHub";
import Products from "./pages/Products";
import Stock from "./pages/Stock";
import Finance from "./pages/Finance";
import CalendarPage from "./pages/Calendar";
import Registers from "./pages/Registers";
import MarketingPage from "./pages/MarketingPage";
import Loja from "./pages/Loja";
import "./styles.css";

interface Status { needsSetup: boolean; businessName: string }

function Login({ status, onDone }: { status: Status; onDone: () => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      const r = await post<{ token: string }>(status.needsSetup ? "/auth/register" : "/auth/login", { name, email, password });
      setToken(r.token);
      onDone();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <form className="card login" onSubmit={submit}>
      <img className="login-logo" src="/logo-emblema.png" alt={status.businessName} />
      <p className="muted">{status.needsSetup ? "Crie o primeiro acesso." : "Entre para continuar."}</p>
      <ErrorBox message={error} />
      {status.needsSetup && (
        <div className="row"><div><label>Nome</label><input value={name} onChange={(e) => setName(e.target.value)} required /></div></div>
      )}
      <div className="row"><div><label>E-mail</label><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div></div>
      <div className="row"><div><label>Senha</label><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} /></div></div>
      <div className="actions"><button className="primary">{status.needsSetup ? "Criar acesso" : "Entrar"}</button></div>
    </form>
  );
}

function Shell({ name, onLogout }: { name: string; onLogout: () => void }) {
  const links: [string, string][] = [
    ["/", "Início"],
    ["/marketing", "Marketing"],
    ["/pedidos", "Orçamentos e Pedidos"],
    ["/calendario", "Calendário"],
    ["/produtos", "Produtos e ficha técnica"],
    ["/estoque", "Estoque"],
    ["/financeiro", "Financeiro"],
    ["/cadastros", "Cadastros"],
  ];
  return (
    <div className="layout">
      <nav className="side">
        <div className="brand"><img src="/logo-emblema-noturno.png" alt={name} /></div>
        {links.map(([to, label]) => (
          <NavLink key={to} to={to} end={to === "/"} className={({ isActive }) => (isActive ? "active" : "")}>{label}</NavLink>
        ))}
        <a href="/loja" target="_blank" rel="noreferrer">Ver vitrine ↗</a>
        <div className="sp" />
        <button onClick={onLogout}>Sair</button>
      </nav>
      <main className="main">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/marketing" element={<MarketingPage />} />
          <Route path="/pedidos" element={<OrdersHub />} />
          <Route path="/calendario" element={<CalendarPage />} />
          <Route path="/produtos" element={<Products />} />
          <Route path="/estoque" element={<Stock />} />
          <Route path="/financeiro" element={<Finance />} />
          <Route path="/cadastros" element={<Registers />} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </main>
    </div>
  );
}

function App() {
  const [status, setStatus] = useState<Status | null>(null);
  const [logged, setLogged] = useState(!!getToken());

  useEffect(() => {
    get<Status>("/auth/status").then((s) => {
      setStatus(s);
      document.title = s.businessName;
    });
  }, [logged]);

  if (!status) return null;
  if (!logged) return <Login status={status} onDone={() => setLogged(true)} />;
  return <Shell name={status.businessName} onLogout={() => { setToken(null); setLogged(false); }} />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/loja" element={<Loja />} />
        <Route path="*" element={<App />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
