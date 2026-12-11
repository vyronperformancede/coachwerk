// Minimaler Ersatz für den supabase-js-Client über die Supabase-Management-API (SQL), für Umgebungen,
// in denen nur api.supabase.com erreichbar ist. Unterstützt genau die Aufrufe der Demo-Skripte.
// Mit uid werden Abfragen als Rolle "authenticated" mit diesem auth.uid() ausgeführt (RLS greift).
const lit = (v) => {
  if (v === null || v === undefined) return "null";
  if (typeof v === "boolean" || typeof v === "number") return String(v);
  if (Array.isArray(v)) return v.every((x) => typeof x === "string") ? `array[${v.map(lit).join(",")}]::text[]` : `${lit(JSON.stringify(v))}::jsonb`;
  if (typeof v === "object") return `${lit(JSON.stringify(v))}::jsonb`;
  return `'${String(v).replace(/'/g, "''")}'`;
};
const ident = (c) => { if (!/^[a-z_][a-z0-9_]*$/.test(c)) throw new Error(`Ungültiger Bezeichner ${c}`); return `"${c}"`; };

export function mgmtSql(ref, token) {
  return async function sql(query) {
    for (let attempt = 0; ; attempt++) {
      const r = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
        method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ query }) });
      if ((r.status === 429 || r.status >= 500) && attempt < 6) { await new Promise((s) => setTimeout(s, 2000 * (attempt + 1))); continue; }
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.message ?? JSON.stringify(j));
      return j;
    }
  };
}

class Query {
  constructor(table, run) { this.t = table; this.run = run; this.op = "select"; this.cols = "*"; this.filters = []; this.orderBy = ""; this.one = false; }
  select(cols = "*") { if (this.op === "select") this.cols = cols; return this; }
  insert(rows) { this.op = "insert"; this.rows = Array.isArray(rows) ? rows : [rows]; return this; }
  upsert(rows) { this.op = "upsert"; this.rows = Array.isArray(rows) ? rows : [rows]; return this; }
  update(values) { this.op = "update"; this.values = values; return this; }
  delete() { this.op = "delete"; return this; }
  eq(c, v) { this.filters.push(`x.${ident(c)} = ${lit(v)}`); return this; }
  neq(c, v) { this.filters.push(`x.${ident(c)} is distinct from ${lit(v)}`); return this; }
  is(c, v) { this.filters.push(`x.${ident(c)} is ${v === null ? "null" : lit(v)}`); return this; }
  in(c, vs) { this.filters.push(vs.length ? `x.${ident(c)} in (${vs.map(lit).join(",")})` : "false"); return this; }
  order(c, o = {}) { this.orderBy = ` order by x.${ident(c)} ${o.ascending === false ? "desc" : "asc"}`; return this; }
  single() { this.one = true; return this; }
  toSql() {
    const T = `public.${ident(this.t)}`; const where = this.filters.length ? ` where ${this.filters.join(" and ")}` : "";
    if (this.op === "select") {
      const cols = this.cols === "*" ? "x.*" : this.cols.split(",").map((c) => `x.${ident(c.trim())}`).join(", ");
      return `select ${cols} from ${T} x${where}${this.orderBy}`;
    }
    if (this.op === "insert" || this.op === "upsert") {
      // Zeilen mit gleichen Spalten gemeinsam einfügen; fehlende Spalten behalten so ihren Default
      const groups = new Map();
      for (const r of this.rows) { const sig = Object.keys(r).sort().join(","); groups.set(sig, [...(groups.get(sig) ?? []), r]); }
      return [...groups.values()].map((rows) => {
        const keys = Object.keys(rows[0]).map(ident);
        let q = `insert into ${T} (${keys.join(",")}) select ${keys.join(",")} from jsonb_populate_recordset(null::${T}, ${lit(JSON.stringify(rows))}::jsonb)`;
        if (this.op === "upsert") q += ` on conflict on constraint ${ident(`${this.t}_pkey`)} do update set ${keys.map((k) => `${k} = excluded.${k}`).join(", ")}`;
        return q;
      }).join(";\n");
    }
    if (this.op === "update") {
      const keys = Object.keys(this.values).map(ident);
      return `update ${T} x set ${keys.map((k) => `${k} = r.${k}`).join(", ")} from jsonb_populate_record(null::${T}, ${lit(JSON.stringify(this.values))}::jsonb) r${where}`;
    }
    return `delete from ${T} x${where}`;
  }
  async exec() {
    const res = await this.run(this.toSql());
    if (res.error) return res;
    if (this.one) return res.data.length === 1 ? { data: res.data[0], error: null } : { data: null, error: { message: `erwartet 1 Zeile, erhalten ${res.data.length}` } };
    return res;
  }
  then(ok, err) { return this.exec().then(ok, err); }
}

export function sqlClient(sql, uid = null) {
  const claims = uid ? `set local role authenticated; select set_config('request.jwt.claims', ${lit(JSON.stringify({ sub: uid, role: "authenticated", aal: "aal1" }))}, true); ` : `select set_config('request.jwt.claims', '{"role":"service_role"}', true); `;
  const run = async (q) => { try { return { data: await sql(claims + q), error: null }; } catch (e) { return { data: null, error: { message: e.message } }; } };
  return {
    from: (t) => new Query(t, run),
    rpc: async (fn, args = {}) => {
      const res = await run(`select (public.${ident(fn)}(${Object.entries(args).map(([k, v]) => `${ident(k)} => ${lit(v)}`).join(", ")}))::text as r`);
      if (res.error) return res;
      const r = res.data[0]?.r ?? null;
      let data = r; if (r && /^[[{"]/.test(r)) { try { data = JSON.parse(r); } catch { /* Text */ } }
      return { data, error: null };
    },
    sql: run,
  };
}
export { lit };
