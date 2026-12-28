import { createClient } from "npm:@supabase/supabase-js@2";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
});
const date = (s: string) => {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(s)) return NaN;
  const ms = Date.parse(s + "T00:00:00Z");
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === s ? ms : NaN;
};
const amount = (n: unknown) => {
  const value = Number(n);
  if (!Number.isFinite(value)) throw Error("Invalid amount");
  return Math.round(value * 100);
};
const hash = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
const matches = async (a: string, b: string) => {
  const [x,y] = await Promise.all([hash(a),hash(b)]);
  return x.reduce((diff,v,i) => diff | (v ^ y[i]), 0) === 0;
};

Deno.serve(async (req: Request) => {
  if (req.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  const secret = Deno.env.get("CIRCULO_BUFFET_AGENT_KEY");
  const key = req.headers.get("x-api-key") || "";
  if (!secret || !key || key.length > 256 || !await matches(key, secret)) return json({ error: "unauthorized" }, 401);
  try {
    const q = new URL(req.url).searchParams;
    const resource = q.get("recurso") || "resumen";
    if (!["resumen", "inventario", "ventas", "caja"].includes(resource)) return json({ error: "invalid_resource" }, 400);
    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    if (!url || !anon) return json({ error: "source_unavailable" }, 503);
    const db = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
    const business = "Círculo Sport Buffet";
    const rows = async (table: string, columns: string, start?: string, end?: string) => {
      const result: any[] = [];
      for (let offset = 0; offset < 50000; offset += 500) {
        let query = db.from(table).select(columns).order("id").range(offset, offset + 499);
        if (start && end) query = query.gte("created_at", start).lt("created_at", end);
        const { data, error } = await query;
        if (error || !data) throw Error("Read failed");
        result.push(...data);
        if (data.length < 500) return result;
      }
      throw Error("Result limit exceeded");
    };
    if (resource === "inventario") {
      const data = await rows("products", "name,category,stock,min_stock,price,active");
      return json({ negocio: business, recurso: resource, productos: data.filter(x => x.active).map(({active,...x}) => x) });
    }
    const from = q.get("desde") || q.get("dia") || "";
    const to = q.get("hasta") || from;
    const a = date(from), b = date(to);
    if (!Number.isFinite(a) || !Number.isFinite(b) || b < a || b - a > 30 * 86400000) {
      return json({ error: "Use dia=YYYY-MM-DD o desde/hasta; maximo 31 dias inclusive" }, 400);
    }
    const start = new Date(a + 3 * 3600000).toISOString();
    const end = new Date(b + 27 * 3600000).toISOString();
    const out: Record<string, unknown> = { negocio: business, recurso: resource, desde: from, hasta: to, moneda: "ARS", zona: "America/Argentina/Buenos_Aires" };
    if (resource === "ventas" || resource === "resumen") {
      const sales = await rows("sales", "created_at,total,sale_number", start, end);
      const summarize = (list: any[]) => ({ cantidad: list.length, total_ars: list.reduce((s,x)=>s+amount(x.total),0)/100 });
      out.ventas = { ...summarize(sales), mesas: summarize(sales.filter(x=>String(x.sale_number).startsWith("M-"))), kiosco: summarize(sales.filter(x=>!String(x.sale_number).startsWith("M-"))) };
    }
    if (resource === "caja" || resource === "resumen") {
      const cash = await rows("cash_transactions", "created_at,type,category,amount,payment_method", start, end);
      const sums: Record<string,{ ingresos: number; egresos: number }> = {};
      let ingresos = 0, egresos = 0;
      for (const x of cash) {
        const method = String(x.payment_method || "sin_metodo").toLowerCase();
        const totals = sums[method] ||= { ingresos: 0, egresos: 0 };
        if (x.type === "income") { ingresos += amount(x.amount); totals.ingresos += amount(x.amount); }
        else if (x.type === "expense") { egresos += amount(x.amount); totals.egresos += amount(x.amount); }
      }
      out.caja = { ingresos_ars: ingresos/100, egresos_ars: egresos/100, neto_ars: (ingresos-egresos)/100, por_metodo: Object.fromEntries(Object.entries(sums).map(([k,v])=>[k,{ingresos_ars:v.ingresos/100,egresos_ars:v.egresos/100}])) };
    }
    return json(out);
  } catch { return json({ error: "source_unavailable" }, 503); }
});

// Deployment revision: 2026-12-28.
// deploy revision
