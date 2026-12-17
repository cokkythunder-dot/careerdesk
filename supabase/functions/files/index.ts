// CareerDesk file service. It runs inside Supabase, so the secret key never leaves Supabase.
// Every action first asks the database, as the signed-in person, whether it is allowed.

const BASE = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SECRET = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const BUCKET = "career-files";
const MAX_BYTES = 5 * 1024 * 1024;
const LINK_SECONDS = 60;
const UNUSED_AFTER_MS = 3 * 60 * 60 * 1000; // upload links live for 2 hours

class Fail extends Error {
  constructor(public code: string, message: string) { super(message); }
}

const secretHeaders = { apikey: SECRET, Authorization: `Bearer ${SECRET}` };

async function rpc(fn: string, args: unknown, token?: string) {
  const headers = token ? { apikey: ANON, Authorization: token } : secretHeaders;
  const res = await fetch(`${BASE}/rest/v1/rpc/${fn}`, {
    method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(args),
  });
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!res.ok) {
    if (/^CD\d{3}$/.test(body?.code ?? "")) throw new Fail(body.code, body.message);
    if (body?.code === "23505") throw new Fail("CD409", "This file was already used.");
    throw new Error(`${fn}: ${res.status} ${text}`);
  }
  return body;
}

async function storage(method: string, path: string, body?: unknown) {
  const res = await fetch(`${BASE}/storage/v1${path}`, {
    method, headers: { ...secretHeaders, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`storage ${method} ${path}: ${res.status} ${await res.text()}`);
  return res.json();
}

const remove = (paths: (string | null)[]) => {
  const prefixes = paths.filter((p): p is string => !!p);
  return prefixes.length ? storage("DELETE", `/object/${BUCKET}`, { prefixes }) : null;
};

/** Deletes files this person uploaded but never used. */
async function cleanUp(uid: string) {
  const used = new Set((await rpc("referenced_files", { p_user: uid })) as string[]);
  for (const folder of ["cvs", "documents"]) {
    const files = await storage("POST", `/object/list/${BUCKET}`, { prefix: `${folder}/${uid}`, limit: 1000, offset: 0 });
    await remove(files
      .filter((f: { id: string | null; created_at: string }) => f.id && Date.now() - Date.parse(f.created_at) > UNUSED_AFTER_MS)
      .map((f: { name: string }) => `${folder}/${uid}/${f.name}`)
      .filter((p: string) => !used.has(p)));
  }
}

const clean = (v: unknown, max: number) =>
  // deno-lint-ignore no-control-regex
  String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);

async function handle(uid: string, token: string, b: Record<string, unknown>) {
  const app = (b.application_id as string) ?? null;
  const type = (b.type as string) ?? null;
  const folder = `${app ? "documents" : "cvs"}/${uid}`;

  switch (b.action) {
    case "upload_link": {
      const size = Number(b.size);
      if (!(size > 0 && size <= MAX_BYTES)) throw new Fail("CD400", "The file must be a PDF of at most 5 MB.");
      await rpc("check_upload", { p_application: app, p_type: type }, token);
      await cleanUp(uid).catch((e) => console.error("clean-up", e));
      const path = `${folder}/${crypto.randomUUID()}.pdf`;
      const signed = await storage("POST", `/object/upload/sign/${BUCKET}/${path}`, {});
      return { path, url: `${BASE}/storage/v1${signed.url}` };
    }
    case "confirm": {
      const path = String(b.path ?? "");
      if (!path.startsWith(`${folder}/`) || !/^[0-9a-f-]{36}\.pdf$/.test(path.slice(folder.length + 1)))
        throw new Fail("CD400", "Wrong file location.");
      if ((await rpc("referenced_files", { p_user: uid })).includes(path)) throw new Fail("CD409", "This file was already used.");
      const res = await fetch(`${BASE}/storage/v1/object/${BUCKET}/${path}`, { headers: secretHeaders });
      if (!res.ok) { await res.body?.cancel(); throw new Fail("CD400", "The upload did not finish. Try again."); }
      const bytes = new Uint8Array(await res.arrayBuffer());
      const isPdf = new TextDecoder("latin1").decode(bytes.slice(0, 5)) === "%PDF-";
      try {
        if (!isPdf || bytes.length > MAX_BYTES) throw new Fail("CD400", "The file must be a real PDF of at most 5 MB.");
        const name = clean(b.name, 200) || "document.pdf";
        if (app) {
          const old = await rpc("attach_document", {
            p_user: uid, p_application: app, p_type: type, p_path: path, p_name: name, p_size: bytes.length });
          await remove([old]);
          return { ok: true };
        }
        const id = await rpc("add_cv", {
          p_user: uid, p_name: clean(b.cv_name, 100) || clean(name.replace(/\.pdf$/i, ""), 100) || "CV",
          p_path: path, p_original: name, p_size: bytes.length });
        return { ok: true, id };
      } catch (e) {
        await remove([path]);
        throw e;
      }
    }
    case "use_cv": {
      if (!app) throw new Fail("CD400", "Choose an application.");
      await rpc("check_upload", { p_application: app, p_type: "cv" }, token);
      const [cv] = await rpc("cv_file", { p_id: b.cv_id }, token);
      const path = `${folder}/${crypto.randomUUID()}.pdf`;
      await storage("POST", "/object/copy", { bucketId: BUCKET, sourceKey: cv.file_path, destinationKey: path });
      try {
        await remove([await rpc("attach_document", {
          p_user: uid, p_application: app, p_type: "cv", p_path: path, p_name: cv.original_name, p_size: cv.size_bytes })]);
      } catch (e) { await remove([path]); throw e; }
      return { ok: true };
    }
    case "open": {
      const [file] = await rpc(b.kind === "cv" ? "cv_file" : "document_file", { p_id: b.id }, token);
      const signed = await storage("POST", `/object/sign/${BUCKET}/${file.file_path}`, { expiresIn: LINK_SECONDS });
      return { url: `${BASE}/storage/v1${signed.signedURL}` };
    }
    case "delete_cv":
      await remove([await rpc("delete_cv", { p_id: b.id }, token)]);
      return { ok: true };
    case "delete_application":
      await remove(await rpc("delete_application", { p_id: b.id }, token));
      return { ok: true };
  }
  throw new Fail("CD400", "Unknown action.");
}

Deno.serve(async (req: Request) => {
  const reply = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  try {
    const token = req.headers.get("Authorization") ?? "";
    const who = await fetch(`${BASE}/auth/v1/user`, { headers: { apikey: ANON, Authorization: token } });
    const user = await who.json().catch(() => null);
    if (!who.ok || !user?.id) return reply(401, { code: "CD401", message: "Sign in first." });
    return reply(200, await handle(user.id, token, await req.json()));
  } catch (e) {
    if (e instanceof Fail) return reply(400, { code: e.code, message: e.message });
    console.error(e);
    return reply(500, { code: "CD500", message: "Something went wrong. Please try again." });
  }
});
