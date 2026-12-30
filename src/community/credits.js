// The section of the credits page about the details in community/: made from their own files, so nobody has to edit a list.
const DETAILS = import.meta.glob(['../../community/*/detail.json', '!../../community/_*/**'], {
  eager: true,
  import: 'default'
})

const URLS = {
  'CC0 1.0': 'https://creativecommons.org/publicdomain/zero/1.0/',
  'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/',
  'CC BY-SA 4.0': 'https://creativecommons.org/licenses/by-sa/4.0/',
  'CC BY 3.0': 'https://creativecommons.org/licenses/by/3.0/',
  'CC BY-SA 3.0': 'https://creativecommons.org/licenses/by-sa/3.0/',
  'CC BY 2.0': 'https://creativecommons.org/licenses/by/2.0/',
  'ODbL 1.0': 'https://opendatacommons.org/licenses/odbl/1-0/'
}
const licence = (name) => ({ name, url: URLS[name] || '' })

export function creditsOfDetails(details = Object.values(DETAILS)) {
  if (!details.length) return []
  const groups = details.flatMap((d) => [
    { author: d.author, licence: licence(d.licence), works: [{ title: d.name }] },
    ...d.sources
      .filter((s) => s.author)
      .map((s) => ({
        author: s.author,
        licence: licence(s.licence),
        works: [{ title: s.what, url: s.url }],
        changed: `Used for ${d.name}.`
      }))
  ])
  return [{ id: 'community', title: 'Details added by players', groups }]
}
