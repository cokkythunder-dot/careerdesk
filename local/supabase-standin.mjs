// Local development and tests only. A small stand-in for the hosted Supabase services
// (sign-in, data API, storage) in front of a real Postgres. It is NOT Supabase and never deployed.
import http from "node:http";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const PORT = Number(process.env.STANDIN_PORT ?? 54321);
const URL_ = `http://127.0.0.1:${PORT}`;
export const ANON = "local-anon-key", SERVICE = "local-service-key";
const SECRET = "local-jwt-secret";
const sql = postgres(process.env.LOCAL_DB ?? "postgresql://postgres@127.0.0.1:54329/careerdesk", { max: 20, onnotice() {} });
const files = new Map(); // path -> { body, type, created_at, id }
const refresh = new Map();
const b64 = (x) => Buffer.from(x).toString("base64url");
const sign = (p) => { const h = `${b64('{"alg":"HS256","typ":"JWT"}')}.${b64(JSON.stringify(p))}`;
  return `${h}.${crypto.createHmac("sha256", SECRET).update(h).digest("base64url")}`; };
const verify = (t) => { try { const [a, b, c] = t.split(".");
  if (crypto.createHmac("sha256", SECRET).update(`${a}.${b}`).digest("base64url") !== c) return null;
  const p = JSON.parse(Buffer.from(b, "base64url")); return p.exp > Date.now() / 1000 ? p : null; } catch { return null; } };
const ttl = Number(process.env.STANDIN_TTL ?? 3600);

class E extends Error { constructor(status, body) { super(body.message ?? body.msg); this.status = status; this.body = body; } }
const person = (u) => ({ id: u.id, aud: "authenticated", role: "authenticated", email: u.email, app_metadata: {}, user_metadata: u.raw_user_meta_data ?? {}, created_at: u.created_at });
const session = (u) => { const r = crypto.randomUUID(); refresh.set(r, u.id); const exp = Math.floor(Date.now() / 1000) + ttl;
  return { access_token: sign({ sub: u.id, role: "authenticated", aud: "authenticated", exp, email: u.email, session_id: r }), token_type: "bearer", expires_in: ttl, expires_at: exp, refresh_token: r, user: person(u) }; };

async function addUser({ email, password, data, user_metadata }) {
  email = String(email ?? "").toLowerCase().trim();
  if (!/^[^\s@]+@[^\s@]+$/.test(email)) throw new E(400, { code: 400, error_code: "validation_failed", msg: "Unable to validate email address: invalid format" });
  if (String(password ?? "").length < 8) throw new E(422, { code: 422, error_code: "weak_password", msg: "Password should be at least 8 characters." });
  if ((await sql`select 1 from auth.users where email = ${email}`).length) throw new E(422, { code: 422, error_code: "user_already_exists", msg: "User already registered" });
  try { return (await sql`insert into auth.users (id, email, encrypted_password, raw_user_meta_data, email_confirmed_at)
      values (${crypto.randomUUID()}, ${email}, crypt(${password}, gen_salt('bf', 6)), ${sql.json(data ?? user_metadata ?? {})}, now()) returning *`)[0];
  } catch { throw new E(500, { code: 500, error_code: "unexpected_failure", msg: "Database error saving new user" }); }
}

const signedIn = async (u) => { await sql`update auth.users set last_sign_in_at = now() where id = ${u.id}`; return session(u); };

async function auth(m, p, url, body, token) {
  if (p === "/health") return { name: "GoTrue", description: "local stand-in" };
  if (p === "/signup" && m === "POST") return signedIn(await addUser(body));
  if (p === "/token") {
    if (url.searchParams.get("grant_type") === "password") {
      const [u] = await sql`select * from auth.users where email = ${String(body.email).toLowerCase()} and encrypted_password = crypt(${String(body.password)}, encrypted_password)`;
      if (!u) throw new E(400, { code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" });
      return signedIn(u);
    }
    const id = refresh.get(body.refresh_token);
    if (!id) throw new E(400, { code: 400, error_code: "refresh_token_not_found", msg: "Invalid Refresh Token" });
    return session((await sql`select * from auth.users where id = ${id}`)[0]);
  }
  if (p === "/admin/users" && m === "POST") { if (token !== SERVICE) throw new E(401, { msg: "no" }); return person(await addUser(body)); }
  const claims = verify(token);
  if (!claims) throw new E(403, { code: 403, error_code: "bad_jwt", msg: "invalid JWT" });
  if (p === "/user") return person((await sql`select * from auth.users where id = ${claims.sub}`)[0]);
  if (p === "/logout") { refresh.delete(claims.session_id); return null; }
  throw new E(404, { msg: "not found" });
}

const ident = (s) => { if (!/^[a-z_0-9]+$/.test(s)) throw new E(400, { message: "bad name" }); return `"${s}"`; };
async function rest(m, p, url, body, token, prefer) {
  const claims = token === SERVICE ? { role: "service_role" } : verify(token) ?? { role: "anon" };
  if (token && token !== SERVICE && token !== ANON && claims.role === "anon") throw new E(401, { code: "PGRST301", message: "JWT invalid" });
  try {
    return await sql.begin(async (tx) => {
      await tx`select set_config('role', ${claims.role}, true), set_config('request.jwt.claims', ${JSON.stringify(claims)}, true)`;
      if (p.startsWith("/rpc/")) {
        const fn = p.slice(5);
        const [meta] = await sql`select p.proretset, p.prorettype::regtype::text as ret, p.proargnames, p.pronargs,
          array(select format_type(t, null) from unnest(p.proargtypes) t) types from pg_proc p where p.proname = ${fn} and p.pronamespace = 'public'::regnamespace`;
        if (!meta) throw new E(404, { code: "PGRST202", message: `Could not find the function public.${fn}` });
        const keys = Object.keys(body ?? {});
        const args = keys.map((k, i) => { const n = meta.proargnames.indexOf(k); if (n < 0) throw new E(404, { code: "PGRST202", message: `no argument ${k}` }); return `${ident(k)} => $${i + 1}::text::${meta.types[n]}`; });
        const vals = keys.map((k, i) => Array.isArray(body[k]) ? `{${body[k].join(",")}}` : body[k] === null || body[k] === undefined ? null : String(body[k]));
        const rows = await tx.unsafe(`select to_jsonb(r) as r from public.${ident(fn)}(${args.join(", ")}) r`, vals);
        if (meta.ret === "void") return null;
        return meta.proretset ? rows.map((x) => x.r) : rows[0].r;
      }
      const t = `public.${ident(p.slice(1))}`, vals = [];
      const where = [...url.searchParams].filter(([k]) => !["select", "order", "columns", "limit"].includes(k)).map(([k, v]) => {
        if (!v.startsWith("eq.")) throw new E(400, { message: "stand-in supports eq only" }); vals.push(v.slice(3)); return `${ident(k)}::text = $${vals.length}`; });
      const w = where.length ? ` where ${where.join(" and ")}` : "";
      const order = url.searchParams.get("order"); 
      const sel = url.searchParams.get("select"); const cols = !sel || sel === "*" ? "*" : sel.split(",").map(ident).join(",");
      const back = prefer.includes("return=representation") ? ` returning ${cols}` : "";
      const j = (q) => back || m === "GET" ? tx.unsafe(`with q as (${q}) select to_jsonb(q) as r from q`, vals).then((r) => r.map((x) => x.r)) : tx.unsafe(q, vals).then(() => null);
      if (m === "GET") return j(`select ${cols} from ${t}${w}${order ? " order by " + order.split(",").map((o) => { const [c, d] = o.split("."); return ident(c) + (d === "desc" ? " desc" : ""); }).join(",") : ""}`);
      if (m === "DELETE") return j(`delete from ${t}${w}${back}`);
      const set = (x) => { vals.push(x === null ? null : String(x)); return vals.length; };
      const type = Object.fromEntries((await sql`select a.attname, format_type(a.atttypid, null) t from pg_attribute a where a.attrelid = ${t}::regclass and a.attnum > 0`).map((c) => [c.attname, c.t]));
      const keys = Object.keys(Array.isArray(body) ? body[0] : body), row = Array.isArray(body) ? body[0] : body;
      if (m === "POST") return j(`insert into ${t} (${keys.map(ident).join(",")}) values (${keys.map((k) => `$${set(row[k])}::text::${type[k] ?? "text"}`).join(",")})${back}`);
      if (m === "PATCH") return j(`update ${t} set ${keys.map((k) => `${ident(k)} = $${set(row[k])}::text::${type[k] ?? "text"}`).join(",")}${w}${back}`);
      throw new E(405, { message: "method" });
    });
  } catch (e) {
    if (e instanceof E) throw e;
    const code = e.code ?? "XX000";
    throw new E(code === "42501" ? (claims.role === "anon" ? 401 : 403) : code === "23505" ? 409 : 400, { code, message: e.message, details: e.detail ?? null, hint: e.hint ?? null });
  }
}

async function storage(req, res, m, p, url, raw, token) {
  const json = () => (raw.length ? JSON.parse(raw) : {});
  const bad = (s, message) => { throw new E(s, { statusCode: String(s), error: message, message }); };
  const put = async (path, body, type) => {
    const [b] = await sql`select * from storage.buckets where id = 'career-files'`;
    if (files.has(path)) bad(409, "The resource already exists");
    if (body.length > Number(b.file_size_limit)) bad(413, "The object exceeded the maximum allowed size");
    if (!b.allowed_mime_types.includes(type)) bad(415, `mime type ${type} is not supported`);
    files.set(path, { body, type, created_at: new Date().toISOString(), id: crypto.randomUUID() });
  };
  let x;
  if ((x = p.match(/^\/object\/upload\/sign\/career-files\/(.+)$/))) {
    if (m === "POST") { if (token !== SERVICE) bad(400, "new row violates row-level security policy");
      return { url: `/object/upload/sign/career-files/${x[1]}?token=${sign({ url: x[1], up: 1, exp: Date.now() / 1000 + 7200 })}` }; }
    const t = verify(url.searchParams.get("token") ?? ""); if (!t?.up || t.url !== x[1]) bad(400, "InvalidJWT");
    await put(x[1], raw, req.headers["content-type"]); return { Key: x[1] };
  }
  if ((x = p.match(/^\/object\/sign\/career-files\/(.+)$/))) {
    if (m === "POST") { if (token !== SERVICE || !files.has(x[1])) bad(400, "Object not found");
      return { signedURL: `/object/sign/career-files/${x[1]}?token=${sign({ url: x[1], exp: Date.now() / 1000 + json().expiresIn })}` }; }
    const t = verify(url.searchParams.get("token") ?? ""); if (!t || t.url !== x[1] || t.up) bad(400, "InvalidJWT");
    const f = files.get(x[1]); if (!f) bad(404, "Object not found");
    res.writeHead(200, { "Content-Type": f.type }); res.end(f.body); return undefined;
  }
  if (token !== SERVICE) bad(400, "Object not found");
  if (p === "/object/copy") { const b = json(), f = files.get(b.sourceKey); if (!f) bad(404, "Object not found"); await put(b.destinationKey, f.body, f.type); return { Key: b.destinationKey }; }
  if (p === "/object/list/career-files") { const { prefix } = json(); return [...files].filter(([k]) => k.startsWith(prefix + "/")).map(([k, f]) => ({ name: k.slice(prefix.length + 1), id: f.id, created_at: f.created_at })); }
  if (p === "/object/career-files" && m === "DELETE") { for (const k of json().prefixes) files.delete(k); return []; }
  if ((x = p.match(/^\/object\/career-files\/(.+)$/)) && m === "GET") { const f = files.get(x[1]); if (!f) bad(404, "Object not found"); res.writeHead(200, { "Content-Type": f.type }); res.end(f.body); return undefined; }
  bad(404, "not found");
}

// The real file service code, run through a thin imitation of its host.
let fileService;
globalThis.Deno = { env: { get: (k) => ({ SUPABASE_URL: URL_, SUPABASE_ANON_KEY: ANON, SUPABASE_SERVICE_ROLE_KEY: SERVICE })[k] }, serve: (h) => { fileService = h; } };
const { build } = await import("esbuild");
const out = await build({ entryPoints: [fileURLToPath(new URL("../supabase/functions/files/index.ts", import.meta.url))], bundle: true, format: "esm", write: false });
await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].contents).toString("base64")}`);

http.createServer(async (req, res) => {
  const url = new URL(req.url, URL_), chunks = []; for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks), token = (req.headers.authorization ?? "").replace(/^Bearer /, "");
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" };
  Object.entries(cors).forEach(([k, v]) => res.setHeader(k, v));
  if (req.method === "OPTIONS") return res.writeHead(200).end();
  try {
    let out, p = decodeURIComponent(url.pathname);
    if (p.startsWith("/test/files")) out = [...files.keys()]; // test helper
    else if (p.startsWith("/auth/v1")) out = await auth(req.method, p.slice(8), url, raw.length ? JSON.parse(raw) : {}, token);
    else if (p.startsWith("/rest/v1")) out = await rest(req.method, p.slice(8), url, raw.length ? JSON.parse(raw) : {}, token, req.headers.prefer ?? "");
    else if (p.startsWith("/storage/v1")) { out = await storage(req, res, req.method, p.slice(11), url, raw, token); if (out === undefined) return; }
    else if (p === "/functions/v1/files") { const r = await fileService(new Request(url, { method: "POST", headers: req.headers, body: raw })); res.writeHead(r.status, { "Content-Type": "application/json" }); return res.end(await r.text()); }
    else throw new E(404, { message: "not found" });
    if (out === null) return res.writeHead(204).end();
    res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(out));
  } catch (e) { if (!(e instanceof E)) console.error(e); if (!res.headersSent) res.writeHead(e.status ?? 500, { "Content-Type": "application/json" }); res.end(JSON.stringify(e.body ?? { message: String(e) })); }
}).listen(PORT, "127.0.0.1", () => console.log(`Local stand-in ready on ${URL_}`));
