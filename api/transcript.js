const { fetchTranscriptBundle } = require('../lib/transcript');

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }

  const videoParam = (req.query && req.query.v) || '';
  const langParam = (req.query && req.query.lang) || '';

  if (!videoParam) {
    res.statusCode = 400;
    return res.end(JSON.stringify({ error: 'Missing YouTube video URL or ID (?v=...)' }));
  }

  try {
    const result = await fetchTranscriptBundle(videoParam, langParam);
    res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=3600');
    res.statusCode = 200;
    return res.end(JSON.stringify(result));
  } catch (err) {
    res.statusCode = err.statusCode || 500;
    return res.end(JSON.stringify({ error: err.message || 'Failed to fetch transcript.' }));
  }
};
