import Link from "next/link";
import {
  facturasPorCobrar, movimientosSocios, proveedoresPorPagar, resumenMes, totalPor, type FinanzasData,
} from "@/lib/finanzas";

const eur = (n: number) => n.toLocaleString("it-IT", { style: "currency", currency: "EUR" });
const dmy = (iso: string | null) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "—");
const NOMBRE_MES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const mesTexto = (m: string) => `${NOMBRE_MES[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;

const th: React.CSSProperties = { textAlign: "left", padding: "6px 8px", borderBottom: "1px solid var(--line)", whiteSpace: "nowrap" };
const thR: React.CSSProperties = { ...th, textAlign: "right" };
const td: React.CSSProperties = { padding: "6px 8px", borderBottom: "1px solid var(--line)" };
const tdR: React.CSSProperties = { ...td, textAlign: "right", whiteSpace: "nowrap" };
const MAX_FILAS = 60;

function Cifra({ label, valor, nota }: { label: string; valor: string; nota?: string }) {
  return (
    <div className="card" style={{ display: "grid", gap: 4 }}>
      <span className="muted">{label}</span>
      <strong style={{ fontSize: 22 }}>{valor}</strong>
      {nota && <span className="muted" style={{ fontSize: 12 }}>{nota}</span>}
    </div>
  );
}

// Módulos de Gamonal Trasporti SRL leídos de Gamonal Finanzas (solo lectura). Sin planilla ni RRHH.
export default function FinanzasData({ data, mes, meses }: { data: FinanzasData; mes: string; meses: string[] }) {
  const r = resumenMes(data.movimientos, mes);
  const gastosMes = data.movimientos.filter((m) => m.f.startsWith(mes) && m.a < 0 && !/socio/i.test(m.cat)).sort((a, b) => b.f.localeCompare(a.f));
  const porCobrar = facturasPorCobrar(data.facturas);
  const porPagar = proveedoresPorPagar(data.proveedores);
  const socios = movimientosSocios(data.movimientos);
  const totCobrar = porCobrar.reduce((s, f) => s + f.pend, 0);
  const vencido = porCobrar.filter((f) => (f.dias_venc ?? -1) > 0).reduce((s, f) => s + f.pend, 0);
  const totPagar = porPagar.reduce((s, p) => s + p.pend, 0);

  return (
    <>
      <section style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }} aria-label="Mes">
        <span className="muted">Mes:</span>
        {meses.slice(-8).map((m) => (
          <Link key={m} href={`/modulos/facturacion?mes=${m}`} className={m === mes ? "btn" : "btn ghost"} aria-current={m === mes ? "page" : undefined}>
            {mesTexto(m)}
          </Link>
        ))}
      </section>

      <section style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
        <Cifra label="Saldo en el banco" valor={eur(data.meta.saldo_final)} nota={`${data.meta.cuenta} · al ${dmy(data.meta.hasta)}`} />
        <Cifra label={`Entradas de ${mesTexto(mes)}`} valor={eur(r.entradas)} nota={`De ellas, cobros de clientes: ${eur(r.cobros)}`} />
        <Cifra label={`Gastos de ${mesTexto(mes)}`} valor={eur(r.salidas)} nota={`Neto del mes: ${eur(r.neto)}`} />
        <Cifra label="Clientes por cobrar" valor={eur(totCobrar)} nota={`Vencido: ${eur(vencido)}`} />
        <Cifra label="Proveedores por pagar" valor={eur(totPagar)} nota={`${porPagar.length} facturas`} />
      </section>

      <section className="card" style={{ overflowX: "auto" }}>
        <h2 style={{ marginTop: 0, fontSize: 16 }}>Gastos de {mesTexto(mes)} por categoría</h2>
        {r.porCategoria.length === 0 ? <p className="muted" style={{ margin: 0 }}>No hay gastos este mes.</p> : (
          <table style={{ borderCollapse: "collapse", width: "100%" }}>
            <thead><tr><th style={th}>Categoría</th><th style={thR}>Movimientos</th><th style={thR}>Total</th></tr></thead>
            <tbody>
              {r.porCategoria.map((c) => (
                <tr key={c.cat}><td style={td}>{c.cat}</td><td style={tdR}>{c.n}</td><td style={tdR}>{eur(c.total)}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="card" style={{ overflowX: "auto" }}>
        <h2 style={{ marginTop: 0, fontSize: 16 }}>Gastos del mes ({gastosMes.length})</h2>
        <p className="muted" style={{ marginTop: 0 }}>Los sueldos salen solo con el importe, sin nombre.</p>
        {gastosMes.length === 0 ? <p className="muted" style={{ margin: 0 }}>Sin movimientos.</p> : (
          <table style={{ borderCollapse: "collapse", width: "100%" }}>
            <thead><tr><th style={th}>Fecha</th><th style={th}>Categoría</th><th style={th}>A quién</th><th style={thR}>Importe</th></tr></thead>
            <tbody>
              {gastosMes.slice(0, MAX_FILAS).map((m) => (
                <tr key={String(m.id)}><td style={td}>{dmy(m.f)}</td><td style={td}>{m.cat}</td><td style={td}>{m.cp || "—"}</td><td style={tdR}>{eur(-m.a)}</td></tr>
              ))}
            </tbody>
          </table>
        )}
        {gastosMes.length > MAX_FILAS && <p className="muted" style={{ marginBottom: 0 }}>Se muestran los {MAX_FILAS} más recientes. El detalle completo está en Gamonal Finanzas.</p>}
      </section>

      <section className="card" style={{ overflowX: "auto" }}>
        <h2 style={{ marginTop: 0, fontSize: 16 }}>Clientes: facturas por cobrar ({porCobrar.length})</h2>
        <p className="muted" style={{ marginTop: 0 }}>
          {totalPor(porCobrar, (f) => f.cliente, (f) => f.pend).map((c) => `${c.nombre}: ${eur(c.total)}`).join(" · ") || "Todo cobrado."}
        </p>
        {porCobrar.length > 0 && (
          <table style={{ borderCollapse: "collapse", width: "100%" }}>
            <thead><tr><th style={th}>Factura</th><th style={th}>Cliente</th><th style={th}>Mes del servicio</th><th style={th}>Vence</th><th style={thR}>Total</th><th style={thR}>Pendiente</th><th style={th}>Estado</th></tr></thead>
            <tbody>
              {porCobrar.map((f) => (
                <tr key={`${f.cliente}-${f.num}`}>
                  <td style={td}>{f.num}</td><td style={td}>{f.cliente}</td><td style={td}>{mesTexto(f.mes)}</td>
                  <td style={td}>{dmy(f.vence)}{(f.dias_venc ?? -1) > 0 ? <span className="err"> · vencida {f.dias_venc} d</span> : null}</td>
                  <td style={tdR}>{eur(f.tot)}</td><td style={tdR}>{eur(f.pend)}</td><td style={td}>{f.estado}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="card" style={{ overflowX: "auto" }}>
        <h2 style={{ marginTop: 0, fontSize: 16 }}>Proveedores: facturas por pagar ({porPagar.length})</h2>
        {porPagar.length === 0 ? <p className="muted" style={{ margin: 0 }}>No hay facturas pendientes.</p> : (
          <table style={{ borderCollapse: "collapse", width: "100%" }}>
            <thead><tr><th style={th}>Proveedor</th><th style={thR}>Facturas</th><th style={thR}>Pendiente</th></tr></thead>
            <tbody>
              {totalPor(porPagar, (p) => p.prov, (p) => p.pend).slice(0, MAX_FILAS).map((p) => (
                <tr key={p.nombre}><td style={td}>{p.nombre}</td><td style={tdR}>{p.n}</td><td style={tdR}>{eur(p.total)}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="card" style={{ overflowX: "auto" }}>
        <h2 style={{ marginTop: 0, fontSize: 16 }}>Socios ({socios.length})</h2>
        {socios.length === 0 ? <p className="muted" style={{ margin: 0 }}>Sin movimientos de socios.</p> : (
          <table style={{ borderCollapse: "collapse", width: "100%" }}>
            <thead><tr><th style={th}>Fecha</th><th style={th}>Tipo</th><th style={th}>Quién</th><th style={thR}>Importe</th></tr></thead>
            <tbody>
              {socios.map((m) => (
                <tr key={String(m.id)}><td style={td}>{dmy(m.f)}</td><td style={td}>{m.cat}</td><td style={td}>{m.cp || "—"}</td><td style={tdR}>{eur(m.a)}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <p className="muted" style={{ margin: 0 }}>
        Fuente: Gamonal Finanzas (solo lectura). Banco hasta el {dmy(data.meta.hasta)} · facturas hasta el {dmy(data.meta.facturas_hasta)} · leído {new Date(data.generatedAt).toLocaleString("it-IT", { timeZone: "Europe/Rome" })}.
      </p>
    </>
  );
}
