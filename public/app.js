(() => {
  const HISTORY_KEY = 'tubescript_recent_v1';
  const THEME_KEY = 'tubescript_theme_v1';
  const STOP_WORDS = new Set([
    'the','and','for','that','this','with','you','are','was','were','have','has','had','not','but','from','they','their','there','what','when','where','which','who','will','would','could','should','about','into','than','then','them','these','those','just','like','really','very','some','more','most','also','only','over','such','here','your','our','its','been','being','can','did','does','doing','done','all','any','one','two','out','now','how','why','got','get','going','gonna','know','think','thing','things','make','way','well','time','much','many','even','still','back','because','through','before','after','right','yeah','okay','well','actually'
  ]);

  const state = {
    videoId: null,
    title: '',
    author: '',
    durationSeconds: 0,
    languages: [],
    currentLanguage: '',
    segments: [],
    originalSegments: [],
    showTimestamps: true,
    paragraphMode: false,
    trimMode: false,
    searchQuery: '',
    activeIndex: -1,
    player: null,
    playerReady: false,
    syncTimer: null,
  };

  const AI_PROMPTS = [
    { label: 'Summary', prompt: 'Summarize the following YouTube transcript clearly in a short TL;DR followed by 5 bullet points:\n\n' },
    { label: 'Key Points', prompt: 'Extract the most important key takeaways and actionable insights from this YouTube transcript:\n\n' },
    { label: 'Study Notes', prompt: 'Convert this YouTube transcript into structured study notes with clear headings and concise bullets:\n\n' },
    { label: 'Cornell Notes', prompt: 'Turn this YouTube transcript into Cornell Notes format (Cue Column, Main Notes, Summary):\n\n' },
    { label: 'Quiz & Q&A', prompt: 'Create 8 quiz questions with answers based on this YouTube transcript:\n\n' },
    { label: 'Quotes', prompt: 'Pull out the 6 most insightful or memorable verbatim quotes from this YouTube transcript:\n\n' },
    { label: 'X Thread', prompt: 'Write an engaging Twitter/X thread (hook + 6–8 punchy tweets) based on this YouTube transcript:\n\n' },
    { label: 'LinkedIn Post', prompt: 'Write a crisp, high-value LinkedIn post summarizing the best lesson from this YouTube transcript:\n\n' },
    { label: 'Blog Draft', prompt: 'Turn this YouTube transcript into a clean, SEO-friendly blog article with headings:\n\n' },
  ];

  const $ = (id) => document.getElementById(id);
  const el = {
    menuToggle: $('menuToggle'),
    dropdownMenu: $('dropdownMenu'),
    themeToggle: $('themeToggle'),
    themeIcon: $('themeIcon'),
    heroForm: $('heroForm'),
    heroUrlInput: $('heroUrlInput'),
    heroSubmitBtn: $('heroSubmitBtn'),
    heroError: $('heroError'),
    secondaryForm: $('secondaryForm'),
    secondaryUrlInput: $('secondaryUrlInput'),
    historyBar: $('historyBar'),
    historyList: $('historyList'),
    clearHistoryBtn: $('clearHistoryBtn'),
    loadingSkeleton: $('loadingSkeleton'),
    playlistWorkspace: $('playlistWorkspace'),
    playlistCountBadge: $('playlistCountBadge'),
    playlistTitle: $('playlistTitle'),
    playlistMeta: $('playlistMeta'),
    playlistSelectAllBtn: $('playlistSelectAllBtn'),
    playlistClearBtn: $('playlistClearBtn'),
    playlistExtractBtn: $('playlistExtractBtn'),
    playlistProgressWrap: $('playlistProgressWrap'),
    playlistProgressText: $('playlistProgressText'),
    playlistProgressBar: $('playlistProgressBar'),
    exportPlaylistTxtBtn: $('exportPlaylistTxtBtn'),
    exportPlaylistMdBtn: $('exportPlaylistMdBtn'),
    exportPlaylistJsonBtn: $('exportPlaylistJsonBtn'),
    exportPlaylistZipBtn: $('exportPlaylistZipBtn'),
    playlistGrid: $('playlistGrid'),
    workspace: $('workspace'),
    speedBadge: $('speedBadge'),
    videoTitle: $('videoTitle'),
    videoMeta: $('videoMeta'),
    shareLinkBtn: $('shareLinkBtn'),
    openOnYoutube: $('openOnYoutube'),
    playerPlaceholder: $('playerPlaceholder'),
    autoScrollToggle: $('autoScrollToggle'),
    statWords: $('statWords'),
    statReadTime: $('statReadTime'),
    statWpm: $('statWpm'),
    localSummary: $('localSummary'),
    keywordChips: $('keywordChips'),
    quickPromptGrid: $('quickPromptGrid'),
    searchInput: $('searchInput'),
    searchCount: $('searchCount'),
    languageSelect: $('languageSelect'),
    translateSelect: $('translateSelect'),
    translateBtn: $('translateBtn'),
    copyBtn: $('copyBtn'),
    downloadTxtBtn: $('downloadTxtBtn'),
    downloadMdBtn: $('downloadMdBtn'),
    downloadSrtBtn: $('downloadSrtBtn'),
    downloadVttBtn: $('downloadVttBtn'),
    downloadJsonBtn: $('downloadJsonBtn'),
    toggleTimestampsBtn: $('toggleTimestampsBtn'),
    toggleViewBtn: $('toggleViewBtn'),
    editModeBtn: $('editModeBtn'),
    cleanNoiseBtn: $('cleanNoiseBtn'),
    restoreBtn: $('restoreBtn'),
    trimBanner: $('trimBanner'),
    removedCount: $('removedCount'),
    transcriptBody: $('transcriptBody'),
    backToTopSearch: $('backToTopSearch'),
    pasteModal: $('pasteModal'),
    openPasteModalNav: $('openPasteModalNav'),
    openPasteModalHero: $('openPasteModalHero'),
    openPasteModalMenu: $('openPasteModalMenu'),
    closePasteModal: $('closePasteModal'),
    cancelPasteModal: $('cancelPasteModal'),
    srtFileInput: $('srtFileInput'),
    pasteTitleInput: $('pasteTitleInput'),
    pasteTextarea: $('pasteTextarea'),
    loadPasteBtn: $('loadPasteBtn'),
    toast: $('toast'),
  };

  let toastTimer = null;
  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.toast.hidden = true; }, 2600);
  }

  // Theme
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    el.themeIcon.textContent = theme === 'dark' ? '☀️' : '🌙';
    localStorage.setItem(THEME_KEY, theme);
  }
  const savedTheme = localStorage.getItem(THEME_KEY) || 'light';
  applyTheme(savedTheme);
  el.themeToggle.addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(next);
  });

  // History (localStorage)
  function getHistory() {
    try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); } catch { return []; }
  }
  function saveHistoryItem(item) {
    if (!item.videoId) return;
    const list = getHistory().filter((x) => x.videoId !== item.videoId);
    list.unshift({ videoId: item.videoId, title: item.title || item.videoId });
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, 10)));
    renderHistory();
  }
  function renderHistory() {
    const list = getHistory();
    if (!list.length) {
      el.historyBar.hidden = true;
      return;
    }
    el.historyBar.hidden = false;
    el.historyList.innerHTML = list
      .map((x) => `<button type="button" class="history-chip" data-hvid="${escapeHtml(x.videoId)}" title="${escapeHtml(x.title)}">${escapeHtml(x.title)}</button>`)
      .join('');
  }
  el.historyList.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-hvid]');
    if (!btn) return;
    const id = btn.dataset.hvid;
    el.heroUrlInput.value = `https://www.youtube.com/watch?v=${id}`;
    fetchTranscript(id);
  });
  el.clearHistoryBtn.addEventListener('click', () => {
    localStorage.removeItem(HISTORY_KEY);
    renderHistory();
    showToast('History cleared.');
  });

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${pad(m)}:${pad(r)}` : `${pad(m)}:${pad(r)}`;
  }

  function formatSrtTime(sec, sep = ',') {
    const msTotal = Math.max(0, Math.round((sec || 0) * 1000));
    const h = Math.floor(msTotal / 3600000);
    const m = Math.floor((msTotal % 3600000) / 60000);
    const s = Math.floor((msTotal % 60000) / 1000);
    const ms = msTotal % 1000;
    const pad = (n, len = 2) => String(n).padStart(len, '0');
    return `${pad(h)}:${pad(m)}:${pad(s)}${sep}${pad(ms, 3)}`;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function highlightText(text, query) {
    const safe = escapeHtml(text);
    if (!query) return safe;
    const escapedQ = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return safe.replace(new RegExp(`(${escapedQ})`, 'gi'), '<mark>$1</mark>');
  }

  function setLoading(loading) {
    el.heroSubmitBtn.disabled = loading;
    el.heroSubmitBtn.querySelector('.btn-label').textContent = loading ? 'Fetching...' : 'Extract Free';
    el.heroSubmitBtn.querySelector('.btn-spinner').hidden = !loading;
    el.loadingSkeleton.hidden = !loading;
    if (loading) el.workspace.hidden = true;
  }

  function showError(msg) {
    el.heroError.hidden = !msg;
    el.heroError.textContent = msg || '';
  }

  function getVisibleSegments() {
    return state.segments.filter((s) => !s.hidden);
  }

  // Free local extractive TL;DR summary + keywords (zero API cost)
  function computeLocalInsights() {
    const visible = getVisibleSegments();
    const fullText = visible.map((s) => s.text).join(' ').trim();
    const wordsArr = fullText.toLowerCase().match(/[a-zA-Z\u0900-\u097F]{3,}/g) || [];
    const totalWords = fullText ? fullText.split(/\s+/).filter(Boolean).length : 0;

    el.statWords.textContent = totalWords.toLocaleString();
    const readMin = Math.max(1, Math.ceil(totalWords / 200));
    el.statReadTime.textContent = totalWords ? `${readMin}m` : '0m';

    const dur = state.durationSeconds || (visible.length ? visible[visible.length - 1].start + (visible[visible.length - 1].duration || 2) : 0);
    el.statWpm.textContent = dur > 5 && totalWords > 0 ? Math.round((totalWords / dur) * 60) : '—';

    // Word frequency
    const freq = new Map();
    for (const w of wordsArr) {
      if (STOP_WORDS.has(w) || w.length < 4) continue;
      freq.set(w, (freq.get(w) || 0) + 1);
    }
    const topKeywords = [...freq.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 7)
      .map(([w]) => w);

    el.keywordChips.innerHTML = topKeywords.length
      ? topKeywords.map((kw) => `<button type="button" class="kw-chip" data-kw="${escapeHtml(kw)}">${escapeHtml(kw)}</button>`).join('')
      : '<span class="kw-label">No repeated keywords yet.</span>';

    // Extractive summary: pick top 2–3 informative segments by keyword score
    if (!visible.length) {
      el.localSummary.textContent = 'No visible transcript lines.';
      return;
    }
    if (visible.length <= 3) {
      el.localSummary.textContent = fullText;
      return;
    }
    const scored = visible.map((s, idx) => {
      const tokens = s.text.toLowerCase().match(/[a-zA-Z\u0900-\u097F]{4,}/g) || [];
      let score = tokens.reduce((sum, t) => sum + (freq.get(t) || 0), 0);
      if (tokens.length > 0) score /= Math.sqrt(tokens.length);
      return { idx, score, text: s.text };
    });
    const topPicks = scored
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .sort((a, b) => a.idx - b.idx)
      .map((x) => x.text.trim());
    el.localSummary.textContent = topPicks.join(' · ');
  }

  function groupIntoParagraphs(visible) {
    const paras = [];
    let current = [];
    for (let i = 0; i < visible.length; i++) {
      current.push(visible[i].text);
      const next = visible[i + 1];
      const gap = next ? next.start - (visible[i].start + (visible[i].duration || 1.5)) : 99;
      const endsSentence = /[.!?]$/.test(visible[i].text.trim());
      if (!next || current.length >= 6 || (endsSentence && gap >= 1.2) || gap >= 2.8) {
        paras.push(current.join(' '));
        current = [];
      }
    }
    return paras;
  }

  function buildPlainText() {
    const visible = getVisibleSegments();
    if (state.paragraphMode) return groupIntoParagraphs(visible).join('\n\n');
    if (state.showTimestamps) return visible.map((s) => `[${formatTime(s.start)}] ${s.text}`).join('\n');
    return visible.map((s) => s.text).join('\n');
  }

  function buildMarkdown() {
    const visible = getVisibleSegments();
    const lines = [
      `# ${state.title || 'YouTube Transcript'}`,
      state.author ? `**Channel:** ${state.author}` : '',
      state.videoId ? `**Source:** https://www.youtube.com/watch?v=${state.videoId}` : '',
      '',
      '## Summary (TL;DR)',
      el.localSummary.textContent || '',
      '',
      '## Transcript',
      '',
      ...visible.map((s) => {
        const ts = formatTime(s.start);
        const link = state.videoId ? `[${ts}](https://youtu.be/${state.videoId}?t=${Math.floor(s.start)})` : `**${ts}**`;
        return `- ${link} ${s.text}`;
      }),
    ];
    return lines.filter((l) => l !== null).join('\n');
  }

  function buildSrt() {
    return getVisibleSegments()
      .map((s, i) => `${i + 1}\n${formatSrtTime(s.start, ',')} --> ${formatSrtTime(s.start + (s.duration || 2.5), ',')}\n${s.text}`)
      .join('\n\n');
  }

  function buildVtt() {
    const body = getVisibleSegments()
      .map((s) => `${formatSrtTime(s.start, '.')} --> ${formatSrtTime(s.start + (s.duration || 2.5), '.')}\n${s.text}`)
      .join('\n\n');
    return `WEBVTT\n\n${body}`;
  }

  function downloadFile(filename, content, type = 'text/plain;charset=utf-8') {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function updateMeta() {
    const visible = getVisibleSegments();
    const hiddenCount = state.segments.length - visible.length;
    const words = visible.reduce((acc, s) => acc + s.text.split(/\s+/).filter(Boolean).length, 0);
    const readMin = Math.max(1, Math.ceil(words / 200));
    const parts = [];
    if (state.author) parts.push(state.author);
    parts.push(`${words.toLocaleString()} words`);
    parts.push(`${readMin} min read`);
    parts.push(`${visible.length} lines`);
    if (hiddenCount > 0) parts.push(`${hiddenCount} hidden`);
    el.videoMeta.textContent = parts.join(' · ');
    el.removedCount.textContent = `${hiddenCount} hidden`;
    el.restoreBtn.hidden = hiddenCount === 0;
  }

  function renderTranscript() {
    updateMeta();
    computeLocalInsights();
    const q = state.searchQuery.trim();
    const visible = state.segments
      .map((seg, idx) => ({ ...seg, origIndex: idx }))
      .filter((s) => !s.hidden);

    el.transcriptBody.classList.toggle('hide-timestamps', !state.showTimestamps);
    el.transcriptBody.classList.toggle('trim-mode', state.trimMode);
    el.trimBanner.hidden = !state.trimMode;

    if (!visible.length) {
      el.transcriptBody.innerHTML = `<div class="empty-state">No visible transcript lines. Click "Restore All" to bring them back.</div>`;
      return;
    }

    let matchCount = 0;
    if (q) {
      const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
      visible.forEach((s) => {
        const m = s.text.match(re);
        if (m) matchCount += m.length;
      });
      el.searchCount.textContent = `${matchCount} hit${matchCount === 1 ? '' : 's'}`;
      el.searchCount.hidden = false;
    } else {
      el.searchCount.hidden = true;
    }

    if (state.paragraphMode) {
      const paras = groupIntoParagraphs(visible);
      el.transcriptBody.innerHTML = `<div class="paragraph-view">${paras.map((p) => `<p>${highlightText(p, q)}</p>`).join('')}</div>`;
      return;
    }

    el.transcriptBody.innerHTML = visible
      .map((s) => {
        const activeClass = s.origIndex === state.activeIndex ? 'active' : '';
        return `
          <div class="transcript-line ${activeClass}" data-index="${s.origIndex}" data-start="${s.start}">
            <span class="ts-badge">${formatTime(s.start)}</span>
            <span class="line-text" title="Click to seek · Double-click to edit">${highlightText(s.text, q)}</span>
            <span class="line-actions">
              ${state.videoId ? `<button type="button" class="copy-ts-btn" data-copyts="${Math.floor(s.start)}" title="Copy YouTube link at ${formatTime(s.start)}">🔗</button>` : ''}
              <button type="button" class="remove-line-btn" data-remove="${s.origIndex}" title="Hide this line">✕</button>
            </span>
          </div>
        `;
      })
      .join('');
  }

  function populateLanguages() {
    if (!state.languages.length) {
      el.languageSelect.innerHTML = '<option value="">Imported Text</option>';
      el.languageSelect.disabled = true;
      return;
    }
    el.languageSelect.disabled = false;
    el.languageSelect.innerHTML = state.languages
      .map((l) => `<option value="${escapeHtml(l.languageCode)}" ${l.languageCode === state.currentLanguage ? 'selected' : ''}>${escapeHtml(l.name)}${l.isAutoGenerated ? ' (Auto)' : ''}</option>`)
      .join('');
  }

  function loadVideoIntoPlayer(videoId) {
    const iframeDiv = document.getElementById('ytPlayer');
    if (!videoId) {
      el.playerPlaceholder.hidden = false;
      if (iframeDiv) iframeDiv.style.display = 'none';
      el.openOnYoutube.hidden = true;
      return;
    }
    el.playerPlaceholder.hidden = true;
    el.openOnYoutube.hidden = false;
    el.openOnYoutube.href = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
    if (iframeDiv) iframeDiv.style.display = 'block';

    if (window.YT && window.YT.Player) {
      if (state.player && state.playerReady && typeof state.player.loadVideoById === 'function') {
        state.player.loadVideoById(videoId);
        return;
      }
      state.player = new window.YT.Player('ytPlayer', {
        videoId,
        playerVars: { rel: 0, modestbranding: 1 },
        events: {
          onReady: () => { state.playerReady = true; startSyncLoop(); },
        },
      });
    }
  }

  window.onYouTubeIframeAPIReady = () => {
    if (state.videoId) loadVideoIntoPlayer(state.videoId);
  };

  function startSyncLoop() {
    clearInterval(state.syncTimer);
    state.syncTimer = setInterval(() => {
      if (!state.player || !state.playerReady || state.paragraphMode) return;
      if (typeof state.player.getCurrentTime !== 'function') return;
      if (typeof state.player.getPlayerState === 'function' && state.player.getPlayerState() !== 1) return;

      const t = state.player.getCurrentTime();
      let found = -1;
      for (let i = 0; i < state.segments.length; i++) {
        if (state.segments[i].hidden) continue;
        if (state.segments[i].start <= t + 0.25) found = i;
        else break;
      }
      if (found !== -1 && found !== state.activeIndex) {
        state.activeIndex = found;
        const prev = el.transcriptBody.querySelector('.transcript-line.active');
        if (prev) prev.classList.remove('active');
        const next = el.transcriptBody.querySelector(`.transcript-line[data-index="${found}"]`);
        if (next) {
          next.classList.add('active');
          if (el.autoScrollToggle.checked) next.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
    }, 300);
  }

  async function fetchTranscript(urlOrId, lang = '') {
    showError('');
    setLoading(true);
    const t0 = performance.now();
    try {
      const qs = new URLSearchParams({ v: urlOrId });
      if (lang) qs.set('lang', lang);
      const res = await fetch(`/api/transcript?${qs.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not fetch transcript.');

      const elapsed = Math.round(performance.now() - t0);
      state.videoId = data.videoId;
      state.title = data.title || 'YouTube Video';
      state.author = data.author || '';
      state.durationSeconds = Number(data.durationSeconds || 0);
      state.languages = data.languages || [];
      state.currentLanguage = data.currentLanguage || '';
      state.segments = (data.segments || []).map((s) => ({ ...s, hidden: false }));
      state.originalSegments = state.segments.map((s) => ({ ...s }));
      state.activeIndex = -1;
      state.searchQuery = '';
      el.searchInput.value = '';
      el.translateSelect.value = '';

      // Update shareable URL query without reload
      const newUrl = new URL(window.location.href);
      newUrl.searchParams.set('v', data.videoId);
      window.history.replaceState({}, '', newUrl);

      el.videoTitle.textContent = state.title;
      el.speedBadge.textContent = data.cached ? `⚡ Instant (cached · ${elapsed}ms)` : `Loaded in ${elapsed}ms`;
      el.speedBadge.hidden = false;
      el.loadingSkeleton.hidden = true;
      el.workspace.hidden = false;

      saveHistoryItem({ videoId: data.videoId, title: data.title });
      populateLanguages();
      renderTranscript();
      loadVideoIntoPlayer(state.videoId);
      el.workspace.scrollIntoView({ behavior: 'smooth', block: 'start' });
      showToast(`Loaded ${state.segments.length} lines in ${elapsed}ms!`);
    } catch (err) {
      el.loadingSkeleton.hidden = true;
      showError(err.message || 'Failed to load transcript.');
    } finally {
      el.heroSubmitBtn.disabled = false;
      el.heroSubmitBtn.querySelector('.btn-label').textContent = 'Extract Free';
      el.heroSubmitBtn.querySelector('.btn-spinner').hidden = true;
    }
  }

  function parseUploadedText(raw) {
    const text = raw.replace(/\r\n/g, '\n').trim();
    if (!text) return [];
    const blocks = text.split(/\n{2,}/);
    const parsed = [];
    const timeRegex = /(\d{2}):(\d{2}):(\d{2})[,.](\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2})[,.](\d{3})/;
    for (const block of blocks) {
      const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
      const tLineIdx = lines.findIndex((l) => timeRegex.test(l));
      if (tLineIdx !== -1) {
        const m = lines[tLineIdx].match(timeRegex);
        const start = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000;
        const end = Number(m[5]) * 3600 + Number(m[6]) * 60 + Number(m[7]) + Number(m[8]) / 1000;
        const content = lines.slice(tLineIdx + 1).join(' ').replace(/<[^>]+>/g, '').trim();
        if (content) parsed.push({ start, duration: Math.max(0.5, end - start), text: content, hidden: false });
      }
    }
    if (parsed.length > 0) return parsed;
    return text.split('\n').map((l) => l.trim()).filter(Boolean).map((line, i) => ({ start: i * 4, duration: 4, text: line, hidden: false }));
  }

  // Init prompts & history
  el.quickPromptGrid.innerHTML = AI_PROMPTS.map((p, i) => `<button type="button" class="prompt-btn" data-prompt-idx="${i}">${escapeHtml(p.label)}</button>`).join('');
  renderHistory();

  // Smart Mode Tabs (Video / Playlist / Channel / Multi-Link)
  const modePlaceholders = {
    video: 'Paste YouTube video link (youtube.com/watch?v=...)',
    playlist: 'Paste YouTube playlist link (youtube.com/playlist?list=...)',
    channel: 'Paste YouTube channel link or @handle (e.g. @mkbhd)',
    multi: 'Paste multiple YouTube links separated by spaces or commas...',
  };
  function setActiveModeTab(mode) {
    document.querySelectorAll('.mode-tab').forEach((t) => {
      t.classList.toggle('active', t.dataset.mode === mode);
    });
    el.heroUrlInput.placeholder = modePlaceholders[mode] || modePlaceholders.video;
  }
  document.querySelectorAll('.mode-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      setActiveModeTab(tab.dataset.mode);
      el.heroUrlInput.focus();
    });
  });

  // Auto-apply SEO route metadata & default tab for dedicated landing paths
  const pathMeta = {
    '/youtube-playlist-to-transcript': {
      mode: 'playlist',
      title: 'YouTube Playlist to Transcript Free — 1-Click Batch & ZIP | TubeScript',
      desc: 'Extract transcripts from an entire YouTube playlist in one click. Download all videos in a single .ZIP, .MD, .TXT, or .JSON for free.',
      h1: 'Extract every video in a <span class="gradient-text">YouTube Playlist</span> to text & ZIP.',
    },
    '/youtube-channel-to-transcript': {
      mode: 'channel',
      title: 'YouTube Channel to Transcript Extractor Free — Bulk ZIP | TubeScript',
      desc: 'Convert any public YouTube @channel into clean transcripts. Batch select uploads and download everything inside one .ZIP file — free.',
      h1: 'Convert any <span class="gradient-text">YouTube Channel</span> into transcripts & ZIP.',
    },
    '/youtube-transcript-zip-downloader': {
      mode: 'playlist',
      title: 'YouTube Transcript ZIP Downloader — Free Bulk Export | TubeScript',
      desc: 'Download 10, 30, or 50+ YouTube transcripts together inside a single .ZIP with an indexed table of contents. 100% client-side & free.',
      h1: 'Bulk download YouTube transcripts in <span class="gradient-text">one .ZIP file</span>.',
    },
    '/youtube-to-srt-converter': {
      mode: 'video',
      title: 'Free YouTube to SRT / VTT Subtitle Converter | TubeScript',
      desc: 'Extract clean, timestamp-accurate SRT and VTT subtitles from any public YouTube video. Inline edit typos and download instantly.',
      h1: 'Free YouTube to <span class="gradient-text">SRT & VTT</span> subtitle converter.',
    },
  };
  const activeRoute = pathMeta[window.location.pathname.replace(/\/+$/, '')];
  if (activeRoute) {
    document.title = activeRoute.title;
    const descTag = document.querySelector('meta[name="description"]');
    if (descTag) descTag.setAttribute('content', activeRoute.desc);
    const h1El = document.querySelector('.hero-title');
    if (h1El) h1El.innerHTML = activeRoute.h1;
    setActiveModeTab(activeRoute.mode);
  }

  // Smart universal dispatcher: handles single video, playlist, channel, AND multi-link lists
  function extractAllVideoIdsFromText(raw) {
    const matches = [];
    const seen = new Set();
    const tokens = String(raw || '').split(/[\s,]+/).map((t) => t.trim()).filter(Boolean);
    for (const t of tokens) {
      let id = null;
      if (/^[a-zA-Z0-9_-]{11}$/.test(t)) id = t;
      else {
        const m = t.match(/(?:v=|youtu\.be\/|embed\/|shorts\/|live\/)([a-zA-Z0-9_-]{11})/);
        if (m) id = m[1];
      }
      if (id && !seen.has(id)) {
        seen.add(id);
        matches.push(id);
      }
    }
    return matches;
  }

  function smartDispatch(rawInput) {
    const val = String(rawInput || '').trim();
    if (!val) return;
    const multiIds = extractAllVideoIdsFromText(val);
    if (multiIds.length >= 2) {
      setActiveModeTab('multi');
      plState.playlistId = 'custom-list';
      plState.title = `Custom Batch (${multiIds.length} videos)`;
      plState.author = 'Multi-Link List';
      plState.videos = multiIds.map((id, i) => ({
        videoId: id,
        title: `Video #${i + 1} (${id})`,
        author: '',
        duration: '',
        thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        selected: true,
        status: 'pending',
        segments: [],
      }));
      el.workspace.hidden = true;
      el.loadingSkeleton.hidden = true;
      el.playlistWorkspace.hidden = false;
      el.playlistProgressWrap.hidden = true;
      renderPlaylist();
      el.playlistWorkspace.scrollIntoView({ behavior: 'smooth', block: 'start' });
      showToast(`Loaded ${multiIds.length} links! Click Extract Selected.`);
      return;
    }
    if (isChannelInput(val)) {
      setActiveModeTab('channel');
      fetchChannel(val);
    } else if (isPlaylistInput(val)) {
      setActiveModeTab('playlist');
      fetchPlaylist(val);
    } else {
      setActiveModeTab('video');
      fetchTranscript(val);
    }
  }

  // One-click Paste from clipboard & auto-extract
  const pasteQuickBtn = document.getElementById('pasteQuickBtn');
  if (pasteQuickBtn) {
    pasteQuickBtn.addEventListener('click', async () => {
      try {
        const text = (await navigator.clipboard.readText()).trim();
        if (!text) return showToast('Clipboard is empty.');
        el.heroUrlInput.value = text;
        smartDispatch(text);
      } catch {
        el.heroUrlInput.focus();
        showToast('Press Ctrl+V to paste your link.');
      }
    });
  }

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !el.workspace.hidden) {
      e.preventDefault();
      el.searchInput.focus();
    } else if (e.key === 'Escape') {
      el.pasteModal.hidden = true;
      el.dropdownMenu.hidden = true;
      if (document.activeElement === el.searchInput && el.searchInput.value) {
        el.searchInput.value = '';
        state.searchQuery = '';
        renderTranscript();
      }
    }
  });

  // Events
  el.menuToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = el.dropdownMenu.hidden;
    el.dropdownMenu.hidden = !open;
    el.menuToggle.setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('click', () => {
    el.dropdownMenu.hidden = true;
    el.menuToggle.setAttribute('aria-expanded', 'false');
  });

  el.heroForm.addEventListener('submit', (e) => {
    e.preventDefault();
    smartDispatch(el.heroUrlInput.value);
  });
  el.secondaryForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = el.secondaryUrlInput.value.trim();
    if (!val) return;
    el.heroUrlInput.value = val;
    smartDispatch(val);
  });
  document.querySelectorAll('.sample-card[data-video]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.video;
      el.heroUrlInput.value = `https://www.youtube.com/watch?v=${id}`;
      fetchTranscript(id);
    });
  });

  el.shareLinkBtn.addEventListener('click', async () => {
    await navigator.clipboard.writeText(window.location.href);
    showToast('Shareable link copied!');
  });
  el.backToTopSearch.addEventListener('click', () => {
    $('hero').scrollIntoView({ behavior: 'smooth' });
    el.heroUrlInput.focus();
  });

  el.languageSelect.addEventListener('change', () => {
    if (state.videoId && el.languageSelect.value) fetchTranscript(state.videoId, el.languageSelect.value);
  });
  el.searchInput.addEventListener('input', () => {
    state.searchQuery = el.searchInput.value;
    renderTranscript();
  });
  el.keywordChips.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-kw]');
    if (!chip) return;
    el.searchInput.value = chip.dataset.kw;
    state.searchQuery = chip.dataset.kw;
    renderTranscript();
  });

  el.toggleTimestampsBtn.addEventListener('click', () => {
    state.showTimestamps = !state.showTimestamps;
    el.toggleTimestampsBtn.classList.toggle('active', state.showTimestamps);
    renderTranscript();
  });
  el.toggleViewBtn.addEventListener('click', () => {
    state.paragraphMode = !state.paragraphMode;
    el.toggleViewBtn.classList.toggle('active', state.paragraphMode);
    renderTranscript();
  });
  el.editModeBtn.addEventListener('click', () => {
    state.trimMode = !state.trimMode;
    el.editModeBtn.classList.toggle('active', state.trimMode);
    renderTranscript();
  });
  el.cleanNoiseBtn.addEventListener('click', () => {
    let removed = 0;
    state.segments.forEach((s) => {
      if (!s.hidden && /^\[.*\]$/.test(s.text.trim())) {
        s.hidden = true;
        removed++;
      } else {
        const cleaned = s.text.replace(/\[(Music|Applause|Laughter|Cheering|Silence|Sound)\]/gi, '').replace(/\s+/g, ' ').trim();
        if (cleaned !== s.text) {
          s.text = cleaned;
          if (!s.text) { s.hidden = true; removed++; }
        }
      }
    });
    renderTranscript();
    showToast(removed > 0 ? `Cleaned ${removed} noise lines!` : 'No noise tags found.');
  });
  el.restoreBtn.addEventListener('click', () => {
    state.segments = state.originalSegments.map((s) => ({ ...s, hidden: false }));
    renderTranscript();
    showToast('Restored original transcript.');
  });

  // Transcript click, copy timestamp link, remove line
  el.transcriptBody.addEventListener('click', async (e) => {
    const copyTs = e.target.closest('[data-copyts]');
    if (copyTs && state.videoId) {
      const sec = copyTs.dataset.copyts;
      await navigator.clipboard.writeText(`https://youtu.be/${state.videoId}?t=${sec}`);
      showToast(`Copied link at ${formatTime(Number(sec))}!`);
      return;
    }
    const removeBtn = e.target.closest('[data-remove]');
    if (removeBtn) {
      const idx = Number(removeBtn.dataset.remove);
      if (state.segments[idx]) { state.segments[idx].hidden = true; renderTranscript(); }
      return;
    }
    const row = e.target.closest('.transcript-line');
    if (row && state.player && state.playerReady && typeof state.player.seekTo === 'function') {
      const start = parseFloat(row.dataset.start) || 0;
      state.activeIndex = Number(row.dataset.index);
      state.player.seekTo(start, true);
      state.player.playVideo();
      renderTranscript();
    }
  });

  // Double-click any line to edit inline
  el.transcriptBody.addEventListener('dblclick', (e) => {
    const textEl = e.target.closest('.line-text');
    const row = e.target.closest('.transcript-line');
    if (!textEl || !row) return;
    const idx = Number(row.dataset.index);
    const updated = window.prompt('Edit transcript line:', state.segments[idx].text);
    if (updated !== null && updated.trim()) {
      state.segments[idx].text = updated.trim();
      renderTranscript();
      showToast('Line updated!');
    }
  });

  el.copyBtn.addEventListener('click', async () => {
    await navigator.clipboard.writeText(buildPlainText());
    showToast('Transcript copied!');
  });
  const safeSlug = () => (state.title || 'transcript').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'transcript';
  el.downloadTxtBtn.addEventListener('click', () => { downloadFile(`${safeSlug()}.txt`, buildPlainText()); showToast('Downloaded .TXT'); });
  el.downloadMdBtn.addEventListener('click', () => { downloadFile(`${safeSlug()}.md`, buildMarkdown(), 'text/markdown;charset=utf-8'); showToast('Downloaded .MD'); });
  el.downloadSrtBtn.addEventListener('click', () => { downloadFile(`${safeSlug()}.srt`, buildSrt()); showToast('Downloaded .SRT'); });
  el.downloadVttBtn.addEventListener('click', () => { downloadFile(`${safeSlug()}.vtt`, buildVtt(), 'text/vtt;charset=utf-8'); showToast('Downloaded .VTT'); });
  el.downloadJsonBtn.addEventListener('click', () => {
    downloadFile(`${safeSlug()}.json`, JSON.stringify({ title: state.title, videoId: state.videoId, segments: getVisibleSegments() }, null, 2), 'application/json');
    showToast('Downloaded .JSON');
  });

  // Accurate chunked free translation
  el.translateBtn.addEventListener('click', async () => {
    const targetLang = el.translateSelect.value;
    if (!targetLang) return showToast('Select a language first.');
    const visible = state.segments.filter((s) => !s.hidden);
    if (!visible.length) return;

    el.translateBtn.disabled = true;
    el.translateBtn.textContent = 'Translating...';
    try {
      const batchSize = 5;
      for (let i = 0; i < visible.length; i += batchSize) {
        const chunk = visible.slice(i, i + batchSize);
        const joined = chunk.map((s) => s.text.replace(/\n/g, ' ')).join('\n');
        const res = await fetch('/api/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: joined, targetLang }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Translation failed');
        const parts = String(data.translatedText || '').split('\n');
        chunk.forEach((seg, idx) => {
          if (parts[idx] && parts[idx].trim()) seg.text = parts[idx].trim();
        });
      }
      renderTranscript();
      showToast(`Translated to ${el.translateSelect.options[el.translateSelect.selectedIndex].text}!`);
    } catch (err) {
      showToast(err.message || 'Translation failed.');
    } finally {
      el.translateBtn.disabled = false;
      el.translateBtn.textContent = 'Translate';
    }
  });

  el.quickPromptGrid.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-prompt-idx]');
    if (!btn) return;
    const item = AI_PROMPTS[Number(btn.dataset.promptIdx)];
    await navigator.clipboard.writeText(item.prompt + getVisibleSegments().map((s) => s.text).join(' '));
    showToast(`Copied "${item.label}" prompt + transcript!`);
  });

  // Modal
  const openModal = () => { el.pasteModal.hidden = false; el.pasteTextarea.focus(); };
  const closeModal = () => { el.pasteModal.hidden = true; };
  el.openPasteModalNav.addEventListener('click', openModal);
  el.openPasteModalHero.addEventListener('click', openModal);
  el.openPasteModalMenu.addEventListener('click', openModal);
  el.closePasteModal.addEventListener('click', closeModal);
  el.cancelPasteModal.addEventListener('click', closeModal);
  el.pasteModal.addEventListener('click', (e) => { if (e.target === el.pasteModal) closeModal(); });

  el.srtFileInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      el.pasteTextarea.value = String(reader.result || '');
      if (!el.pasteTitleInput.value) el.pasteTitleInput.value = file.name.replace(/\.[^.]+$/, '');
    };
    reader.readAsText(file);
  });

  el.loadPasteBtn.addEventListener('click', () => {
    const raw = el.pasteTextarea.value.trim();
    if (!raw) return showToast('Paste text or upload a file first.');
    const segs = parseUploadedText(raw);
    state.videoId = null;
    state.title = el.pasteTitleInput.value.trim() || 'Imported Transcript';
    state.author = 'Uploaded / Pasted';
    state.durationSeconds = 0;
    state.languages = [];
    state.currentLanguage = '';
    state.segments = segs;
    state.originalSegments = segs.map((s) => ({ ...s }));
    state.activeIndex = -1;
    el.videoTitle.textContent = state.title;
    el.speedBadge.textContent = 'Local Import';
    el.speedBadge.hidden = false;
    el.workspace.hidden = false;
    populateLanguages();
    renderTranscript();
    loadVideoIntoPlayer(null);
    closeModal();
    el.workspace.scrollIntoView({ behavior: 'smooth', block: 'start' });
    showToast(`Imported ${segs.length} lines!`);
  });

  // Auto-load shareable URL ?v=..., ?list=..., or ?channel=...
  const params = new URLSearchParams(window.location.search);
  const initialChannel = params.get('channel');
  const initialList = params.get('list');
  const initialV = params.get('v');
  if (initialChannel) {
    el.heroUrlInput.value = initialChannel;
    setActiveModeTab('channel');
    fetchChannel(initialChannel);
  } else if (initialList) {
    el.heroUrlInput.value = `https://www.youtube.com/playlist?list=${initialList}`;
    setActiveModeTab('playlist');
    fetchPlaylist(initialList);
  } else if (initialV) {
    el.heroUrlInput.value = `https://www.youtube.com/watch?v=${initialV}`;
    setActiveModeTab('video');
    fetchTranscript(initialV);
  }

  // ===== PLAYLIST BATCH EXTRACTOR =====
  const plState = {
    playlistId: '',
    title: '',
    author: '',
    videos: [], // { videoId, title, author, duration, thumbnail, selected, status, segments, error }
  };

  function isPlaylistInput(val) {
    const s = String(val || '').trim();
    return /[?&]list=[a-zA-Z0-9_-]{10,}/.test(s) || /^(PL|UU|LL|RD|OL)[a-zA-Z0-9_-]{10,}$/.test(s);
  }

  function isChannelInput(val) {
    const s = String(val || '').trim();
    return /^@[a-zA-Z0-9_.-]{2,}$/.test(s) ||
      /^UC[a-zA-Z0-9_-]{20,}$/.test(s) ||
      /youtube\.com\/(?:@[^/?#]+|channel\/UC[a-zA-Z0-9_-]+|c\/[^/?#]+|user\/[^/?#]+)/i.test(s);
  }

  async function fetchChannel(input) {
    showError('');
    setLoading(true);
    el.playlistWorkspace.hidden = true;
    try {
      const res = await fetch(`/api/channel?url=${encodeURIComponent(input)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load channel videos.');

      plState.playlistId = data.playlistId;
      plState.title = data.title || 'YouTube Channel';
      plState.author = data.author || '';
      plState.videos = (data.videos || []).map((v) => ({
        ...v,
        selected: true,
        status: 'pending',
        segments: [],
      }));

      el.loadingSkeleton.hidden = true;
      el.playlistWorkspace.hidden = false;
      el.playlistProgressWrap.hidden = true;
      renderPlaylist();
      el.playlistWorkspace.scrollIntoView({ behavior: 'smooth', block: 'start' });
      showToast(`Found ${plState.videos.length} uploads from channel!`);
    } catch (err) {
      el.loadingSkeleton.hidden = true;
      showError(err.message || 'Failed to load channel.');
    } finally {
      el.heroSubmitBtn.disabled = false;
      el.heroSubmitBtn.querySelector('.btn-label').textContent = 'Extract Free';
      el.heroSubmitBtn.querySelector('.btn-spinner').hidden = true;
    }
  }

  function renderPlaylist() {
    el.playlistCountBadge.textContent = `${plState.videos.length} videos`;
    el.playlistTitle.textContent = plState.title || 'YouTube Playlist';
    const doneCount = plState.videos.filter((v) => v.status === 'done').length;
    el.playlistMeta.textContent = `${plState.author ? plState.author + ' · ' : ''}${doneCount} extracted · Click any video title to view it below.`;

    const hasDone = doneCount > 0;
    el.exportPlaylistTxtBtn.disabled = !hasDone;
    el.exportPlaylistMdBtn.disabled = !hasDone;
    el.exportPlaylistJsonBtn.disabled = !hasDone;
    el.exportPlaylistZipBtn.disabled = !hasDone;

    el.playlistGrid.innerHTML = plState.videos
      .map((v, idx) => `
        <div class="pl-card">
          <input type="checkbox" class="pl-check" data-plcheck="${idx}" ${v.selected ? 'checked' : ''} />
          <img class="pl-thumb" src="${escapeHtml(v.thumbnail)}" alt="" loading="lazy" />
          <div class="pl-info">
            <button type="button" class="pl-title" data-plopen="${escapeHtml(v.videoId)}" title="Open in Transcript Viewer">${idx + 1}. ${escapeHtml(v.title)}</button>
            <div class="pl-meta">
              ${v.duration ? `<span>${escapeHtml(v.duration)}</span>` : ''}
              <span class="pl-status ${v.status}">${v.status === 'done' ? `✓ ${v.segments.length} lines` : v.status === 'loading' ? 'Loading...' : v.status === 'error' ? 'No captions' : 'Ready'}</span>
            </div>
          </div>
        </div>
      `)
      .join('');
  }

  async function fetchPlaylist(input) {
    showError('');
    setLoading(true);
    el.playlistWorkspace.hidden = true;
    try {
      const res = await fetch(`/api/playlist?list=${encodeURIComponent(input)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load playlist.');

      plState.playlistId = data.playlistId;
      plState.title = data.title || 'YouTube Playlist';
      plState.author = data.author || '';
      plState.videos = (data.videos || []).map((v) => ({
        ...v,
        selected: true,
        status: 'pending',
        segments: [],
      }));

      el.loadingSkeleton.hidden = true;
      el.playlistWorkspace.hidden = false;
      el.playlistProgressWrap.hidden = true;
      renderPlaylist();
      el.playlistWorkspace.scrollIntoView({ behavior: 'smooth', block: 'start' });
      showToast(`Found ${plState.videos.length} videos in playlist!`);
    } catch (err) {
      el.loadingSkeleton.hidden = true;
      showError(err.message || 'Failed to load playlist.');
    } finally {
      el.heroSubmitBtn.disabled = false;
      el.heroSubmitBtn.querySelector('.btn-label').textContent = 'Extract Free';
      el.heroSubmitBtn.querySelector('.btn-spinner').hidden = true;
    }
  }

  el.playlistSelectAllBtn.addEventListener('click', () => {
    plState.videos.forEach((v) => { v.selected = true; });
    renderPlaylist();
  });
  el.playlistClearBtn.addEventListener('click', () => {
    plState.videos.forEach((v) => { v.selected = false; });
    renderPlaylist();
  });
  el.playlistGrid.addEventListener('change', (e) => {
    const chk = e.target.closest('[data-plcheck]');
    if (!chk) return;
    plState.videos[Number(chk.dataset.plcheck)].selected = chk.checked;
  });
  el.playlistGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-plopen]');
    if (!btn) return;
    fetchTranscript(btn.dataset.plopen);
  });

  el.playlistExtractBtn.addEventListener('click', async () => {
    const targets = plState.videos.filter((v) => v.selected);
    if (!targets.length) return showToast('Select at least 1 video first.');

    el.playlistExtractBtn.disabled = true;
    el.playlistProgressWrap.hidden = false;
    let completed = 0;

    // Concurrency = 2 to keep it fast yet polite to YouTube
    const queue = [...targets];
    async function worker() {
      while (queue.length > 0) {
        const v = queue.shift();
        v.status = 'loading';
        renderPlaylist();
        try {
          const res = await fetch(`/api/transcript?v=${encodeURIComponent(v.videoId)}`);
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'No captions');
          v.segments = data.segments || [];
          v.status = 'done';
        } catch (err) {
          v.status = 'error';
          v.error = err.message;
        }
        completed++;
        const pct = Math.round((completed / targets.length) * 100);
        el.playlistProgressBar.style.width = `${pct}%`;
        el.playlistProgressText.textContent = `Extracted ${completed} / ${targets.length} (${pct}%)`;
        renderPlaylist();
      }
    }

    await Promise.all([worker(), worker()]);
    el.playlistExtractBtn.disabled = false;
    const okCount = targets.filter((v) => v.status === 'done').length;
    showToast(`Done! Extracted ${okCount} / ${targets.length} transcripts.`);
  });

  const plSlug = () => (plState.title || 'playlist').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'playlist';

  el.exportPlaylistTxtBtn.addEventListener('click', () => {
    const done = plState.videos.filter((v) => v.status === 'done');
    const txt = done
      .map((v, i) => `=== ${i + 1}. ${v.title} ===\nhttps://www.youtube.com/watch?v=${v.videoId}\n\n${v.segments.map((s) => `[${formatTime(s.start)}] ${s.text}`).join('\n')}`)
      .join('\n\n\n');
    downloadFile(`${plSlug()}-transcripts.txt`, txt);
    showToast(`Exported ${done.length} transcripts as .TXT!`);
  });

  el.exportPlaylistMdBtn.addEventListener('click', () => {
    const done = plState.videos.filter((v) => v.status === 'done');
    const toc = done.map((v, i) => `${i + 1}. [${v.title}](#video-${i + 1})`).join('\n');
    const body = done
      .map((v, i) => `## <a id="video-${i + 1}"></a>${i + 1}. ${v.title}\nSource: https://www.youtube.com/watch?v=${v.videoId}\n\n${v.segments.map((s) => `- [${formatTime(s.start)}](https://youtu.be/${v.videoId}?t=${Math.floor(s.start)}) ${s.text}`).join('\n')}`)
      .join('\n\n---\n\n');
    downloadFile(`${plSlug()}-transcripts.md`, `# ${plState.title}\n\n## Table of Contents\n${toc}\n\n---\n\n${body}`, 'text/markdown;charset=utf-8');
    showToast(`Exported ${done.length} transcripts as .MD!`);
  });

  el.exportPlaylistJsonBtn.addEventListener('click', () => {
    const done = plState.videos.filter((v) => v.status === 'done');
    downloadFile(`${plSlug()}-transcripts.json`, JSON.stringify({ playlistId: plState.playlistId, title: plState.title, videos: done.map(({ selected, ...rest }) => rest) }, null, 2), 'application/json');
    showToast(`Exported ${done.length} transcripts as .JSON!`);
  });

  // Zero-dependency client-side ZIP creator (100% free, instant, offline)
  const crcTable = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function createZipBlob(files) {
    const enc = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const file of files) {
      const nameBytes = enc.encode(file.name);
      const dataBytes = enc.encode(file.content);
      const crc = crc32(dataBytes);
      const size = dataBytes.length;

      const localHeader = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(localHeader.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true); // UTF-8
      lv.setUint16(8, 0, true); // STORE
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      localHeader.set(nameBytes, 30);

      localParts.push(localHeader, dataBytes);

      const centralHeader = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(centralHeader.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint32(42, offset, true);
      centralHeader.set(nameBytes, 46);

      centralParts.push(centralHeader);
      offset += localHeader.length + dataBytes.length;
    }

    const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);

    return new Blob([...localParts, ...centralParts, eocd], { type: 'application/zip' });
  }

  el.exportPlaylistZipBtn.addEventListener('click', () => {
    const all = plState.videos;
    const done = all.filter((v) => v.status === 'done');
    if (!done.length) return;

    const fmt = ($('zipFormatSelect')?.value || 'txt').toLowerCase();
    const withTs = ($('zipTsSelect')?.value || 'both') !== 'off';
    const csvEsc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

    const manifestRows = [
      'index,video_id,title,status,lines,url,error',
      ...all.map((v, i) =>
        [i + 1, v.videoId, csvEsc(v.title), v.status, v.segments.length, `https://www.youtube.com/watch?v=${v.videoId}`, csvEsc(v.error || '')].join(',')
      ),
    ];

    const files = [
      {
        name: 'README.txt',
        content: [
          `TubeScript.free — Batch Transcript Archive`,
          `Source: ${plState.title}`,
          `Total Videos: ${all.length}`,
          `Extracted Successfully: ${done.length}`,
          `Failed / No Captions: ${all.filter((v) => v.status === 'error').length}`,
          `Format: .${fmt.toUpperCase()} (${withTs ? 'timestamps ON' : 'timestamps OFF'})`,
          ``,
          `Folder Contents:`,
          `- transcripts/   -> One .${fmt} file per extracted video`,
          `- manifest.csv   -> Spreadsheet status report`,
          `- manifest.json  -> Structured JSON report`,
        ].join('\n'),
      },
      { name: 'manifest.csv', content: manifestRows.join('\n') },
      {
        name: 'manifest.json',
        content: JSON.stringify({
          title: plState.title,
          playlistId: plState.playlistId,
          format: fmt,
          timestamps: withTs,
          extractedCount: done.length,
          totalCount: all.length,
          videos: all.map((v, i) => ({
            index: i + 1,
            videoId: v.videoId,
            title: v.title,
            status: v.status,
            lineCount: v.segments.length,
            url: `https://www.youtube.com/watch?v=${v.videoId}`,
            error: v.error || null,
          })),
        }, null, 2),
      },
      ...done.map((v, i) => {
        const num = String(i + 1).padStart(3, '0');
        const slug = (v.title || v.videoId).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || v.videoId;
        let body = '';
        if (fmt === 'srt') {
          body = v.segments.map((s, idx) => `${idx + 1}\n${formatSrtTime(s.start, ',')} --> ${formatSrtTime(s.start + (s.duration || 2.5), ',')}\n${s.text}`).join('\n\n');
        } else if (fmt === 'vtt') {
          body = 'WEBVTT\n\n' + v.segments.map((s) => `${formatSrtTime(s.start, '.')} --> ${formatSrtTime(s.start + (s.duration || 2.5), '.')}\n${s.text}`).join('\n\n');
        } else if (fmt === 'json') {
          body = JSON.stringify({ videoId: v.videoId, title: v.title, url: `https://www.youtube.com/watch?v=${v.videoId}`, segments: v.segments }, null, 2);
        } else if (fmt === 'md') {
          body = `# ${v.title}\nSource: https://www.youtube.com/watch?v=${v.videoId}\n\n` +
            v.segments.map((s) => withTs ? `- [${formatTime(s.start)}](https://youtu.be/${v.videoId}?t=${Math.floor(s.start)}) ${s.text}` : s.text).join(withTs ? '\n' : ' ');
        } else {
          body = `${v.title}\nhttps://www.youtube.com/watch?v=${v.videoId}\n\n` +
            v.segments.map((s) => withTs ? `[${formatTime(s.start)}] ${s.text}` : s.text).join(withTs ? '\n' : ' ');
        }
        return { name: `transcripts/${num}-${slug}.${fmt}`, content: body };
      }),
    ];

    const blob = createZipBlob(files);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${plSlug()}-${fmt}-transcripts.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(`Downloaded Pro .ZIP (${done.length} .${fmt.toUpperCase()} files + manifest)!`);
  });
})();
