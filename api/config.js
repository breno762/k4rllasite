// Entrega ao site as configurações públicas guardadas nas variáveis de ambiente da Vercel.
// Nada secreto passa por aqui: o TMDB_TOKEN fica só em api/tmdb.js.
module.exports = function handler(req, res) {
  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=3600");
  res.status(200).json({
    canalTwitch: process.env.CANAL_TWITCH || null,
    awardsUrl: process.env.AWARDS_URL || null,
  });
};
