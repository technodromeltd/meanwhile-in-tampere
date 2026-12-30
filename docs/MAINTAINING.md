# For maintainers

## Settings of the repository

1. `.github/CODEOWNERS` names who must review everything outside `community/`.
2. Settings → Branches → protect `main`: pull requests only, one approval, review from code owners, **dismiss approvals when
   new commits arrive**, and require the checks `scope` and `check`.
3. Settings → Actions: read-only token, and approval for people who contribute for the first time.
4. Make the labels `core-approved`, `detail` and `bug`. Only people with write access can set labels.
5. Settings → Security: switch on private reports.

## Reviewing a detail

The checks have looked at the files. Yours is the part that needs eyes:

- Do both pictures show the same scene, with the detail as the only difference?
- Is it really there, and do the sources sound right? Open the map link.
- Is there text, a logo or a person in it that should not be?
- `check.json` and the pictures were made on the contributor's computer. When in doubt, fetch the branch and run
  `npm run detail -- pictures <name>`: the detail is only data, so this is safe.

## Changes of the game

Agree in an issue first, then set `core-approved`. Take the label away when new commits arrive that you have not read. Read
code before you run it: unlike a detail, it can do anything.

## Security of the automatic checks

`scope.yml` runs with the rights of the main branch, so it must never install, build or run anything from a pull request.
`check.yml` runs the code of the pull request, so it must never get a secret.
