// Envios de quem entrou com a Twitch: GET lista os seus, POST cria um novo.
const { usuario, corpo, erro, sb, descrever } = require("../lib/util.js");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const u = usuario(req);
  if (!u) return erro(res, 401, "Entre com a Twitch");
  const id = encodeURIComponent(u.id);
  try {
    if (req.method === "GET") {
      const d = await sb(`envios?twitch_id=eq.${id}&select=id,tipo,url,mensagem,status,criado_em&order=criado_em.desc&limit=100`);
      return res.status(200).json({ envios: d });
    }
    if (req.method === "POST") {
      const b = corpo(req);
      const url = String(b.url || "").trim(), msg = String(b.mensagem || "").trim().slice(0, 1000);
      if (!["Vídeo", "Imagem", "Link"].includes(b.tipo) || !/^https?:\/\/\S+$/i.test(url) || url.length > 2000) return erro(res, 400, "Dados inválidos");
      const desde = encodeURIComponent(new Date(Date.now() - 3600e3).toISOString());
      const recentes = await sb(`envios?twitch_id=eq.${id}&criado_em=gte.${desde}&select=id`);
      if (recentes.length >= 10) return erro(res, 429, "Muitos envios seguidos");
      const novo = await sb("envios", { metodo: "POST", prefer: "return=representation", corpo: { twitch_id: u.id, tipo: b.tipo, url, mensagem: msg || null } });
      return res.status(201).json({ envio: novo[0] });
    }
    res.setHeader("Allow", "GET, POST");
    return erro(res, 405, "Método não permitido");
  } catch (e) { console.error("[envios]", descrever(e)); return erro(res, 500, "Erro no servidor"); }
};
