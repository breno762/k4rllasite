// Busca de jogos no IGDB (usa o mesmo app da Twitch). Só para administradores logados: ?q=nome do jogo
const { ehAdmin, erro, descrever } = require("../lib/util.js");

let token = null; // guarda o token do IGDB até perto de vencer

async function obterToken(id, segredo) {
  if (token && token.expira > Date.now() + 60e3) return token.valor;
  const r = await fetch("https://id.twitch.tv/oauth2/token?" + new URLSearchParams({ client_id: id, client_secret: segredo, grant_type: "client_credentials" }), { method: "POST" });
  if (!r.ok) throw new Error("token da Twitch recusado (" + r.status + ")");
  const d = await r.json();
  token = { valor: d.access_token, expira: Date.now() + (d.expires_in || 3600) * 1000 };
  return token.valor;
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!ehAdmin(req)) return erro(res, 401, "Não autorizado");
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return erro(res, 405, "Método não permitido"); }
  const q = String((req.query || {}).q || "").replace(/["\\;]/g, " ").trim().slice(0, 100);
  if (!q) return erro(res, 400, "Digite o nome do jogo");
  const id = process.env.TWITCH_CLIENT_ID, segredo = process.env.TWITCH_CLIENT_SECRET;
  if (!id || !segredo) return erro(res, 500, "Faltam TWITCH_CLIENT_ID e TWITCH_CLIENT_SECRET na Vercel.");
  try {
    const r = await fetch("https://api.igdb.com/v4/games", {
      method: "POST",
      headers: { "Client-ID": id, Authorization: "Bearer " + (await obterToken(id, segredo)), Accept: "application/json", "Content-Type": "text/plain" },
      body: `search "${q}"; fields name,first_release_date,cover.image_id; limit 8;`,
    });
    if (!r.ok) { if (r.status === 401) token = null; return erro(res, 502, "O IGDB não respondeu como esperado (" + r.status + ")."); }
    const lista = await r.json();
    const results = (Array.isArray(lista) ? lista : []).map((g) => ({
      id: g.id,
      nome: String(g.name || ""),
      ano: g.first_release_date ? new Date(g.first_release_date * 1000).getUTCFullYear() : null,
      capa: g.cover && /^[a-z0-9]+$/i.test(g.cover.image_id || "") ? "https://images.igdb.com/igdb/image/upload/t_cover_big/" + g.cover.image_id + ".jpg" : "",
    })).filter((g) => g.nome);
    return res.status(200).json({ results });
  } catch (e) {
    console.error("[igdb]", descrever(e));
    return erro(res, 502, "Não foi possível consultar o IGDB: " + descrever(e));
  }
};
