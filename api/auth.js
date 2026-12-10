// Login com a Twitch para quem quer enviar algo. Rotas: ?a=twitch (começa), ?a=callback (volta da Twitch), ?a=me, ?a=sair
const { site, aleatorio, assinar, cookies, setCookie, verificar, erro, sb, descrever } = require("../lib/util.js");

function ir(res, destino) { res.statusCode = 302; res.setHeader("Location", destino); res.end(); }

async function iniciar(req, res) {
  const id = process.env.TWITCH_CLIENT_ID, base = site();
  const faltando = [!id && "TWITCH_CLIENT_ID", !process.env.TWITCH_CLIENT_SECRET && "TWITCH_CLIENT_SECRET", !process.env.SESSION_SECRET && "SESSION_SECRET", !base && "SITE_URL"].filter(Boolean);
  if (faltando.length) {
    console.error("[auth twitch] variáveis ausentes:", faltando.join(", "));
    return erro(res, 500, "Login com a Twitch não configurado. Faltam na Vercel: " + faltando.join(", ") + ".");
  }
  if (!/^https?:\/\/[^\s/]+$/.test(base)) {
    console.error("[auth twitch] SITE_URL inválido");
    return erro(res, 500, "SITE_URL inválido. Use o endereço completo do site, como https://seu-site.vercel.app (sem barra no final).");
  }
  const estado = aleatorio(16);
  setCookie(res, "k4st", estado, 600);
  const q = new URLSearchParams({ client_id: id, redirect_uri: base + "/api/auth?a=callback", response_type: "code", scope: "", state: estado });
  const url = "https://id.twitch.tv/oauth2/authorize?" + q;
  // Com ?modo=json o site recebe o endereço e abre a Twitch por conta própria (assim consegue mostrar um erro claro).
  if ((req.query || {}).modo === "json") return res.status(200).json({ url });
  return ir(res, url);
}

async function voltar(req, res) {
  const { code, state, error } = req.query || {};
  const guardado = cookies(req).k4st;
  setCookie(res, "k4st", "", 0);
  // Em caso de falha, volta ao site com um código curto do motivo (sem dados sensíveis); os detalhes vão para os logs.
  const falha = (motivo, detalhe) => {
    console.error("[auth callback]", motivo, detalhe || "");
    return ir(res, site() + "/?erro=login&motivo=" + motivo);
  };
  try {
    if (error) return falha("recusado", error);
    if (!code || !state || !guardado || state !== guardado) return falha("estado");
    const id = process.env.TWITCH_CLIENT_ID;
    if (!id || !process.env.TWITCH_CLIENT_SECRET) return falha("config");
    const t = await fetch("https://id.twitch.tv/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: id, client_secret: process.env.TWITCH_CLIENT_SECRET, code, grant_type: "authorization_code", redirect_uri: site() + "/api/auth?a=callback" }),
    });
    if (!t.ok) return falha("token", t.status + " " + (await t.text()).slice(0, 200));
    const { access_token } = await t.json();
    const u = await fetch("https://api.twitch.tv/helix/users", { headers: { Authorization: "Bearer " + access_token, "Client-Id": id } });
    if (!u.ok) return falha("perfil", u.status);
    const p = ((await u.json()).data || [])[0];
    if (!p) return falha("perfil", "sem dados");
    try {
      await sb("usuarios?on_conflict=twitch_id", {
        metodo: "POST", prefer: "resolution=merge-duplicates,return=minimal",
        corpo: { twitch_id: p.id, login: p.login, nome: p.display_name, avatar_url: p.profile_image_url, ultimo_acesso: new Date().toISOString() },
      });
    } catch (e) { return falha("banco", descrever(e)); }
    setCookie(res, "k4s", assinar({ t: "user", id: p.id, login: p.login, nome: p.display_name, avatar: p.profile_image_url }, 30 * 86400e3), 30 * 86400);
    return ir(res, site() + "/#enviar");
  } catch (e) { return falha("servidor", descrever(e)); }
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const a = (req.query || {}).a;
  try {
    if (a === "twitch") return await iniciar(req, res);
    if (a === "callback") return await voltar(req, res);
    if (a === "me") {
      const d = verificar(cookies(req).k4s);
      return res.status(200).json({ usuario: d && d.t === "user" ? { login: d.login, nome: d.nome, avatar: d.avatar } : null });
    }
    if (a === "sair") { setCookie(res, "k4s", "", 0); return res.status(200).json({ ok: true }); }
    return erro(res, 400, "Ação inválida");
  } catch (e) { console.error("[auth]", descrever(e)); return erro(res, 500, "Erro no servidor"); }
};
