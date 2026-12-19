'use strict';

const BASE = 'https://www.threads.com';
// Threads serves its full JSON payload to crawler user agents and a login wall to browsers.
const DEFAULT_UA = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';

class ThreadsError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ThreadsError';
    this.status = status;
  }
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** Convert a post shortcode (e.g. "DfaNgswkQPG") to its numeric media id. */
function shortcodeToId(code) {
  if (!/^[A-Za-z0-9_-]+$/.test(code || '')) throw new ThreadsError('Invalid shortcode: ' + code, 400);
  let id = 0n;
  for (const ch of code) id = id * 64n + BigInt(ALPHABET.indexOf(ch));
  return id.toString();
}

/** Convert a numeric media id back to a shortcode. */
function idToShortcode(id) {
  let n;
  try { n = BigInt(id); } catch { throw new ThreadsError('Invalid id: ' + id, 400); }
  if (n < 0n) throw new ThreadsError('Invalid id: ' + id, 400);
  let code = '';
  do { code = ALPHABET[Number(n % 64n)] + code; n /= 64n; } while (n > 0n);
  return code;
}

/** Extract { username, code } from a post URL (threads.com or threads.net). */
function parsePostUrl(input) {
  const s = String(input || '').trim();
  const m = s.match(/^(?:https?:\/\/)?(?:www\.)?threads\.(?:com|net)\/(?:@([\w.]{1,30})\/post|t)\/([A-Za-z0-9_-]+)/i);
  if (m) return { username: m[1] || null, code: m[2] };
  if (/^[A-Za-z0-9_-]{8,15}$/.test(s)) return { username: null, code: s };
  throw new ThreadsError('Invalid Threads post URL: ' + s, 400);
}

function cleanUsername(input) {
  const s = String(input || '').trim()
    .replace(/^(?:https?:\/\/)?(?:www\.)?threads\.(?:com|net)\//i, '')
    .replace(/^@/, '').split(/[/?#]/)[0];
  if (!/^[\w.]{1,30}$/.test(s)) throw new ThreadsError('Invalid username: ' + input, 400);
  return s;
}

async function getHtml(url, { timeout = 20000, userAgent = DEFAULT_UA } = {}) {
  const res = await fetch(url, {
    headers: { 'user-agent': userAgent, 'accept-language': 'en-US,en;q=0.9' },
    redirect: 'follow',
    signal: AbortSignal.timeout(timeout),
  });
  if (res.status === 404) throw new ThreadsError('Not found', 404);
  if (!res.ok) throw new ThreadsError('HTTP ' + res.status, res.status);
  return res.text();
}

function walk(node, fn) {
  if (node && typeof node === 'object') {
    fn(node);
    for (const k of Object.keys(node)) walk(node[k], fn);
  }
}

function extract(html) {
  const re = /<script type="application\/json"[^>]*data-sjs[^>]*>([\s\S]*?)<\/script>/g;
  const posts = new Map();
  const users = new Map();
  let m;
  while ((m = re.exec(html))) {
    let json;
    try { json = JSON.parse(m[1]); } catch { continue; }
    walk(json, (o) => {
      if (o.code && o.pk && o.user && o.user.username && o.caption !== undefined && !posts.has(o.code)) posts.set(o.code, o);
      if (o.username && o.follower_count !== undefined && !users.has(o.username)) users.set(o.username, o);
    });
  }
  return { posts, users };
}

function bestImage(versions) {
  const c = (versions && versions.candidates) || [];
  return c.slice().sort((a, b) => (b.width || 0) - (a.width || 0))[0] || null;
}

function mediaOf(p) {
  const items = p.carousel_media && p.carousel_media.length ? p.carousel_media : [p];
  const images = [];
  const videos = [];
  for (const it of items) {
    const img = bestImage(it.image_versions2);
    if (it.video_versions && it.video_versions.length) {
      const v = it.video_versions.slice().sort((a, b) => (b.width || 0) - (a.width || 0))[0];
      videos.push({ url: v.url, width: v.width, height: v.height, thumbnail: img ? img.url : null, hasAudio: it.has_audio ?? null });
    } else if (img) {
      images.push({ url: img.url, width: img.width, height: img.height, altText: it.accessibility_caption || null });
    }
  }
  return { images, videos };
}

function normalizePost(p) {
  const info = p.text_post_app_info || {};
  return {
    id: String(p.pk),
    code: p.code,
    url: `${BASE}/@${p.user.username}/post/${p.code}`,
    text: (p.caption && p.caption.text) || '',
    takenAt: p.taken_at,
    date: p.taken_at ? new Date(p.taken_at * 1000).toISOString() : null,
    likes: p.like_count ?? null,
    replies: info.direct_reply_count ?? null,
    reposts: info.repost_count ?? null,
    quotes: info.quote_count ?? null,
    isReply: Boolean(info.is_reply),
    author: {
      id: String(p.user.pk || p.user.id),
      username: p.user.username,
      name: p.user.full_name || null,
      verified: Boolean(p.user.is_verified),
      avatar: p.user.profile_pic_url || null,
    },
    media: mediaOf(p),
  };
}

function normalizeUser(u) {
  const hd = u.hd_profile_pic_versions && u.hd_profile_pic_versions.slice().sort((a, b) => (b.width || 0) - (a.width || 0))[0];
  return {
    id: String(u.pk || u.id),
    username: u.username,
    name: u.full_name || null,
    biography: u.biography || '',
    followers: u.follower_count,
    verified: Boolean(u.is_verified),
    private: Boolean(u.text_post_app_is_private),
    links: (u.bio_links || []).map((l) => l.url).filter(Boolean),
    avatar: (hd && hd.url) || u.profile_pic_url || null,
    url: `${BASE}/@${u.username}`,
  };
}

/** Fetch one post (text, stats, author, media). */
async function getPost(urlOrCode, options = {}) {
  const { username, code } = parsePostUrl(urlOrCode);
  const html = await getHtml(`${BASE}/${username ? '@' + username + '/post' : 't'}/${code}`, options);
  const post = extract(html).posts.get(code);
  if (!post) throw new ThreadsError('Post not found or not public', 404);
  return normalizePost(post);
}

/** Photos and videos attached to a post. */
async function getMedia(urlOrCode, options) {
  const p = await getPost(urlOrCode, options);
  return { postId: p.id, ...p.media };
}

/** Largest video file of a post. */
async function getVideo(urlOrCode, options) {
  const p = await getPost(urlOrCode, options);
  const v = p.media.videos[0];
  if (!v) throw new ThreadsError('This post has no video', 404);
  return { postId: p.id, ...v, all: p.media.videos };
}

/** Public profile data. */
async function getProfile(username, options = {}) {
  const name = cleanUsername(username);
  const html = await getHtml(`${BASE}/@${name}`, options);
  const u = extract(html).users.get(name) ||
    [...extract(html).users.values()].find((x) => x.username.toLowerCase() === name.toLowerCase());
  if (!u) throw new ThreadsError('Profile not found or not public', 404);
  return normalizeUser(u);
}

/** The user's recent public posts shown on their profile page (roughly the latest 20). */
async function getUserPosts(username, options = {}) {
  const name = cleanUsername(username);
  const html = await getHtml(`${BASE}/@${name}`, options);
  const { posts } = extract(html);
  return [...posts.values()]
    .filter((p) => p.user.username.toLowerCase() === name.toLowerCase())
    .map(normalizePost);
}

/** Profile picture URL (highest resolution available). */
async function getProfilePicture(username, options) {
  const p = await getProfile(username, options);
  return { username: p.username, avatar: p.avatar };
}

/** HTML snippet that embeds a post. Pure string builder, no network. */
function getEmbedHtml(urlOrCode) {
  const { username, code } = parsePostUrl(urlOrCode);
  if (!username) throw new ThreadsError('A full post URL with @username is required', 400);
  const url = `${BASE}/@${username}/post/${code}`;
  return `<blockquote class="text-post-media" data-text-post-permalink="${url}" data-text-post-version="0"><a href="${url}">View on Threads</a></blockquote>\n<script async src="https://www.threads.com/embed.js"></script>`;
}

module.exports = {
  getPost,
  getMedia,
  getVideo,
  getProfile,
  getUserPosts,
  getProfilePicture,
  getEmbedHtml,
  parsePostUrl,
  shortcodeToId,
  idToShortcode,
  ThreadsError,
};
