const { httpRequest } = require('../lib/transcript');

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }
  if (req.method !== 'POST') {
    res.statusCode = 405;
    return res.end(JSON.stringify({ error: 'Method not allowed' }));
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const { text, targetLang = 'hi', sourceLang = 'auto' } = body;
    if (!text) {
      res.statusCode = 400;
      return res.end(JSON.stringify({ error: 'Missing text to translate.' }));
    }
    const q = encodeURIComponent(String(text).slice(0, 4500));
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sourceLang)}&tl=${encodeURIComponent(targetLang)}&dt=t&q=${q}`;
    const apiRes = await httpRequest(url);
    if (apiRes.statusCode === 200) {
      const parsed = JSON.parse(apiRes.text);
      const translatedText = Array.isArray(parsed?.[0])
        ? parsed[0].map((part) => part?.[0] || '').join('')
        : text;
      res.statusCode = 200;
      return res.end(JSON.stringify({ translatedText, targetLang, provider: 'google' }));
    }

    const srcPair = sourceLang === 'auto' ? 'en' : sourceLang;
    const mmUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(String(text).slice(0, 480))}&langpair=${encodeURIComponent(srcPair)}|${encodeURIComponent(targetLang)}`;
    const mmRes = await httpRequest(mmUrl);
    if (mmRes.statusCode === 200) {
      const mmJson = JSON.parse(mmRes.text);
      if (mmJson?.responseData?.translatedText) {
        res.statusCode = 200;
        return res.end(JSON.stringify({ translatedText: mmJson.responseData.translatedText, targetLang, provider: 'mymemory' }));
      }
    }

    res.statusCode = 502;
    return res.end(JSON.stringify({ error: 'Translation service unavailable.' }));
  } catch (err) {
    res.statusCode = 500;
    return res.end(JSON.stringify({ error: err.message || 'Translation failed.' }));
  }
};
