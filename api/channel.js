const { fetchChannelBundle } = require('../lib/channel');

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }

  const urlParam = (req.query && (req.query.url || req.query.c)) || '';
  if (!urlParam) {
    res.statusCode = 400;
    return res.end(JSON.stringify({ error: 'Missing YouTube channel URL or @handle (?url=...)' }));
  }

  try {
    const result = await fetchChannelBundle(urlParam);
    res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=3600');
    res.statusCode = 200;
    return res.end(JSON.stringify(result));
  } catch (err) {
    res.statusCode = err.statusCode || 500;
    return res.end(JSON.stringify({ error: err.message || 'Failed to fetch channel videos.' }));
  }
};
