// functions of the part 'nets' that run in the workers of the outer world: await O.work('nets.<name>', ...args). No imports from three.js or the page here.
const px = async (b, n) => {
  const m = await createImageBitmap(new Blob([b], { type: 'image/webp' }), {
      resizeWidth: n,
      resizeHeight: n,
      resizeQuality: 'medium',
      colorSpaceConversion: 'none',
      premultiplyAlpha: 'none'
    }),
    c = new OffscreenCanvas(n, n),
    g = c.getContext('2d', { willReadFrequently: true })
  g.drawImage(m, 0, 0)
  m.close()
  return g.getImageData(0, 0, n, n).data
}
// the ground in 2 m squares as the steps hear it (nets.js under): from the class picture (4 m wider on each side) and the picture with forest floor, stones and gravel (32 m wider)
export async function surface(clas, misc) {
  const C = await px(clas, 132),
    M = misc && (await px(misc, 160)),
    S = new Uint8Array(16384)
  for (let j = 0; j < 128; j++)
    for (let i = 0; i < 128; i++) {
      const c = ((j + 2) * 132 + i + 2) * 4,
        m = ((j + 16) * 160 + i + 16) * 4,
        w = M ? M[m] : 0,
        s = M ? M[m + 1] : 0,
        g = M ? M[m + 2] : 0
      S[j * 128 + i] =
        C[c] > 127
          ? 1
          : C[c + 1] > 127
            ? s > 77
              ? 3
              : 2
            : C[c + 2] > 127
              ? w > 77
                ? 6
                : s > 77 && g < 77
                  ? 0
                  : 4
              : g > 77
                ? 5
                : 0
    }
  return S
}
