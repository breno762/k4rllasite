// Funções compartilhadas pelas funções da pasta api (sessão assinada, cookies e acesso ao Supabase).
const crypto = require("crypto");

const site = () => (process.env.SITE_URL || "").replace(/\/+$/, "");
const aleatorio = (n = 16) => crypto.randomBytes(n).toString("hex");

function hmac(texto) {
  return crypto.createHmac("sha256", process.env.SESSION_SECRET || "").update(texto).digest("base64url");
}

// Cria um token assinado (não é criptografado: não coloque segredos dentro dele).
function assinar(dados, validadeMs) {
  if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 16) throw new Error("SESSION_SECRET ausente ou curto");
  const corpo = Buffer.from(JSON.stringify({ ...dados, exp: Date.now() + validadeMs })).toString("base64url");
  return corpo + "." + hmac(corpo);
}

function verificar(token) {
  if (!token || !process.env.SESSION_SECRET) return null;
  const [corpo, assinatura] = String(token).split(".");
  if (!corpo || !assinatura) return null;
  const a = Buffer.from(assinatura), b = Buffer.from(hmac(corpo));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const d = JSON.parse(Buffer.from(corpo, "base64url").toString());
    return d.exp > Date.now() ? d : null;
  } catch (e) { return null; }
}

function cookies(req) {
  const o = {};
  String((req.headers && req.headers.cookie) || "").split(";").forEach((c) => {
    const i = c.indexOf("=");
    if (i > 0) { try { o[c.slice(0, i).trim()] = decodeURIComponent(c.slice(i + 1).trim()); } catch (e) {} }
  });
  return o;
}

function setCookie(res, nome, valor, segundos) {
  const seguro = site().startsWith("https://") ? "; Secure" : "";
  const c = `${nome}=${encodeURIComponent(valor)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${segundos}${seguro}`;
  res.setHeader("Set-Cookie", [].concat(res.getHeader("Set-Cookie") || [], c));
}

const usuario = (req) => { const d = verificar(cookies(req).k4s); return d && d.t === "user" ? d : null; };
const ehAdmin = (req) => { const d = verificar(cookies(req).k4a); return !!(d && d.t === "admin"); };

function corpo(req) {
  const b = req.body;
  if (b && typeof b === "object") return b;
  try { return JSON.parse(b || "{}"); } catch (e) { return {}; }
}

const erro = (res, codigo, mensagem) => res.status(codigo).json({ erro: mensagem });

// Descrição curta de um erro (para os registros da Vercel e para o painel de administração).
function descrever(e) {
  const d = e && e.detalhe;
  const extra = d ? [d.message, d.hint, d.code].filter(Boolean).join(" | ") : "";
  return String((e && e.message) || "erro") + (extra ? " — " + extra : "");
}

// Acesso ao Supabase pela API REST, com a chave de serviço (que só existe no servidor).
async function sb(caminho, { metodo = "GET", corpo: dados, prefer } = {}) {
  const url = process.env.SUPABASE_URL, chave = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !chave) throw new Error("Supabase não configurado");
  const r = await fetch(url.replace(/\/+$/, "") + "/rest/v1/" + caminho, {
    method: metodo,
    headers: { apikey: chave, Authorization: "Bearer " + chave, "Content-Type": "application/json", ...(prefer ? { Prefer: prefer } : {}) },
    body: dados === undefined ? undefined : JSON.stringify(dados),
  });
  const texto = await r.text();
  let d = null;
  try { d = texto ? JSON.parse(texto) : null; } catch (e) {}
  if (!r.ok) { const e = new Error("Supabase " + r.status); e.status = r.status; e.detalhe = d; throw e; }
  return d;
}

module.exports = { descrever, site, aleatorio, assinar, verificar, cookies, setCookie, usuario, ehAdmin, corpo, erro, sb };
