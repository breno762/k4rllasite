// Administração do site. Login por usuário e senha (variáveis ADMIN_USER e ADMIN_PASSWORD) e edição de
// filmes, jogos, links e envios. Rotas: ?a=login | sair | sessao   e   ?r=filmes | jogos | links | envios
const crypto = require("crypto");
const { assinar, setCookie, ehAdmin, corpo, erro, sb, descrever } = require("../lib/util.js");

const ICONES = ["twitch", "yt", "tt", "ig", "x", "dc", "link"];
const STATUS = ["analise", "aprovado", "recusado"];
const txt = (v, max) => String(v == null ? "" : v).trim().slice(0, max);
const nota = (v) => { // null = sem nota; undefined = inválida
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return isFinite(n) && n >= 0 && n <= 10 ? Math.round(n * 10) / 10 : undefined;
};
const uuid = (v) => /^[0-9a-f-]{36}$/i.test(String(v || ""));
const inteiro = (v) => /^\d{1,9}$/.test(String(v || ""));
const igual = (x, y) => {
  const h = (s) => crypto.createHash("sha256").update(String(s)).digest();
  return crypto.timingSafeEqual(h(x), h(y));
};

// Freio simples contra tentativas de senha (vale por instância do servidor).
const falhas = new Map();
const ipDe = (req) => String((req.headers && req.headers["x-forwarded-for"]) || "").split(",")[0].trim() || "local";
const bloqueado = (ip) => { const f = falhas.get(ip); return !!f && f.n >= 5 && Date.now() - f.t < 15 * 60e3; };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

async function entrar(req, res) {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return erro(res, 405, "Método não permitido"); }
  const u = process.env.ADMIN_USER, s = process.env.ADMIN_PASSWORD;
  if (!u || !s) return erro(res, 500, "Administração não configurada");
  const ip = ipDe(req);
  if (bloqueado(ip)) return erro(res, 429, "Muitas tentativas. Tente de novo mais tarde.");
  const b = corpo(req);
  if (igual(txt(b.usuario, 200), u) && igual(String(b.senha == null ? "" : b.senha).slice(0, 500), s)) {
    falhas.delete(ip);
    setCookie(res, "k4a", assinar({ t: "admin" }, 12 * 3600e3), 12 * 3600);
    return res.status(200).json({ ok: true });
  }
  const f = falhas.get(ip), agora = Date.now();
  falhas.set(ip, f && agora - f.t < 15 * 60e3 ? { n: f.n + 1, t: agora } : { n: 1, t: agora });
  await espera(600);
  return erro(res, 401, "Usuário ou senha incorretos");
}

async function recurso(req, res, r, id) {
  const m = req.method, b = corpo(req);
  const ok = () => res.status(200).json({ ok: true });
  if (r === "filmes") {
    if (m === "GET") return res.status(200).json({ itens: await sb("filmes?select=*&order=criado_em.asc") });
    if (m === "POST") {
      const n = nota(b.nota);
      if (!inteiro(b.tmdb_id) || n === undefined) return erro(res, 400, "Dados inválidos");
      await sb("filmes?on_conflict=tmdb_id", { metodo: "POST", prefer: "resolution=merge-duplicates,return=minimal", corpo: { tmdb_id: Number(b.tmdb_id), titulo: txt(b.titulo, 200) || null, nota: n } });
      return ok();
    }
    if (m === "PATCH") {
      const n = nota(b.nota);
      if (!inteiro(id) || n === undefined) return erro(res, 400, "Dados inválidos");
      await sb(`filmes?tmdb_id=eq.${id}`, { metodo: "PATCH", prefer: "return=minimal", corpo: { nota: n } });
      return ok();
    }
    if (m === "DELETE") {
      if (!inteiro(id)) return erro(res, 400, "Dados inválidos");
      await sb(`filmes?tmdb_id=eq.${id}`, { metodo: "DELETE", prefer: "return=minimal" });
      return ok();
    }
  }
  if (r === "jogos") {
    if (m === "GET") return res.status(200).json({ itens: await sb("jogos?select=*&order=criado_em.asc") });
    if (m === "POST") {
      const n = nota(b.nota), titulo = txt(b.titulo, 200), capa = txt(b.capa, 500);
      if (!titulo || n === undefined || (capa && !/^https:\/\/\S+$/i.test(capa))) return erro(res, 400, "Dados inválidos");
      const corpoJogo = { titulo, comentario: txt(b.comentario, 500) || null, nota: n };
      if (capa) corpoJogo.capa = capa; // só envia a capa se existir (a coluna "capa" precisa existir no banco)
      await sb("jogos", { metodo: "POST", prefer: "return=minimal", corpo: corpoJogo });
      return ok();
    }
    if (m === "PATCH") {
      const n = nota(b.nota);
      if (!uuid(id) || n === undefined) return erro(res, 400, "Dados inválidos");
      await sb(`jogos?id=eq.${id}`, { metodo: "PATCH", prefer: "return=minimal", corpo: { nota: n } });
      return ok();
    }
    if (m === "DELETE") {
      if (!uuid(id)) return erro(res, 400, "Dados inválidos");
      await sb(`jogos?id=eq.${id}`, { metodo: "DELETE", prefer: "return=minimal" });
      return ok();
    }
  }
  if (r === "links") {
    if (m === "GET") return res.status(200).json({ itens: await sb("links?select=*&order=ordem.asc,nome.asc") });
    if (m === "POST") {
      const nome = txt(b.nome, 80), url = txt(b.url, 2000), icone = b.icone || "link";
      if (!nome || !/^https:\/\/\S+$/i.test(url) || !ICONES.includes(icone)) return erro(res, 400, "Dados inválidos");
      const destaque = b.destaque === true;
      if (destaque) await sb("links?destaque=eq.true", { metodo: "PATCH", prefer: "return=minimal", corpo: { destaque: false } });
      await sb("links", { metodo: "POST", prefer: "return=minimal", corpo: { grupo: txt(b.grupo, 60) || "Links", nome, descricao: txt(b.descricao, 200) || null, url, icone, destaque } });
      return ok();
    }
    if (m === "DELETE") {
      if (!uuid(id)) return erro(res, 400, "Dados inválidos");
      await sb(`links?id=eq.${id}`, { metodo: "DELETE", prefer: "return=minimal" });
      return ok();
    }
  }
  if (r === "envios") {
    if (m === "GET") return res.status(200).json({ itens: await sb("envios?select=id,tipo,url,mensagem,status,criado_em,usuarios(login,nome)&order=criado_em.desc&limit=300") });
    if (m === "PATCH") {
      if (!uuid(id) || !STATUS.includes(b.status)) return erro(res, 400, "Dados inválidos");
      await sb(`envios?id=eq.${id}`, { metodo: "PATCH", prefer: "return=minimal", corpo: { status: b.status } });
      return ok();
    }
    if (m === "DELETE") {
      // ?status=recusado apaga todos os envios recusados de uma vez; ?id=... apaga um só.
      if (!id && (req.query || {}).status === "recusado") {
        await sb("envios?status=eq.recusado", { metodo: "DELETE", prefer: "return=minimal" });
        return ok();
      }
      if (!uuid(id)) return erro(res, 400, "Dados inválidos");
      await sb(`envios?id=eq.${id}`, { metodo: "DELETE", prefer: "return=minimal" });
      return ok();
    }
  }
  res.setHeader("Allow", "GET, POST, PATCH, DELETE");
  return erro(res, 405, "Método não permitido");
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const { a, r, id } = req.query || {};
  try {
    if (a === "login") return await entrar(req, res);
    if (a === "sair") { setCookie(res, "k4a", "", 0); return res.status(200).json({ ok: true }); }
    if (!ehAdmin(req)) return erro(res, 401, "Não autorizado");
    if (a === "sessao") return res.status(200).json({ admin: true });
    if (["filmes", "jogos", "links", "envios"].includes(r)) return await recurso(req, res, r, id);
    return erro(res, 400, "Pedido inválido");
  } catch (e) {
    console.error("[admin]", r || a, req.method, descrever(e));
    const resp = { erro: "Erro no servidor" };
    if (ehAdmin(req)) resp.detalhe = descrever(e); // quem está logado como administrador vê o motivo
    return res.status(500).json(resp);
  }
};
