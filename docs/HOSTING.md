# Put the game on the web

`npm run build` makes `dist/`: about 14,200 files, roughly 1 GB, none larger than 25 MB. Any host for static files will do. The game
needs https, no special headers and no server.

One visit downloads about 100 MB before the game starts, 35 MB more in the first half minute, and the rest where one goes, so traffic decides, not space:

| Host | Fits? |
| --- | --- |
| Cloudflare Pages, free | Yes: up to 20,000 files of 25 MB each. The easiest choice |
| Cloudflare R2 with a domain | Yes: 10 GB of storage free, and no price for traffic |
| GitHub Pages | Only for trying out: 1 GB for the site and about 100 GB of traffic a month, which is some 700 visits |

## Public addresses

Share [tampere-2027.pages.dev](https://tampere-2027.pages.dev/). The original address,
[meanwhile-in-tampere.pages.dev](https://meanwhile-in-tampere.pages.dev/), serves the same game so existing links
and browser saves keep working. Each address has its own browser storage.

After each commit to `main`, the `check` workflow tests and builds the game once. The two `publish` jobs upload that
build to their respective Cloudflare Pages projects and check each public address independently. Both serve the
same workflow run ID in `version.txt`. The game checks this number to offer a reload when a new build is available.
A failed check prevents both uploads. Pull requests are never published. For a few minutes after an upload a file can
return error 522.

Publishing requires two repository settings under Settings → Secrets and variables → Actions.
The workflow skips both uploads when the account variable is absent.

- Secret `CLOUDFLARE_API_TOKEN`: a Cloudflare token with the single permission Account, Cloudflare Pages, Edit.
- Variable `CLOUDFLARE_ACCOUNT_ID`: the id of the Cloudflare account.

For a fork, set `matrix.project` in `.github/workflows/check.yml` to your own Pages project names before enabling publishing.
To roll back, select the previous deployment in both projects in the Cloudflare dashboard and revert the commit on main.
To publish a copy of your own by hand:

```bash
npx wrangler@4.86.0 pages deploy dist --project-name <your project>
```

`public/_headers` and `public/404.html` are for Cloudflare Pages. Keep `404.html`: without it a missing file is answered with
the start page, and the game asks for some files that need not be there.

Files in `assets/` have a new name whenever they change and may be cached for a year. All others keep their names: let the
browser ask again each time (`Cache-Control: no-cache`).

The credits page and the link to it must stay in every copy: the licences of the map and the pictures ask for it.
