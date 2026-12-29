const { httpRequest } = require('./transcript');
const { fetchPlaylistBundle } = require('./playlist');

const CHANNEL_CACHE_TTL = 15 * 60 * 1000;
const channelIdCache = new Map();

function isChannelInput(input) {
  if (!input) return false;
  const s = String(input).trim();
  if (/^UC[a-zA-Z0-9_-]{20,}$/.test(s)) return true;
  if (/^@[a-zA-Z0-9_.-]{2,}$/.test(s)) return true;
  try {
    const url = new URL(s.startsWith('http') ? s : `https://${s}`);
    if (!url.hostname.includes('youtube.com')) return false;
    return /^\/(?:@[^/]+|channel\/UC[a-zA-Z0-9_-]+|c\/[^/]+|user\/[^/]+)/i.test(url.pathname);
  } catch {
    return false;
  }
}

async function resolveChannelId(input) {
  const s = String(input).trim();
  if (/^UC[a-zA-Z0-9_-]{20,}$/.test(s)) return s;

  const directMatch = s.match(/\/channel\/(UC[a-zA-Z0-9_-]{20,})/);
  if (directMatch) return directMatch[1];

  const cached = channelIdCache.get(s.toLowerCase());
  if (cached && Date.now() < cached.expiresAt) return cached.channelId;

  let pageUrl = s;
  if (s.startsWith('@')) {
    pageUrl = `https://www.youtube.com/${s}`;
  } else if (!s.startsWith('http')) {
    pageUrl = `https://www.youtube.com/${s.replace(/^\//, '')}`;
  }

  const res = await httpRequest(pageUrl, {
    headers: { Cookie: 'CONSENT=YES+cb.20210328-17-p0.en+FX+417;' },
    timeout: 12000,
  });

  if (res.statusCode !== 200) {
    const err = new Error('Could not open YouTube channel page.');
    err.statusCode = 502;
    throw err;
  }

  const html = res.text;
  const m =
    html.match(/"externalId":"(UC[a-zA-Z0-9_-]{20,})"/) ||
    html.match(/<meta\s+itemprop="channelId"\s+content="(UC[a-zA-Z0-9_-]{20,})"/) ||
    html.match(/https:\/\/www\.youtube\.com\/channel\/(UC[a-zA-Z0-9_-]{20,})/);

  if (!m) {
    const err = new Error('Could not find YouTube Channel ID for that URL.');
    err.statusCode = 404;
    throw err;
  }

  const channelId = m[1];
  channelIdCache.set(s.toLowerCase(), { channelId, expiresAt: Date.now() + CHANNEL_CACHE_TTL });
  return channelId;
}

async function fetchChannelBundle(input) {
  const channelId = await resolveChannelId(input);
  // Every YouTube channel's "All Uploads" playlist is UU + channelId.slice(2)
  const uploadsPlaylistId = 'UU' + channelId.slice(2);
  const bundle = await fetchPlaylistBundle(uploadsPlaylistId);
  return {
    ...bundle,
    channelId,
    isChannel: true,
    title: bundle.title === 'YouTube Playlist' ? `Channel Uploads (${channelId})` : bundle.title,
  };
}

module.exports = { isChannelInput, fetchChannelBundle };
