import { useSearchParams } from "react-router-dom";
import MarketingTools from "./Marketing";
import Orders from "./Orders";

/** Menu "Orçamentos e Pedidos": uma aba para cada. */
export default function OrdersHub() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("aba") === "pedidos" ? "pedidos" : "orcamentos";

  return (
    <>
      <div className="tabs">
        <button className={tab === "orcamentos" ? "on" : ""} onClick={() => setParams({ aba: "orcamentos" })}>Orçamentos</button>
        <button className={tab === "pedidos" ? "on" : ""} onClick={() => setParams({ aba: "pedidos" })}>Pedidos</button>
      </div>
      {tab === "orcamentos" ? <MarketingTools view="quotes" /> : <Orders />}
    </>
  );
}
