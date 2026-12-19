# @vihangayt_npm/threads.js

Threads (Meta) scraper for Node.js 18+. No API key, no login, zero dependencies.

```bash
npm i @vihangayt_npm/threads.js
```

```js
const t = require('@vihangayt_npm/threads.js');

const post = await t.getPost('https://www.threads.com/@zuck/post/DfaNgswkQPG');
const profile = await t.getProfile('zuck');
const posts = await t.getUserPosts('zuck');
```

## Scrapers

| Function | Returns |
| --- | --- |
| `getPost(urlOrCode)` | text, date, likes, replies, reposts, author, media |
| `getMedia(urlOrCode)` | all images and videos of a post (carousels included) |
| `getVideo(urlOrCode)` | largest video file |
| `getProfile(username)` | name, bio, followers, verified, links, avatar |
| `getUserPosts(username)` | recent public posts shown on the profile (about the latest 20) |
| `getProfilePicture(username)` | highest-resolution avatar URL |
| `getEmbedHtml(url)` | embed snippet for a post (no network) |
| `parsePostUrl(url)`, `shortcodeToId(code)`, `idToShortcode(id)` | helpers |

Accepts `threads.com` and `threads.net` links or bare shortcodes. Errors are `ThreadsError` with a `status`.

Options: `timeout` (ms), `userAgent`.

## Notes

- Public data only. Private accounts and deleted posts return a 404 error.
- Threads has no public API for this. The package reads the data embedded in the public pages, which Threads serves to crawler user agents, so it can break when Threads changes its pages. Replies to a post and older posts than the profile page shows are not available.
- Respect Threads' terms and the rights of content owners.

## Links

- GitHub: [vihangafr/threads-js](https://github.com/vihangafr/threads-js)
- Website: [vihangayt.com](https://vihangayt.com)
- Deploy a WhatsApp bot: [deploy.vihangayt.com](https://deploy.vihangayt.com)
- API: [api.vihangayt.com](https://api.vihangayt.com)

MIT licensed.
