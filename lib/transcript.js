const https = require('https');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// Lightweight in-memory TTL cache for instant repeat lookups (free, zero DB)
const CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_CACHE_ENTRIES = 100;
const transcriptCache = new Map();

function getCached(key) {
  const entry = transcriptCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    transcriptCache.delete(key);
    return null;
  }
  return entry.data;
}

function setCached(key, data) {
  if (transcriptCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = transcriptCache.keys().next().value;
    if (oldestKey) transcriptCache.delete(oldestKey);
  }
  transcriptCache.set(key, { data, expiresAt: Date.now() + CACHE_TTL_MS });
}

function extractVideoId(input) {
  if (!input) return null;
  const trimmed = String(input).trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const url = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    if (url.hostname === 'youtu.be') {
      const id = url.pathname.replace('/', '').slice(0, 11);
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    const v = url.searchParams.get('v');
    if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
    const match = url.pathname.match(/\/(?:embed|shorts|live|v)\/([a-zA-Z0-9_-]{11})/);
    if (match) return match[1];
  } catch {
    // fallback regex below
  }
  const fallback = trimmed.match(/([a-zA-Z0-9_-]{11})/);
  return fallback ? fallback[1] : null;
}

function httpRequest(urlString, options = {}, body = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlString);
    const req = https.request(
      {
        hostname: url.hostname,
        path: url.pathname + url.search,
        method: options.method || 'GET',
        headers: {
          'User-Agent': UA,
          'Accept-Language': 'en-US,en;q=0.9',
          ...(options.headers || {}),
        },
        timeout: options.timeout || 12000,
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          const redirectUrl = new URL(res.headers.location, urlString).toString();
          res.resume();
          return resolve(httpRequest(redirectUrl, options, body));
        }
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            text: Buffer.concat(chunks).toString('utf8'),
          });
        });
      }
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy(new Error('Request timed out'));
    });
    if (body) req.write(body);
    req.end();
  });
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\u200b/g, '')
    .replace(/\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Normalize overlapping/too-long durations for accurate SRT/VTT & sync
function normalizeSegments(rawSegments) {
  const cleaned = rawSegments
    .map((s) => ({
      start: Math.max(0, Number(s.start) || 0),
      duration: Math.max(0.4, Number(s.duration) || 2.5),
      text: decodeHtmlEntities(s.text),
    }))
    .filter((s) => s.text.length > 0)
    .sort((a, b) => a.start - b.start);

  // Deduplicate exact overlapping rolling auto-caption duplicates
  const deduped = [];
  for (let i = 0; i < cleaned.length; i++) {
    const cur = cleaned[i];
    const prev = deduped[deduped.length - 1];
    if (prev && prev.text.toLowerCase() === cur.text.toLowerCase() && Math.abs(cur.start - prev.start) < 1.2) {
      continue;
    }
    deduped.push(cur);
  }

  for (let i = 0; i < deduped.length; i++) {
    const next = deduped[i + 1];
    if (next) {
      const gap = next.start - deduped[i].start;
      if (gap > 0.2 && deduped[i].duration > gap) {
        deduped[i].duration = Math.max(0.4, Number((gap - 0.04).toFixed(3)));
      }
    }
    deduped[i].start = Number(deduped[i].start.toFixed(3));
    deduped[i].duration = Number(deduped[i].duration.toFixed(3));
  }
  return deduped;
}

function parseJson3(raw) {
  const data = JSON.parse(raw);
  const events = Array.isArray(data.events) ? data.events : [];
  const segments = [];
  for (const ev of events) {
    if (!ev.segs) continue;
    const text = ev.segs.map((s) => s.utf8 || '').join('');
    if (!text.trim()) continue;
    segments.push({
      start: (ev.tStartMs || 0) / 1000,
      duration: (ev.dDurationMs || 2500) / 1000,
      text,
    });
  }
  return normalizeSegments(segments);
}

function parseXmlCaptions(xml) {
  const segments = [];
  const textTagRegex = /<text\s+[^>]*start="([\d.]+)"(?:[^>]*dur="([\d.]+)")?[^>]*>([\s\S]*?)<\/text>/gi;
  let m;
  while ((m = textTagRegex.exec(xml)) !== null) {
    const text = m[3].replace(/<[^>]+>/g, '');
    if (!text.trim()) continue;
    segments.push({
      start: parseFloat(m[1]) || 0,
      duration: parseFloat(m[2]) || 2.5,
      text,
    });
  }
  if (segments.length > 0) return normalizeSegments(segments);

  const pTagRegex = /<p\s+[^>]*t="(\d+)"(?:[^>]*d="(\d+)")?[^>]*>([\s\S]*?)<\/p>/gi;
  while ((m = pTagRegex.exec(xml)) !== null) {
    const text = m[3].replace(/<[^>]+>/g, '');
    if (!text.trim()) continue;
    segments.push({
      start: (parseInt(m[1], 10) || 0) / 1000,
      duration: (parseInt(m[2], 10) || 2500) / 1000,
      text,
    });
  }
  return normalizeSegments(segments);
}

async function fetchOembed(videoId) {
  try {
    const url = `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&format=json`;
    const res = await httpRequest(url, { timeout: 6000 });
    if (res.statusCode === 200) {
      const json = JSON.parse(res.text);
      return {
        title: json.title || 'YouTube Video',
        author: json.author_name || '',
        thumbnail: json.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      };
    }
  } catch {
    // ignore oembed failure
  }
  return {
    title: 'YouTube Video',
    author: '',
    thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
  };
}

async function fetchPlayerResponseViaInnertube(videoId) {
  const clients = [
    {
      context: {
        client: {
          clientName: 'ANDROID',
          clientVersion: '20.10.38',
          hl: 'en',
          gl: 'US',
        },
      },
      headers: {
        'Content-Type': 'application/json',
        'X-YouTube-Client-Name': '3',
        'X-YouTube-Client-Version': '20.10.38',
        'User-Agent': 'com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip',
      },
    },
    {
      context: {
        client: {
          clientName: 'IOS',
          clientVersion: '20.10.38',
          deviceModel: 'iPhone16,2',
          hl: 'en',
          gl: 'US',
        },
      },
      headers: {
        'Content-Type': 'application/json',
        'X-YouTube-Client-Name': '5',
        'X-YouTube-Client-Version': '20.10.38',
        'User-Agent': 'com.google.ios.youtube/20.10.38 (iPhone16,2; U; CPU iOS 18_1 like Mac OS X)',
      },
    },
    {
      context: {
        client: {
          clientName: 'TVHTML5_SIMPLY_EMBEDDED_PLAYER',
          clientVersion: '2.0',
          hl: 'en',
          gl: 'US',
        },
        thirdParty: {
          embedUrl: 'https://www.youtube.com/',
        },
      },
      headers: {
        'Content-Type': 'application/json',
        'X-YouTube-Client-Name': '85',
        'X-YouTube-Client-Version': '2.0',
      },
    },
    {
      context: {
        client: {
          clientName: 'WEB',
          clientVersion: '2.20250301.01.00',
          hl: 'en',
          gl: 'US',
        },
      },
      headers: {
        'Content-Type': 'application/json',
      },
    },
  ];

  for (const cfg of clients) {
    try {
      const payload = JSON.stringify({ context: cfg.context, videoId });
      const res = await httpRequest(
        'https://www.youtube.com/youtubei/v1/player?prettyPrint=false',
        { method: 'POST', headers: cfg.headers, timeout: 9000 },
        payload
      );
      if (res.statusCode === 200) {
        const json = JSON.parse(res.text);
        const tracks = json?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
        if (Array.isArray(tracks) && tracks.length > 0) {
          return {
            tracks,
            videoDetails: json.videoDetails || {},
          };
        }
      }
    } catch {
      // try next client
    }
  }
  return null;
}

async function fetchPlayerResponseFromWatchPage(videoId) {
  const res = await httpRequest(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`, {
    headers: {
      Cookie: 'CONSENT=YES+cb.20210328-17-p0.en+FX+417;',
    },
    timeout: 12000,
  });
  if (res.statusCode !== 200) return null;

  const html = res.text;
  const marker = 'ytInitialPlayerResponse = ';
  const idx = html.indexOf(marker);
  if (idx === -1) return null;

  const start = html.indexOf('{', idx + marker.length);
  if (start === -1) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  let end = -1;
  for (let i = start; i < html.length; i++) {
    const ch = html[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
    } else {
      if (ch === '"') inString = true;
      else if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) {
          end = i + 1;
          break;
        }
      }
    }
  }
  if (end === -1) return null;

  try {
    const json = JSON.parse(html.slice(start, end));
    const tracks = json?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
    if (Array.isArray(tracks) && tracks.length > 0) {
      return {
        tracks,
        videoDetails: json.videoDetails || {},
      };
    }
  } catch {
    return null;
  }
  return null;
}

async function fetchTranscriptSegments(trackBaseUrl) {
  const jsonUrl = trackBaseUrl.includes('fmt=') ? trackBaseUrl : `${trackBaseUrl}&fmt=json3`;
  const resJson = await httpRequest(jsonUrl, { timeout: 9000 });
  if (resJson.statusCode === 200 && resJson.text.trim().startsWith('{')) {
    const segs = parseJson3(resJson.text);
    if (segs.length > 0) return segs;
  }

  const cleanUrl = trackBaseUrl.replace(/&fmt=[^&]+/g, '');
  const resXml = await httpRequest(cleanUrl, { timeout: 9000 });
  if (resXml.statusCode === 200 && resXml.text.trim().length > 0) {
    const segs = parseXmlCaptions(resXml.text);
    if (segs.length > 0) return segs;
  }

  throw new Error('Could not parse caption track data.');
}

async function fetchTranscriptViaSupadata(videoId, requestedLang = '') {
  const apiKey = process.env.SUPADATA_API_KEY;
  if (!apiKey) return null;
  try {
    const langQuery = requestedLang ? `&lang=${encodeURIComponent(requestedLang)}` : '';
    const url = `https://api.supadata.ai/v1/youtube/transcript?videoId=${encodeURIComponent(videoId)}${langQuery}`;
    const res = await httpRequest(url, {
      headers: { 'x-api-key': apiKey },
      timeout: 12000,
    });
    if (res.statusCode !== 200) return null;
    const json = JSON.parse(res.text);
    const items = Array.isArray(json.content) ? json.content : [];
    if (!items.length) return null;
    const segments = normalizeSegments(
      items.map((it) => ({
        start: (it.offset || 0) / 1000,
        duration: (it.duration || 2500) / 1000,
        text: it.text || '',
      }))
    );
    return {
      segments,
      lang: json.lang || requestedLang || 'en',
      availableLangs: Array.isArray(json.availableLangs) ? json.availableLangs : [],
    };
  } catch {
    return null;
  }
}

async function fetchTranscriptBundle(input, requestedLang = '') {
  const videoId = extractVideoId(input);
  if (!videoId) {
    const err = new Error('Invalid YouTube URL or video ID. Please paste a valid youtube.com or youtu.be link.');
    err.statusCode = 400;
    throw err;
  }

  const cacheKey = `${videoId}:${requestedLang || 'default'}`;
  const cached = getCached(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  const startedAt = Date.now();
  const [oembed, playerInnertube] = await Promise.all([
    fetchOembed(videoId),
    fetchPlayerResponseViaInnertube(videoId),
  ]);

  let player = playerInnertube;
  if (!player) {
    player = await fetchPlayerResponseFromWatchPage(videoId);
  }

  if (!player || !player.tracks || player.tracks.length === 0) {
    // Cloud IP fallback: optional free-tier Supadata API (set SUPADATA_API_KEY in Vercel env)
    const fallback = await fetchTranscriptViaSupadata(videoId, requestedLang);
    if (fallback && fallback.segments.length > 0) {
      const langs = fallback.availableLangs.length
        ? fallback.availableLangs.map((code) => ({ languageCode: code, name: code, isAutoGenerated: false }))
        : [{ languageCode: fallback.lang, name: fallback.lang, isAutoGenerated: false }];
      const result = {
        videoId,
        title: oembed.title,
        author: oembed.author,
        durationSeconds: 0,
        thumbnail: oembed.thumbnail,
        currentLanguage: fallback.lang,
        currentLanguageName: fallback.lang,
        isAutoGenerated: false,
        languages: langs,
        segments: fallback.segments,
        fetchMs: Date.now() - startedAt,
        cached: false,
        provider: 'supadata',
      };
      setCached(cacheKey, result);
      return result;
    }

    const hint = process.env.SUPADATA_API_KEY
      ? 'No public captions found for this video.'
      : 'YouTube blocked this cloud server IP from reading captions. Add a free SUPADATA_API_KEY in Vercel Environment Variables (or run locally / use Import SRT).';
    const err = new Error(hint);
    err.statusCode = 404;
    throw err;
  }

  const tracks = player.tracks.map((t) => ({
    languageCode: t.languageCode,
    name: t.name?.simpleText || t.name?.runs?.map((r) => r.text).join('') || t.languageCode,
    isAutoGenerated: t.kind === 'asr',
    baseUrl: t.baseUrl,
  }));

  let chosen = null;
  if (requestedLang) {
    chosen = tracks.find((t) => t.languageCode === requestedLang);
  }
  if (!chosen) {
    chosen =
      tracks.find((t) => t.languageCode.startsWith('en') && !t.isAutoGenerated) ||
      tracks.find((t) => t.languageCode.startsWith('en')) ||
      tracks[0];
  }

  const segments = await fetchTranscriptSegments(chosen.baseUrl);
  const vd = player.videoDetails || {};

  const result = {
    videoId,
    title: vd.title || oembed.title,
    author: vd.author || oembed.author,
    durationSeconds: Number(vd.lengthSeconds || 0),
    thumbnail: oembed.thumbnail,
    currentLanguage: chosen.languageCode,
    currentLanguageName: chosen.name,
    isAutoGenerated: chosen.isAutoGenerated,
    languages: tracks.map(({ baseUrl, ...rest }) => rest),
    segments,
    fetchMs: Date.now() - startedAt,
    cached: false,
  };

  setCached(cacheKey, result);
  return result;
}

module.exports = {
  extractVideoId,
  fetchTranscriptBundle,
  httpRequest,
};
