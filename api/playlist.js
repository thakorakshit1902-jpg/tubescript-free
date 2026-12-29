const { fetchPlaylistBundle } = require('../lib/playlist');

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }

  const listParam = (req.query && req.query.list) || '';
  if (!listParam) {
    res.statusCode = 400;
    return res.end(JSON.stringify({ error: 'Missing YouTube playlist URL or ID (?list=...)' }));
  }

  try {
    const result = await fetchPlaylistBundle(listParam);
    res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=3600');
    res.statusCode = 200;
    return res.end(JSON.stringify(result));
  } catch (err) {
    res.statusCode = err.statusCode || 500;
    return res.end(JSON.stringify({ error: err.message || 'Failed to fetch playlist.' }));
  }
};
