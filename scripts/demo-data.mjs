// Creates invented people and applications through the app itself, so every rule applies.
//   APP_URL=https://your-app DEMO_PASSWORD='...' node scripts/demo-data.mjs accounts
//   (make the two staff accounts staff in Supabase, as printed)
//   APP_URL=https://your-app DEMO_PASSWORD='...' node scripts/demo-data.mjs data
const APP = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, ""), password = process.env.DEMO_PASSWORD;
if (!password || password.length < 8) { console.error("Set DEMO_PASSWORD to a password of at least 8 characters."); process.exit(1); }
const mail = (n) => `${n}@demo.careerdesk.example`;
const STAFF = [["Staff One", "staff1"], ["Staff Two", "staff2"]];
const USERS = [["User E", "user.e", "Software Engineering Intern", "under_review", "staff2"], ["User D", "user.d", "UI/UX Intern", "accepted", "staff1"], ["User C", "user.c", "Marketing Intern", "document_revision", "staff2"], ["User B", "user.b", "Data Analyst Intern", "under_review", "staff1"], ["User A", "user.a", "Software Engineering Intern", "submitted", null]];

const pdf = (title) => { // a small, valid one-page PDF
  const text = `BT /F1 18 Tf 60 760 Td (${title}) Tj 0 -28 Td /F1 12 Tf (Sample document with invented content.) Tj ET`;
  const parts = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>", "<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>", `<</Length ${text.length}>>stream\n${text}\nendstream`, "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"];
  let out = "%PDF-1.4\n"; const at = parts.map((p, i) => { const o = out.length; out += `${i + 1} 0 obj${p}endobj\n`; return o; });
  const x = out.length; return Buffer.from(`${out}xref\n0 6\n0000000000 65535 f \n${at.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`);
};
function session() {
  const jar = new Map();
  const call = async (path, body) => {
    const res = await fetch(APP + path, { method: "POST", headers: { "Content-Type": "application/json", Origin: APP, Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") }, body: JSON.stringify(body) });
    for (const c of res.headers.getSetCookie()) { const [k, ...v] = c.split(";")[0].split("="); jar.set(k, v.join("=")); }
    const data = await res.json(); if (!res.ok) throw new Error(`${path}: ${data.message}`); return data;
  };
  const act = (n, b) => call(`/api/actions/${n}`, b);
  return { call, act, signIn: (n) => call("/api/auth/signin", { email: mail(n), password }),
    upload: async (where, name, title) => { const file = pdf(title), l = await act("upload_link", { ...where, size: file.length });
      const r = await fetch(l.url, { method: "PUT", headers: { "Content-Type": "application/pdf" }, body: file }); if (!r.ok) throw new Error("upload failed");
      await act("confirm_upload", { ...where, path: l.path, name, cv_name: where.application_id ? "" : title }); },
    page: async (path) => (await fetch(APP + path, { headers: { Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") } })).text() };
}
const day = (n) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date(Date.now() + n * 864e5));

if (process.argv[2] === "accounts") {
  for (const [full_name, n] of [...STAFF, ...USERS]) {
    const r = await session().call("/api/auth/signup", { full_name, email: mail(n), password, confirm: password, student_number: n.startsWith("user") ? `2024DEMO${n.slice(-1).toUpperCase()}` : "" });
    console.log("created", mail(n), r.message ?? "");
  }
  console.log(`\nNow run this in the Supabase SQL editor:\n${STAFF.map(([, n]) => `select private.make_staff('${mail(n)}');`).join("\n")}`);
} else if (process.argv[2] === "data") {
  for (const [name, n, position, stage, by] of USERS) {
    const u = session(); await u.signIn(n); await u.upload({}, "cv.pdf", `${name} - general CV`);
    const { id } = await u.act("save_draft", { position, company: "Nusantara Tech", motivation: "I want to learn from a real team and use what I study.", saved_job_id: null });
    for (const [type, file] of [["cv", "cv.pdf"], ["transcript", "transcript.pdf"], ["recommendation", "recommendation.pdf"]]) await u.upload({ application_id: id, type }, file, `${name} - ${type}`);
    await u.act("submit", { id });
    if (by) {
      const s = session(); await s.signIn(by); await s.act("staff_update", { id, expected: "submitted", stage: "under_review" });
      if (stage === "accepted") await s.act("staff_update", { id, expected: "under_review", stage, note: "Congratulations. The Career Center will contact you about the next step." });
      if (stage === "document_revision") { const html = await s.page(`/staff/applications/${id}`); const doc = html.match(/href="\/api\/open\/document\/([0-9a-f-]{36})"[^>]*>recommendation\.pdf/)[1];
        await s.act("staff_update", { id, expected: "under_review", stage, note: "Please re-upload the recommendation letter. The signature is missing.", flagged: [doc] }); }
    }
    if (n === "user.b") {
      await u.act("save_profile", { career_interest: "Data analysis in health care", summary: "Final-year student who enjoys turning messy data into clear answers." });
      await u.act("add_entry", { type: "education", title: "B.Sc. Informatics", organization: "Demo University", start_date: "2023-08-01" }); await u.act("add_entry", { type: "experience", title: "Laboratory assistant", organization: "Demo University", start_date: "2025-02-01", end_date: "2025-12-01", description: "Helped 40 students with weekly database exercises." });
      for (const title of ["SQL", "Python"]) await u.act("add_entry", { type: "skill", title });
      const p = await u.act("create_personal", { position: "Junior Data Analyst", company: "Bahari Retail", motivation: "", date: day(-12), note: "Applied on the company website.", saved_job_id: null }); await u.act("personal_stage", { id: p.id, stage: "under_review", date: day(-5), note: "They confirmed my application by phone." });
      await u.act("add_job", { position: "Business Intelligence Trainee", company: "Cendana Bank", link: "https://example.com/jobs/bi-trainee", deadline: day(9), note: "Needs an English CV." }); await u.act("add_job", { position: "Data Engineer, graduate program", company: "Langit Logistics", link: "https://example.com/jobs/graduate", deadline: day(30) });
      const g = await u.act("add_goal", { title: "Be ready for data interviews", area: "preparation", target_date: day(45) }); const t = await u.act("add_task", { goal_id: g.id, title: "Update my English CV", due_date: day(3) }); await u.act("tick_task", { id: t.id, done: true });
      await u.act("add_task", { goal_id: g.id, title: "Practise ten SQL questions", due_date: day(7) }); await u.act("add_task", { goal_id: g.id, title: "Do one practice interview", due_date: day(20) });
      const h = await u.act("add_goal", { title: "Finish a statistics course", area: "development", target_date: day(90) }); await u.act("add_task", { goal_id: h.id, title: "Complete module 1", due_date: day(12) });
    }
    console.log("ready", name);
  }
} else console.error("Use: accounts | data");
