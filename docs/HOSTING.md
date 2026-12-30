# Put the game on the web

`npm run build` makes `dist/`: about 14,200 files, roughly 1 GB, none larger than 25 MB. Any host for static files will do. The game
needs https, no special headers and no server.

One visit downloads about 100 MB before the game starts, 35 MB more in the first half minute, and the rest where one goes, so traffic decides, not space:

| Host | Fits? |
| --- | --- |
| Cloudflare Pages, free | Yes: up to 20,000 files of 25 MB each. The easiest choice |
| Cloudflare R2 with a domain | Yes: 10 GB of storage free, and no price for traffic |
| GitHub Pages | Only for trying out: 1 GB for the site and about 100 GB of traffic a month, which is some 700 visits |

## The public address

https://meanwhile-in-tampere.pages.dev shows the main branch. After every commit to main the workflow `check` tests and builds
the game, and its job `publish` uploads it. If a check fails, the public version stays as it is. Pull requests are never
published. For some minutes after an upload a few files can fail with error 522.

The job needs two settings of the repository (Settings, Secrets and variables, Actions) and is skipped while the variable is
missing, so copies of the repository publish nothing:

- Secret `CLOUDFLARE_API_TOKEN`: a Cloudflare token with the single permission Account, Cloudflare Pages, Edit.
- Variable `CLOUDFLARE_ACCOUNT_ID`: the id of the Cloudflare account.

To go back to an older version, choose it under Deployments of the project in the Cloudflare dashboard and roll back, then
revert the commit on main. To publish a copy of your own by hand:

```bash
npx wrangler@4.86.0 pages deploy dist --project-name <your project>
```

`public/_headers` and `public/404.html` are for Cloudflare Pages. Keep `404.html`: without it a missing file is answered with
the start page, and the game asks for some files that need not be there.

Files in `assets/` have a new name whenever they change and may be cached for a year. All others keep their names: let the
browser ask again each time (`Cache-Control: no-cache`).

The credits page and the link to it must stay in every copy: the licences of the map and the pictures ask for it.
