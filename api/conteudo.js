// Entrega ao site o conteúdo público: filmes, jogos e links guardados no Supabase.
// Se uma das tabelas falhar, as outras continuam aparecendo (e o nome da que falhou vai em "falhas").
const { erro, sb, descrever } = require("../lib/util.js");

const ler = (nome, consulta) => sb(consulta).catch((e) => { console.error("[conteudo]", nome, descrever(e)); return null; });

module.exports = async function handler(req, res) {
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return erro(res, 405, "Método não permitido"); }
  const [filmes, jogos, links] = await Promise.all([
    ler("filmes", "filmes?select=tmdb_id,titulo,nota,criado_em&order=criado_em.asc"),
    ler("jogos", "jogos?select=*&order=criado_em.asc"),
    ler("links", "links?select=id,grupo,nome,descricao,url,icone,destaque&order=ordem.asc,nome.asc"),
  ]);
  if (filmes === null && jogos === null && links === null) return erro(res, 503, "Conteúdo indisponível");
  // ?v=... é usado pela administração logo depois de salvar, para não receber uma resposta antiga do cache.
  const fresco = !!(req.query && req.query.v);
  res.setHeader("Cache-Control", fresco ? "no-store" : "public, s-maxage=5, stale-while-revalidate=30");
  const falhas = [["filmes", filmes], ["jogos", jogos], ["links", links]].filter((x) => x[1] === null).map((x) => x[0]);
  return res.status(200).json({ filmes: filmes || [], jogos: jogos || [], links: links || [], falhas });
};
