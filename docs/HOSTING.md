# Put the game on the web

`npm run build` makes `dist/`: about 14,200 files, 0.8 GB, none larger than 25 MB. Any host for static files will do. The game
needs https, no special headers and no server.

One visit downloads about 100 MB before the game starts, 35 MB more in the first half minute, and the rest where one goes, so traffic decides, not space:

| Host | Fits? |
| --- | --- |
| Cloudflare Pages, free | Yes: up to 20,000 files of 25 MB each. The easiest choice |
| Cloudflare R2 with a domain | Yes: 10 GB of storage free, and no price for traffic |
| GitHub Pages | Only for trying out: 1 GB for the site and about 100 GB of traffic a month, which is some 700 visits |

Upload to Cloudflare Pages, after signing in with your own account:

```bash
npx wrangler pages deploy dist --project-name meanwhile-in-tampere
```

Files in `assets/` have a new name whenever they change and may be cached for a year. All others keep their names: let the
browser ask again each time (`Cache-Control: no-cache`).

The credits page and the link to it must stay in every copy: the licences of the map and the pictures ask for it.
