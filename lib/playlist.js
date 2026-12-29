const { httpRequest } = require('./transcript');

const PLAYLIST_CACHE_TTL = 15 * 60 * 1000;
const playlistCache = new Map();

function extractPlaylistId(input) {
  if (!input) return null;
  const trimmed = String(input).trim();
  if (/^(PL|UU|LL|RD|OL)[a-zA-Z0-9_-]{10,}$/.test(trimmed)) return trimmed;
  try {
    const url = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    const list = url.searchParams.get('list');
    if (list && /^[a-zA-Z0-9_-]{10,}$/.test(list)) return list;
  } catch {
    // ignore
  }
  const match = trimmed.match(/[?&]list=([a-zA-Z0-9_-]{10,})/);
  return match ? match[1] : null;
}

function extractJsonObjectAfter(html, marker) {
  const idx = html.indexOf(marker);
  if (idx === -1) return null;
  const start = html.indexOf('{', idx + marker.length);
  if (start === -1) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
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
          try {
            return JSON.parse(html.slice(start, i + 1));
          } catch {
            return null;
          }
        }
      }
    }
  }
  return null;
}

function collectPlaylistVideos(node, videos = [], seen = new Set()) {
  if (!node || typeof node !== 'object') return videos;
  if (Array.isArray(node)) {
    for (const item of node) collectPlaylistVideos(item, videos, seen);
    return videos;
  }

  // Newer YouTube playlist UI (2025/2026): lockupViewModel
  const lv = node.lockupViewModel;
  if (lv && typeof lv.contentId === 'string' && /^[a-zA-Z0-9_-]{11}$/.test(lv.contentId)) {
    const videoId = lv.contentId;
    if (!seen.has(videoId)) {
      seen.add(videoId);
      const title =
        lv.metadata?.lockupMetadataViewModel?.title?.content ||
        `Video ${videoId}`;
      const author =
        lv.metadata?.lockupMetadataViewModel?.metadata?.contentMetadataViewModel?.metadataRows?.[0]?.metadataParts?.[0]?.text?.content ||
        '';
      const thumb =
        lv.contentImage?.thumbnailViewModel?.image?.sources?.[0]?.url ||
        `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
      let duration = '';
      const overlays = lv.contentImage?.thumbnailViewModel?.overlays || [];
      for (const ov of overlays) {
        const badges = ov?.thumbnailBottomOverlayViewModel?.badges || [];
        for (const b of badges) {
          if (b?.thumbnailBadgeViewModel?.text) {
            duration = b.thumbnailBadgeViewModel.text;
            break;
          }
        }
        if (duration) break;
      }
      videos.push({ videoId, title, author, duration, thumbnail: thumb });
    }
    return videos;
  }

  const r = node.playlistVideoRenderer || node.playlistPanelVideoRenderer;
  if (r && r.videoId) {
    if (!seen.has(r.videoId)) {
      seen.add(r.videoId);
      const title =
        r.title?.runs?.map((x) => x.text).join('') ||
        r.title?.simpleText ||
        `Video ${r.videoId}`;
      const author =
        r.shortBylineText?.runs?.map((x) => x.text).join('') ||
        r.longBylineText?.runs?.map((x) => x.text).join('') ||
        '';
      const duration =
        r.lengthText?.simpleText ||
        r.lengthText?.runs?.map((x) => x.text).join('') ||
        '';
      const thumb =
        r.thumbnail?.thumbnails?.[0]?.url ||
        `https://i.ytimg.com/vi/${r.videoId}/hqdefault.jpg`;
      videos.push({ videoId: r.videoId, title, author, duration, thumbnail: thumb });
    }
    return videos;
  }

  for (const key of Object.keys(node)) {
    collectPlaylistVideos(node[key], videos, seen);
  }
  return videos;
}

async function fetchPlaylistViaInnertube(playlistId) {
  try {
    const payload = JSON.stringify({
      context: {
        client: {
          clientName: 'WEB',
          clientVersion: '2.20250301.01.00',
          hl: 'en',
          gl: 'US',
        },
      },
      browseId: `VL${playlistId}`,
    });
    const res = await httpRequest(
      'https://www.youtube.com/youtubei/v1/browse?prettyPrint=false',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        timeout: 12000,
      },
      payload
    );
    if (res.statusCode === 200) {
      return JSON.parse(res.text);
    }
  } catch {
    // fallback to HTML
  }
  return null;
}

async function fetchPlaylistBundle(input) {
  const playlistId = extractPlaylistId(input);
  if (!playlistId) {
    const err = new Error('Invalid YouTube playlist URL or ID.');
    err.statusCode = 400;
    throw err;
  }

  const cached = playlistCache.get(playlistId);
  if (cached && Date.now() < cached.expiresAt) {
    return { ...cached.data, cached: true };
  }

  // Strategy 1: Innertube browse API (reliable & fast)
  let data = await fetchPlaylistViaInnertube(playlistId);
  let videos = data ? collectPlaylistVideos(data) : [];

  // Strategy 2: HTML playlist page fallback
  if (!videos.length) {
    const url = `https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}`;
    const res = await httpRequest(url, {
      headers: {
        Cookie: 'CONSENT=YES+cb.20210328-17-p0.en+FX+417;',
      },
      timeout: 15000,
    });
    if (res.statusCode === 200) {
      data =
        extractJsonObjectAfter(res.text, 'var ytInitialData = ') ||
        extractJsonObjectAfter(res.text, 'ytInitialData = ');
      if (data) videos = collectPlaylistVideos(data);
    }
  }

  if (!videos.length) {
    const err = new Error('No public videos found in this playlist. Make sure the playlist is Public or Unlisted (not Private / Mix).');
    err.statusCode = 404;
    throw err;
  }

  const title =
    data?.metadata?.playlistMetadataRenderer?.title ||
    data?.header?.playlistHeaderRenderer?.title?.simpleText ||
    'YouTube Playlist';
  const author =
    data?.header?.playlistHeaderRenderer?.ownerText?.runs?.map((r) => r.text).join('') ||
    videos[0]?.author ||
    '';

  const result = {
    playlistId,
    title,
    author,
    videoCount: videos.length,
    videos: videos.slice(0, 100), // keep first 100 videos for fast free performance
    cached: false,
  };

  playlistCache.set(playlistId, { data: result, expiresAt: Date.now() + PLAYLIST_CACHE_TTL });
  return result;
}

module.exports = { extractPlaylistId, fetchPlaylistBundle };
