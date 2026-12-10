// Consulta o TMDB usando o token guardado na Vercel (variável TMDB_TOKEN), sem expô-lo no navegador.
// Só aceita duas consultas: ?id=NUMERO (detalhes de um filme) e ?q=TEXTO (busca por nome).
module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ erro: "Método não permitido" });
  }
  const token = process.env.TMDB_TOKEN;
  if (!token) return res.status(500).json({ erro: "TMDB_TOKEN não configurado" });

  const { id, q } = req.query || {};
  let url;
  if (typeof id === "string" && /^\d{1,9}$/.test(id)) {
    url = "https://api.themoviedb.org/3/movie/" + id + "?language=pt-BR";
  } else if (typeof q === "string" && q.trim().length > 0 && q.length <= 100) {
    url = "https://api.themoviedb.org/3/search/movie?language=pt-BR&include_adult=false&query=" + encodeURIComponent(q.trim());
  } else {
    return res.status(400).json({ erro: "Use ?id=NUMERO ou ?q=TEXTO" });
  }

  try {
    const r = await fetch(url, { headers: { accept: "application/json", Authorization: "Bearer " + token } });
    if (!r.ok) return res.status(502).json({ erro: "O TMDB não respondeu como esperado" });
    res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
    return res.status(200).json(await r.json());
  } catch (e) {
    return res.status(502).json({ erro: "Falha ao falar com o TMDB" });
  }
};
