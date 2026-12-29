const http = require('http');
const fs = require('fs');
const path = require('path');
const { fetchTranscriptBundle, httpRequest } = require('./lib/transcript');
const { fetchPlaylistBundle } = require('./lib/playlist');
const { fetchChannelBundle } = require('./lib/channel');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

async function handleTranslate(req, res) {
  try {
    const body = await readJsonBody(req);
    const { text, targetLang = 'hi', sourceLang = 'auto' } = body;
    if (!text || typeof text !== 'string') {
      return sendJson(res, 400, { error: 'Missing text to translate.' });
    }
    const q = encodeURIComponent(text.slice(0, 4500));
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sourceLang)}&tl=${encodeURIComponent(targetLang)}&dt=t&q=${q}`;
    const apiRes = await httpRequest(url);
    if (apiRes.statusCode === 200) {
      const parsed = JSON.parse(apiRes.text);
      const translatedText = Array.isArray(parsed?.[0])
        ? parsed[0].map((part) => part?.[0] || '').join('')
        : text;
      return sendJson(res, 200, { translatedText, targetLang, provider: 'google' });
    }

    // Fallback: free MyMemory API (max ~500 chars per request, good for short chunks)
    const srcPair = sourceLang === 'auto' ? 'en' : sourceLang;
    const mmUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text.slice(0, 480))}&langpair=${encodeURIComponent(srcPair)}|${encodeURIComponent(targetLang)}`;
    const mmRes = await httpRequest(mmUrl);
    if (mmRes.statusCode === 200) {
      const mmJson = JSON.parse(mmRes.text);
      if (mmJson?.responseData?.translatedText) {
        return sendJson(res, 200, { translatedText: mmJson.responseData.translatedText, targetLang, provider: 'mymemory' });
      }
    }

    return sendJson(res, 502, { error: 'Translation service temporarily unavailable.' });
  } catch (err) {
    return sendJson(res, 500, { error: err.message || 'Translation failed.' });
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    return res.end();
  }

  if (url.pathname === '/api/transcript' && req.method === 'GET') {
    const videoParam = url.searchParams.get('v') || '';
    const langParam = url.searchParams.get('lang') || '';
    if (!videoParam) {
      return sendJson(res, 400, { error: 'Please provide a YouTube URL or video ID.' });
    }
    try {
      const data = await fetchTranscriptBundle(videoParam, langParam);
      return sendJson(res, 200, data);
    } catch (err) {
      return sendJson(res, err.statusCode || 500, { error: err.message || 'Failed to fetch transcript.' });
    }
  }

  if (url.pathname === '/api/translate' && req.method === 'POST') {
    return handleTranslate(req, res);
  }

  if (url.pathname === '/api/playlist' && req.method === 'GET') {
    const listParam = url.searchParams.get('list') || '';
    if (!listParam) {
      return sendJson(res, 400, { error: 'Please provide a YouTube playlist URL or ID.' });
    }
    try {
      const data = await fetchPlaylistBundle(listParam);
      return sendJson(res, 200, data);
    } catch (err) {
      return sendJson(res, err.statusCode || 500, { error: err.message || 'Failed to fetch playlist.' });
    }
  }

  if (url.pathname === '/api/channel' && req.method === 'GET') {
    const urlParam = url.searchParams.get('url') || url.searchParams.get('c') || '';
    if (!urlParam) {
      return sendJson(res, 400, { error: 'Please provide a YouTube channel URL or @handle.' });
    }
    try {
      const data = await fetchChannelBundle(urlParam);
      return sendJson(res, 200, data);
    } catch (err) {
      return sendJson(res, err.statusCode || 500, { error: err.message || 'Failed to fetch channel videos.' });
    }
  }

  // Static files
  let safePath = path.normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, '');
  if (safePath === '/' || safePath === '\\') safePath = '/index.html';
  const filePath = path.join(PUBLIC_DIR, safePath);

  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      if (err.code === 'ENOENT') {
        fs.readFile(path.join(PUBLIC_DIR, 'index.html'), (err2, indexHtml) => {
          if (err2) {
            res.writeHead(404);
            return res.end('Not Found');
          }
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(indexHtml);
        });
        return;
      }
      res.writeHead(500);
      return res.end('Server Error');
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(content);
  });
});

server.listen(PORT, () => {
  console.log(`\n🚀 TubeScript (Free YouTube to Transcript) running at http://localhost:${PORT}\n`);
});
