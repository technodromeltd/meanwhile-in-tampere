import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { U, lampGLSL } from './shared.js'
import { clamp, controls, railStep, wrap, ease } from './motion.js'
import { WALL } from './solids.js'
import { QUAL } from './quality.js'
import { warm } from './warm.js'
// Trains of Tampere: double-deck InterCity trains with a red and white engine at the platforms, two that come and go, freight wagons in the yard south of
// the station, portals and wires over the tracks. The tracks are those of OpenStreetMap (tools: rails and yard, x and z in metres), north to south.
export const TK = {
  t1: [
    567.3, -445.8, 570.9, -429.7, 573.5, -414.1, 575.5, -397.7, 576.7, -380.5, 577.5, -355.7, 578.6, -280.8, 590.5,
    387.1
  ],
  t2: [
    -1839, -177.7, -1809.6, -172, -1774.8, -167.8, -1748.4, -166.1, -1717.2, -166.2, -1678.1, -169.3, -1656.8, -172.8,
    -1636, -177.4, -1613.3, -182.9, -1584.5, -192.8, -1555.7, -204.4, -1532.9, -215.4, -1510, -228.7, -1489.5, -241.9,
    -1468.7, -256.2, -1414.5, -295.4, -1371.2, -326.3, -1352.7, -337.9, -1334.6, -348.5, -1310.8, -361, -1292.9, -369.5,
    -1275.4, -376.9, -1260.9, -382.5, -1246.2, -387.6, -1227.2, -393.5, -1207.6, -398.7, -1190.1, -402.7, -1171.3,
    -406.6, -1113, -417.1, -1080.1, -423.3, -1067.3, -425.1, -990.2, -438.7, -966.6, -443.3, -953, -446.3, -939.1,
    -449.7, -923.2, -454.4, -908.8, -459.2, -893.6, -464.9, -882.3, -469.6, -871.2, -474.6, -860.7, -479.8, -850.4,
    -485.4, -835.8, -493.7, -827, -499.2, -818.4, -504.9, -805, -514.2, -793.6, -523.1, -780.1, -534.1, -762.5, -550.1,
    -734, -578.2, -688.6, -623.8, -665.5, -646, -646.4, -662.9, -626.4, -678.5, -605.2, -692.9, -584.6, -705.3, -558.7,
    -718.5, -535.2, -728.7, -505.1, -739.1, -483.2, -745.5, -325.5, -781.8, -308.5, -785.5, -248.7, -799.1, -210.3,
    -808.6, -171.9, -819.4, -68.3, -849.2, -35.7, -857.3, -3.6, -862.6, 18.7, -865, 51.5, -866.5, 90.3, -864.5, 97.1,
    -863.9, 125.7, -860.4, 153.1, -855.3, 164, -852.7, 194.1, -844.2, 215.9, -836.3, 245.3, -824.2, 265.4, -814.4,
    287.1, -802.3, 314.5, -784.8, 336.7, -768.3, 361, -747.6, 373.6, -735.6, 411.5, -697.4, 458.6, -648.7, 476.8,
    -628.9, 492.4, -609.6, 504.3, -591.7, 514.8, -573.8, 550.1, -508.5, 553.8, -500.8, 560.8, -484.4, 567.7, -464,
    573.6, -444.1, 577.6, -425.2, 579.3, -412.1, 581.4, -389.3, 594.2, 350.3, 595.1, 387.3
  ],
  t3: [
    -1839, -177.7, -1809.6, -172, -1774.8, -167.8, -1748.4, -166.1, -1717.2, -166.2, -1678.1, -169.3, -1656.8, -172.8,
    -1636, -177.4, -1613.3, -182.9, -1584.5, -192.8, -1555.7, -204.4, -1532.9, -215.4, -1510, -228.7, -1489.5, -241.9,
    -1468.7, -256.2, -1414.5, -295.4, -1371.2, -326.3, -1352.7, -337.9, -1334.6, -348.5, -1310.8, -361, -1292.9, -369.5,
    -1275.4, -376.9, -1260.9, -382.5, -1246.2, -387.6, -1227.2, -393.5, -1207.6, -398.7, -1190.1, -402.7, -1171.3,
    -406.6, -1113, -417.1, -1080.1, -423.3, -1067.3, -425.1, -990.2, -438.7, -966.6, -443.3, -953, -446.3, -939.1,
    -449.7, -923.2, -454.4, -908.8, -459.2, -893.6, -464.9, -882.3, -469.6, -871.2, -474.6, -860.7, -479.8, -850.4,
    -485.4, -835.8, -493.7, -827, -499.2, -818.4, -504.9, -805, -514.2, -793.6, -523.1, -780.1, -534.1, -762.5, -550.1,
    -734, -578.2, -688.6, -623.8, -665.5, -646, -646.4, -662.9, -626.4, -678.5, -605.2, -692.9, -584.6, -705.3, -558.7,
    -718.5, -535.2, -728.7, -505.1, -739.1, -483.2, -745.5, -325.5, -781.8, -308.5, -785.5, -287.6, -791.1, -270.1,
    -797, -249.7, -803.3, -211.8, -814.4, -186.8, -822.1, -154.6, -831.6, -69.8, -856, -35.7, -863.5, -3.6, -868.3,
    22.1, -870.7, 48.4, -871.7, 97.5, -868.8, 126.3, -865.2, 153.9, -860, 165.2, -857.3, 195.5, -848.9, 217, -840.8,
    247, -829.1, 267.8, -818.6, 289.6, -806.5, 315.5, -789.5, 339.5, -771.9, 364.3, -751.3, 390.1, -726.6, 415.6,
    -699.9, 460.1, -654, 480.8, -632.1, 496.2, -613, 503.6, -601.7, 552.4, -515.3, 556.5, -507.7, 565.7, -488.8, 572.1,
    -472.4, 577.8, -455.2, 582.2, -439.7, 592.1, -379.9, 594.1, -364.8, 595.3, -347.4, 596.3, -319.3, 597, -281.3,
    606.3, 250.4, 606.6, 281.7, 607.6, 311, 607.6, 350.7, 608.2, 388
  ],
  t4: [
    588.1, -437.6, 598.4, -360.7, 599.6, -348, 600.1, -335.6, 601.7, -281.5, 610.8, 257.8, 612.7, 340.9, 613.2, 388.2
  ],
  t5: [
    588.1, -437.6, 598.6, -394.8, 604.7, -348.5, 606.6, -336.3, 612.4, -291.7, 614.5, -270.8, 615.6, -248.5, 623.9,
    227.5, 623.5, 252.1, 622.7, 270.7, 620.8, 288.8, 614, 361.8, 613.1, 381.8, 613.2, 388.2
  ]
}
const YARD = [
  [
    604.1, 630, 603.8, 645.5, 607.4, 776.2, 608.2, 817.9, 612, 1046.1, 615.2, 1200, 615.1, 1249.2, 613.6, 1269.2, 611.1,
    1291, 607, 1315.9, 603.3, 1332.6, 588.7, 1392.4, 529.6, 1636
  ],
  [
    718.4, 898.8, 708.3, 908.9, 695.4, 923.2, 684.7, 936.9, 676.6, 949.1, 659, 977.6, 652.1, 991.6, 645.6, 1006, 639.7,
    1022.5, 633.1, 1044, 628.4, 1065.9, 625.9, 1082.5, 623.2, 1107.1, 622.5, 1126.8, 625.5, 1300.9, 626.6, 1387, 629.7,
    1552.8
  ],
  [
    690.3, 976.4, 660.3, 1103.4, 657, 1118.2, 654.4, 1132.6, 652.3, 1149.8, 651, 1166.4, 647.2, 1269.1, 643.2, 1364.7,
    641.2, 1408.2
  ],
  [
    704.8, 979.2, 666.6, 1138.6, 663.4, 1153.4, 661, 1167.2, 659.4, 1181.7, 658.3, 1195.7, 658, 1209.9, 656.6, 1224.8,
    654.1, 1242.4, 648.3, 1278, 645.7, 1303.2, 643.2, 1364.7, 641.2, 1408.2
  ],
  [756.6, 1032.2, 740.4, 1107.3, 680.7, 1355.5, 677.5, 1371.3, 672.6, 1402.6, 668.2, 1421.5],
  [753.8, 1080.1, 729.9, 1188.9, 723.2, 1218.2, 719, 1231.5, 711, 1254.7, 707, 1268.9, 681.9, 1371.5, 668.2, 1421.5],
  [
    699.6, 978.2, 663.5, 1129.9, 658.4, 1153.5, 654.8, 1176.4, 651.4, 1199.9, 648.9, 1226.7, 643.2, 1364.7, 641.2,
    1408.2
  ],
  [
    594.9, 625.6, 604.4, 1166.2, 604, 1190.9, 602.7, 1227, 600.4, 1255.2, 597.6, 1282.2, 593.8, 1313.5, 589.8, 1337.5,
    584.8, 1362.7, 579.3, 1387.7, 520.8, 1633.8
  ],
  [
    599, 628, 599.7, 668.1, 600.6, 688.6, 605.2, 954.8, 608.2, 1190.7, 608, 1208.8, 604.9, 1255.5, 602.1, 1282.4, 597.7,
    1314.4, 593.8, 1338.3, 589.2, 1363.3, 585.7, 1378.6, 583.4, 1390, 525, 1634.8
  ],
  [756.6, 1032.2, 740.4, 1107.3, 680.7, 1355.5, 677.5, 1371.3, 672.6, 1402.6, 668.2, 1421.5]
]
// height of the ballast under the drawn rails of those tracks, every 20 m or so, in centimetres over 94 m
const BED = {
  t1: [
    259, 249, 238, 225, 214, 204, 191, 178, 171, 165, 153, 141, 134, 131, 132, 133, 133, 132, 131, 133, 132, 132, 132,
    131, 131, 132, 132, 133, 133, 133, 133, 132, 130, 127, 126, 122, 114, 109, 104, 96, 89, 81, 71
  ],
  t2: [
    2015, 1999, 1976, 1956, 1940, 1922, 1905, 1890, 1878, 1861, 1842, 1826, 1810, 1792, 1776, 1762, 1745, 1727, 1709,
    1692, 1673, 1654, 1636, 1621, 1607, 1588, 1575, 1561, 1543, 1524, 1505, 1489, 1473, 1458, 1443, 1425, 1410, 1393,
    1376, 1356, 1333, 1320, 1305, 1285, 1270, 1255, 1240, 1224, 1211, 1197, 1184, 1172, 1159, 1154, 1148, 1137, 1125,
    1114, 1103, 1081, 1063, 1051, 1037, 1026, 1016, 1007, 996, 983, 968, 952, 938, 925, 912, 900, 892, 888, 876, 870,
    869, 867, 866, 865, 864, 862, 864, 871, 874, 876, 878, 882, 882, 882, 887, 894, 901, 908, 913, 917, 921, 922, 921,
    919, 914, 906, 896, 879, 863, 849, 831, 808, 786, 765, 740, 723, 707, 686, 664, 645, 628, 609, 588, 570, 549, 527,
    510, 493, 475, 459, 441, 423, 405, 386, 368, 350, 332, 315, 298, 285, 274, 265, 253, 241, 230, 218, 207, 195, 181,
    173, 167, 158, 144, 136, 134, 136, 137, 137, 136, 135, 134, 132, 131, 132, 132, 133, 133, 133, 134, 135, 135, 135,
    132, 131, 129, 126, 124, 116, 110, 103, 96, 87, 80, 74
  ],
  t3: [
    2015, 1999, 1976, 1956, 1940, 1922, 1905, 1890, 1879, 1861, 1842, 1826, 1810, 1793, 1777, 1762, 1746, 1728, 1710,
    1692, 1674, 1655, 1637, 1621, 1608, 1589, 1576, 1562, 1544, 1525, 1507, 1490, 1474, 1459, 1445, 1427, 1411, 1395,
    1377, 1358, 1335, 1321, 1307, 1287, 1271, 1256, 1242, 1226, 1212, 1199, 1185, 1173, 1161, 1154, 1149, 1138, 1126,
    1115, 1105, 1085, 1065, 1053, 1039, 1027, 1017, 1008, 998, 985, 970, 955, 940, 927, 914, 902, 893, 889, 879, 871,
    869, 868, 867, 866, 864, 862, 863, 870, 874, 876, 877, 882, 875, 866, 866, 873, 883, 895, 902, 907, 907, 908, 909,
    908, 903, 895, 885, 874, 855, 836, 821, 806, 793, 775, 749, 723, 707, 688, 666, 648, 632, 613, 593, 577, 562, 541,
    521, 508, 488, 469, 449, 432, 414, 394, 376, 360, 343, 324, 307, 292, 279, 270, 260, 250, 238, 226, 215, 204, 192,
    181, 172, 163, 158, 156, 152, 151, 153, 154, 154, 154, 155, 157, 158, 157, 153, 153, 155, 154, 152, 152, 152, 152,
    152, 153, 152, 153, 154, 150, 140, 130, 120, 110, 99, 85, 72
  ],
  t4: [
    252, 244, 232, 221, 210, 198, 187, 178, 174, 182, 189, 189, 188, 182, 165, 158, 159, 159, 159, 166, 177, 186, 194,
    196, 195, 189, 162, 153, 155, 156, 157, 158, 157, 156, 156, 151, 137, 127, 118, 112, 101, 88, 73
  ],
  t5: [
    251, 243, 232, 222, 210, 199, 190, 178, 166, 157, 151, 152, 154, 156, 157, 158, 160, 160, 158, 158, 159, 160, 166,
    184, 188, 186, 183, 187, 190, 193, 186, 166, 160, 158, 156, 151, 141, 132, 120, 110, 100, 87, 73
  ]
}
const PORT = [
  [564, 599.1, -405],
  [566.3, 607.5, -350],
  [567.2, 614.9, -295],
  [567.4, 618.8, -240],
  [577.3, 619.7, -185],
  [578.3, 620.7, -130],
  [579.3, 621.6, -75],
  [580.3, 622.6, -20],
  [581.3, 623.5, 35],
  [582.3, 624.5, 90],
  [583.2, 625.4, 145],
  [584.2, 626.4, 200],
  [585.2, 626.4, 255],
  [586.1, 621.9, 310],
  [593.1, 616.2, 690],
  [751.1, 771.6, 690],
  [594.4, 613.8, 764],
  [595.7, 615.4, 838],
  [785.1, 790.9, 838],
  [597.1, 616.8, 912],
  [695.9, 708.4, 912],
  [598.4, 618.2, 986],
  [646.4, 657.8, 986],
  [685.1, 706.1, 986],
  [599.7, 632.6, 1060],
  [667.6, 688.4, 1060],
  [747.7, 753.5, 1060],
  [601, 625.5, 1134],
  [651.3, 670.6, 1134],
  [731.1, 744.9, 1134],
  [777.6, 783.4, 1134],
  [600.5, 626.7, 1208],
  [646.7, 661, 1208],
  [713.2, 728.4, 1208],
  [761.4, 767.2, 1208],
  [594.7, 628.1, 1282],
  [643.8, 664.9, 1282],
  [695.5, 706.7, 1282],
  [727.5, 733.3, 1282],
  [583.2, 600.5, 1356],
  [612.7, 629.1, 1356],
  [640.7, 650.9, 1356],
  [677.7, 701.3, 1356]
]
const LOW = QUAL.low,
  { sin, cos, atan2, hypot, abs, min, max, PI } = Math,
  RAIL = 0.16
class Track {
  // points with heights, followed from the station outwards: a line under a street stays under it
  constructor(p, W, z0, B) {
    const q = []
    for (let i = 0; i + 3 < p.length; i += 2) {
      const l = hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]),
        n = max(1, Math.round(l / 6))
      for (let k = i ? 1 : 0; k <= n; k++)
        q.push([p[i] + ((p[i + 2] - p[i]) * k) / n, 0, p[i + 1] + ((p[i + 3] - p[i + 1]) * k) / n])
    }
    let m = 0
    q.forEach((v, i) => {
      if (abs(v[2] - z0) + (v[0] < 400 ? 1e4 : 0) < abs(q[m][2] - z0) + (q[m][0] < 400 ? 1e4 : 0)) m = i
    })
    const y0 = W.height(q[m][0], q[m][2])
    for (const d of [1, -1]) {
      let y = y0
      for (let i = m; q[i]; i += d) {
        const h = W.ground(q[i][0], q[i][2], y - 0.6)
        y += max(-0.35, min(0.35, h - y))
        q[i][1] = y
      }
    }
    const Y = q.map((v) => v[1])
    q.forEach((v, i) => {
      let s = 0,
        c = 0
      for (let k = -6; k <= 6; k++)
        if (Y[i + k] !== undefined) {
          s += Y[i + k]
          c++
        }
      v[1] = s / c
    })
    this.q = q
    this.s = [0]
    for (let i = 1; i < q.length; i++) this.s.push(this.s[i - 1] + hypot(q[i][0] - q[i - 1][0], q[i][2] - q[i - 1][2]))
    this.L = this.s.at(-1)
    if (B)
      q.forEach((v, i) => {
        const t = (this.s[i] / this.L) * (B.length - 1),
          k = min(B.length - 2, t | 0)
        v[1] = 94 + (B[k] + (B[k + 1] - B[k]) * (t - k)) / 100
      })
  }
  at(d, o) {
    const s = this.s
    let a = 0,
      b = s.length - 2
    while (a < b) {
      const m = (a + b + 1) >> 1
      s[m] <= d ? (a = m) : (b = m - 1)
    }
    const p = this.q[a],
      r = this.q[a + 1],
      t = (d - s[a]) / (s[a + 1] - s[a] || 1)
    o[0] = p[0] + (r[0] - p[0]) * t
    o[1] = p[1] + (r[1] - p[1]) * t
    o[2] = p[2] + (r[2] - p[2]) * t
    return o
  }
  z(z) {
    let b = 0
    this.q.forEach((v, i) => {
      if (v[0] > 400 && abs(v[2] - z) < abs(this.q[b][2] - z) + (this.q[b][0] < 400 ? 1e4 : 0)) b = i
    })
    return this.s[b]
  }
}
// ---- one picture for all cars, in metres of the side: rows [v0, v1, lower and upper edge of the picture in metres]
const AW = 2048,
  AH = 1024,
  ROW = {
    ic: [0, 236, 0.35, 4.75, 26.4],
    eng: [236, 440, 0.35, 4.15, 18],
    box: [440, 600, 1, 4.1, 14],
    con: [600, 730, 1.2, 3.85, 12.2]
  },
  PATCH = {
    white: [1000, 1010, 14, 14],
    gang: [0, 740, 190, 280],
    nose: [200, 740, 190, 280],
    tim: [400, 740, 280, 280],
    log: [700, 740, 280, 60]
  }
function art() {
  const c = document.createElement('canvas'),
    k = LOW ? 0.5 : 1
  c.width = AW * k
  c.height = AH * k
  const g = c.getContext('2d')
  g.scale(k, k)
  g.fillStyle = '#fff'
  g.fillRect(0, 0, AW, AH)
  const F = 'Helvetica, Arial, sans-serif',
    GLASS = '#10161a'
  const row = (n, f) => {
      const [a, b, lo, hi, L] = ROW[n]
      g.save()
      g.beginPath()
      g.rect(0, a, AW, b - a)
      g.clip()
      g.translate(0, b)
      g.scale(AW / L, -(b - a) / (hi - lo))
      g.translate(0, -lo)
      f(L, lo, hi)
      g.restore()
    },
    R = (x, y, w, h, col) => {
      g.fillStyle = col
      g.fillRect(x, y, w, h)
    },
    rr = (x, y, w, h, r, col) => {
      g.fillStyle = col
      g.beginPath()
      g.roundRect(x, y, w, h, r)
      g.fill()
    },
    txt = (t, x, y, s, col, w = 700) => {
      g.save()
      g.translate(x, y)
      g.scale(1, -1)
      g.font = `${w} 100px ${F}`
      g.scale(s / 100, s / 100)
      g.fillStyle = col
      g.fillText(t, 0, 0)
      g.restore()
    },
    blob = (p, col) => {
      g.fillStyle = col
      g.beginPath()
      g.moveTo(p[0], p[1])
      for (let i = 2; i < p.length; i += 4) g.quadraticCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3])
      g.fill()
    },
    dirt = (L, lo, hi, a) => {
      const q = g.createLinearGradient(0, lo, 0, hi)
      q.addColorStop(0, `rgba(70,58,44,${a})`)
      q.addColorStop(0.45, 'rgba(70,58,44,0)')
      g.fillStyle = q
      g.fillRect(0, lo, L, hi - lo)
    }
  row('ic', (L, lo, hi) => {
    R(0, lo, L, hi, '#e2e5e4')
    R(0, lo, L, 0.5, '#7b8184')
    R(0, 4.5, L, 0.3, '#c9cdcd')
    const G = '#2f9a57',
      G2 = '#86bf6a'
    blob([3.4, 0.85, 5.2, 1.2, 6.1, 2.6, 6.9, 4, 8.8, 4.5, 6.6, 4.5, 6, 4.5, 4.8, 2.6, 3.4, 0.85], G)
    blob([1.2, 0.85, 3.6, 1.6, 4.4, 2.9, 4.9, 4.1, 6, 4.5, 4.6, 4.5, 4, 4.4, 3.4, 2, 1.2, 0.85], G2)
    blob(
      [
        L - 7.4,
        0.85,
        L - 5.6,
        1.4,
        L - 5,
        2.7,
        L - 4.4,
        4,
        L - 2.6,
        4.5,
        L - 4.4,
        4.5,
        L - 5.2,
        4.3,
        L - 5.8,
        2.1,
        L - 7.4,
        0.85
      ],
      G2
    )
    R(0, 2.96, L, 0.16, 'rgba(150,158,158,.55)')
    for (let x = 1.1; x < L - 1.6; x += 1.72) {
      rr(x, 3.12, 1.32, 0.78, 0.12, GLASS)
      if (x > 4.4 && x < L - 5.6) rr(x, 1.22, 1.32, 0.82, 0.12, GLASS)
    }
    for (const x of [2.5, L - 3.9]) {
      rr(x - 0.06, 0.72, 1.52, 2.16, 0.08, '#4b5254')
      rr(x, 0.78, 0.68, 2.04, 0.06, '#dfe3e1')
      rr(x + 0.72, 0.78, 0.68, 2.04, 0.06, '#dfe3e1')
      rr(x + 0.14, 1.6, 0.4, 0.95, 0.06, GLASS)
      rr(x + 0.86, 1.6, 0.4, 0.95, 0.06, GLASS)
    }
    R(0, 2.96, L, 0.025, '#b9bebd')
    R(0, 0.84, L, 0.03, '#6b7072')
    txt('VR', 13.1, 2.24, 0.62, G, 800)
    txt('InterCity', 9.3, 2.3, 0.4, '#5d6466', 600)
    txt('2', L - 4.7, 2.3, 0.5, '#333')
    dirt(L, lo, 2.4, 0.4)
  })
  row('eng', (L, lo, hi) => {
    R(0, lo, L, hi, '#eef0ee')
    R(0, lo, L, 1.85, '#c4131f')
    blob([0, 0.35, 0, 4.2, 2.2, 4.2, 2.8, 2.6, 4.6, 2.2, 4.6, 0.35], '#c4131f')
    blob([L, 0.35, L, 4.2, L - 2.2, 4.2, L - 2.8, 2.6, L - 4.6, 2.2, L - 4.6, 0.35], '#c4131f')
    R(0, lo, L, 0.42, '#3b3e40')
    R(4.2, 2.2, L - 8.4, 0.07, '#8e9496')
    for (let i = 0; i < 4; i++) {
      R(5.2 + i * 2.05, 2.75, 1.5, 0.85, '#7d8486')
      for (let j = 0; j < 7; j++) R(5.25 + i * 2.05, 2.8 + j * 0.115, 1.4, 0.045, '#454b4d')
    }
    for (const x of [1.05, L - 1.95]) rr(x, 2.35, 0.9, 0.85, 0.08, GLASS)
    for (const x of [2.5, L - 3.2]) {
      rr(x, 0.9, 0.7, 2.2, 0.05, '#a80f1a')
      rr(x + 0.12, 2.35, 0.46, 0.6, 0.05, GLASS)
    }
    txt('VR', 8.1, 0.95, 0.95, '#fff', 800)
    txt('Sr2 3225', 5.1, 1.1, 0.3, '#fff', 600)
    dirt(L, lo, 2.4, 0.5)
  })
  row('box', (L, lo, hi) => {
    R(0, lo, L, hi, '#d9d6cf')
    for (let i = 0; i < 56; i++) {
      R((i * L) / 56, lo, 0.05, hi, 'rgba(0,0,0,.20)')
      R((i * L) / 56 + 0.05, lo, 0.05, hi, 'rgba(255,255,255,.25)')
    }
    for (const x of [L / 4, L / 2, (3 * L) / 4]) R(x - 0.05, lo, 0.1, hi, 'rgba(20,20,20,.55)')
    R(0, lo, L, 0.14, '#333')
    R(0, hi - 0.12, L, 0.12, '#8a8780')
    R(L / 2 - 1.6, 1.5, 1.3, 0.6, 'rgba(240,240,236,.8)')
    txt('VR', 3.8, 2.4, 0.8, 'rgba(255,255,255,.75)', 800)
    dirt(L, lo, hi, 0.75)
  })
  row('con', (L, lo, hi) => {
    R(0, lo, L, hi, '#e4e4e2')
    for (let i = 0; i < 44; i++) {
      R((i * L) / 44, lo, 0.09, hi, 'rgba(0,0,0,.26)')
      R((i * L) / 44 + 0.13, lo, 0.05, hi, 'rgba(255,255,255,.4)')
    }
    R(0, lo, L, 0.13, '#7d7d7d')
    R(0, hi - 0.12, L, 0.12, '#9a9a9a')
    for (const x of [0, L / 2 - 0.05, L - 0.12]) R(x, lo, 0.12, hi, '#666')
    dirt(L, lo, hi, 0.4)
  })
  {
    const [x, y, w, h] = PATCH.gang
    g.fillStyle = '#e2e5e3'
    g.fillRect(x, y, w, h)
    g.fillStyle = '#c4cac8'
    g.fillRect(x, y, w, h * 0.22)
    g.fillStyle = '#1b1e20'
    g.fillRect(x + w * 0.27, y + h * 0.28, w * 0.46, h * 0.62)
    g.fillStyle = '#3a3f42'
    g.fillRect(x + w * 0.35, y + h * 0.34, w * 0.3, h * 0.54)
    g.fillStyle = '#6c7274'
    g.fillRect(x, y + h * 0.9, w, h * 0.1)
  }
  {
    const [x, y, w, h] = PATCH.nose
    g.fillStyle = '#c4131f'
    g.fillRect(x, y, w, h)
    g.fillStyle = '#eef0ee'
    g.fillRect(x, y + h * 0.52, w, h * 0.08)
    g.fillStyle = GLASS
    g.beginPath()
    g.roundRect(x + w * 0.07, y + h * 0.13, w * 0.86, h * 0.33, 14)
    g.fill()
    g.fillStyle = '#c4131f'
    g.fillRect(x + w * 0.485, y + h * 0.13, w * 0.03, h * 0.33)
    g.fillStyle = '#fff'
    g.font = `800 40px ${F}`
    g.textAlign = 'center'
    g.fillText('VR', x + w / 2, y + h * 0.76)
    g.textAlign = 'left'
    g.fillStyle = '#2c2f31'
    g.fillRect(x, y + h * 0.87, w, h * 0.13)
  }
  {
    const [x, y, w, h] = PATCH.tim
    g.fillStyle = '#2c2119'
    g.fillRect(x, y, w, h)
    for (let j = 0; j < 11; j++)
      for (let i = 0; i < 11; i++) {
        const X = x + 13 + i * 26 + (j & 1 ? 12 : 0),
          Y = y + 13 + j * 26,
          r = 10 + ((i * 7 + j * 5) % 5)
        g.fillStyle = '#4a382a'
        g.beginPath()
        g.arc(X, Y, r + 1.5, 0, 7)
        g.fill()
        g.fillStyle = ['#c9a677', '#b8925f', '#d6b88c', '#a98455'][(i * 3 + j) % 4]
        g.beginPath()
        g.arc(X, Y, r, 0, 7)
        g.fill()
      }
  }
  {
    const [x, y, w, h] = PATCH.log
    for (let j = 0; j < 8; j++) {
      g.fillStyle = ['#6d5a48', '#8b7257', '#5a4a3b', '#7d6852'][j % 4]
      g.fillRect(x, y + (j * h) / 8, w, h / 8)
      g.fillStyle = 'rgba(20,14,9,.7)'
      g.fillRect(x, y + (j * h) / 8, w, 1.6)
    }
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = LOW ? 2 : 8
  return t
}
// ---- shapes. aE: 1 = side with windows that are lit at night, 2 = lamp
const fin = (P, T, c, e = 0) => {
  const n = P.length / 3,
    N = new Float32Array(n * 3),
    a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    o = new THREE.Vector3()
  for (let i = 0; i < n; i += 3) {
    o.fromArray(P, i * 3)
    a.fromArray(P, i * 3 + 3).sub(o)
    b.fromArray(P, i * 3 + 6).sub(o)
    a.cross(b).normalize()
    for (let k = 0; k < 3; k++) a.toArray(N, (i + k) * 3)
  }
  const g = new THREE.BufferGeometry(),
    C = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) C.set(c, i * 3)
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2))
  g.setAttribute('color', new THREE.BufferAttribute(C, 3))
  g.setAttribute('aE', new THREE.BufferAttribute(new Float32Array(n).fill(e), 1))
  return g
}
const [wx, wy, ww, wh] = PATCH.white,
  WU = (wx + ww / 2) / AW,
  WV = 1 - (wy + wh / 2) / AH,
  plain = (g, c, e = 0) => {
    g = g.index ? g.toNonIndexed() : g
    const n = g.attributes.position.count,
      C = new Float32Array(n * 3),
      t = new Float32Array(n * 2)
    for (let i = 0; i < n; i++) {
      C.set(c, i * 3)
      t[i * 2] = WU
      t[i * 2 + 1] = WV
    }
    g.setAttribute('color', new THREE.BufferAttribute(C, 3))
    g.setAttribute('uv', new THREE.BufferAttribute(t, 2))
    g.setAttribute('aE', new THREE.BufferAttribute(new Float32Array(n).fill(e), 1))
    return g
  }
const box = (w, h, d, x, y, z, c, e) => plain(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c, e),
  rod = (a, b, r, c) => {
    const A = new THREE.Vector3(...a),
      B = new THREE.Vector3(...b),
      d = B.clone().sub(A),
      l = d.length()
    return plain(
      new THREE.CylinderGeometry(r, r, l, 5, 1)
        .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(l)))
        .translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2),
      c
    )
  }
const DK = [0.035, 0.036, 0.038],
  ROOF = [0.42, 0.44, 0.44],
  WHITE = [1, 1, 1]
// body: right half of the cross section from below, the length may shrink with height (slanted nose)
function hull(pr, L, row, roof, end, slant = () => 0, e = 0) {
  const [a, b, lo, hi, LL] = ROW[row],
    S = [[], []],
    T = [[], []],
    v = (y) => 1 - (b - ((min(hi, max(lo, y)) - lo) / (hi - lo)) * (b - a)) / AH,
    z = (y) => L / 2 - slant(y),
    u = (q) => 0.5 + q / LL
  for (let i = 0; i + 1 < pr.length; i++) {
    const [x0, y0] = pr[i],
      [x1, y1] = pr[i + 1],
      k = y1 > hi + 0.02 ? 1 : 0
    for (const s of [1, -1]) {
      const q = [
        [s * x0, y0, -s * z(y0)],
        [s * x0, y0, s * z(y0)],
        [s * x1, y1, s * z(y1)],
        [s * x1, y1, -s * z(y1)]
      ].reverse()
      for (const j of [0, 1, 2, 0, 2, 3]) {
        S[k].push(...q[j])
        T[k].push(...(k ? [WU, WV] : [u(-s * q[j][2]), v(q[j][1])]))
      }
    }
  }
  const E = [],
    ET = [],
    [px, py, pw, ph] = PATCH[end] || PATCH.white,
    y0 = pr[0][1],
    y1 = pr.at(-1)[1],
    hw = max(...pr.map((p) => p[0]))
  for (let i = 0; i + 1 < pr.length; i++)
    for (const s of [1, -1]) {
      const [ax, ay] = pr[i],
        [bx, by] = pr[i + 1],
        q = [
          [-ax, ay],
          [ax, ay],
          [bx, by],
          [-bx, by]
        ]
      for (const j of s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) {
        const [X, Y] = q[j]
        E.push(X, Y, s * z(Y))
        ET.push((px + pw * (0.5 + (s * X) / (2 * hw))) / AW, 1 - (py + ph * (1 - (Y - y0) / (y1 - y0))) / AH)
      }
    }
  return [fin(S[0], T[0], WHITE, e), ...(S[1].length ? [fin(S[1], T[1], roof)] : []), fin(E, ET, end ? WHITE : roof, e)]
}
const wheels = (zs) =>
  zs.flatMap((z) => [
    box(2.3, 0.42, 2.9, 0, 0.62, z, DK),
    ...[-1.25, 1.25].flatMap((d) =>
      [-1, 1].map((s) =>
        plain(
          new THREE.CylinderGeometry(0.46, 0.46, 0.14, LOW ? 8 : 14).rotateZ(PI / 2).translate(s * 0.78, 0.46, z + d),
          [0.09, 0.075, 0.06]
        )
      )
    )
  ])
const HEIGHT = { ic: 5.2, con: 3.86, box: 4.33, log: 3.535 }
const CAR = {
  ic: {
    L: 26.9,
    b: 9.9,
    make: () => [
      ...hull(
        [
          [1.36, 0.35],
          [1.58, 0.72],
          [1.6, 2.4],
          [1.6, 3.95],
          [1.5, 4.5],
          [1.26, 4.86],
          [0.75, 5.1],
          [0, 5.2]
        ],
        26.4,
        'ic',
        ROOF,
        'gang',
        undefined,
        1
      ),
      ...wheels([-9.9, 9.9]),
      box(2.2, 0.3, 12, 0, 0.42, 0, DK),
      box(1.5, 3.4, 0.5, 0, 2.6, 13.35, DK),
      box(1.2, 0.12, 3.4, 0, 5.2, -7, [0.3, 0.31, 0.32]),
      box(1.2, 0.12, 3.4, 0, 5.2, 7, [0.3, 0.31, 0.32])
    ]
  },
  eng: {
    L: 18.6,
    b: 5.4,
    make: () => {
      const y = 5.35,
        S = [
          ...hull(
            [
              [1.3, 0.35],
              [1.46, 0.7],
              [1.5, 2.2],
              [1.46, 3.4],
              [1.3, 3.95],
              [1.05, 4.2],
              [0, 4.3]
            ],
            18,
            'eng',
            [0.36, 0.38, 0.39],
            'nose',
            (q) => (q < 1.7 ? 0.1 + (1.7 - q) * 0.1 : 0.1 + (q - 1.7) * 0.5),
            1
          ),
          ...wheels([-5.4, 5.4]),
          box(1.7, 0.35, 9, 0, 4.4, 0, [0.22, 0.23, 0.24])
        ]
      for (const s of [-1, 1]) {
        S.push(box(2.5, 0.5, 0.3, 0, 0.55, s * 8.85, DK))
        for (const x of [-1.02, 1.02])
          S.push(
            box(0.34, 0.2, 0.08, x, 1.42, s * 8.92, [1, 0.96, 0.86], 2),
            plain(new THREE.CylinderGeometry(0.2, 0.2, 0.5, 8).rotateX(PI / 2).translate(x * 0.86, 0.98, s * 9.05), DK)
          )
      }
      for (const s of [-1, 1])
        for (const x of [-0.5, 0.5]) {
          const h = s > 0 ? 5.98 : 4.72
          S.push(
            rod([x, 4.4, s * 5.6], [x, (4.4 + h) / 2 + 0.05, s * 6.7], 0.035, DK),
            rod([x, (4.4 + h) / 2 + 0.05, s * 6.7], [x, h, s * 5.5], 0.03, DK)
          )
        }
      for (const s of [-1, 1]) S.push(box(1.7, 0.05, 0.35, 0, s > 0 ? 6 : 4.75, s * 5.5, DK))
      void y
      return S
    }
  },
  box: {
    L: 15.4,
    b: 4.6,
    make: () => [
      ...hull(
        [
          [1.42, 1],
          [1.45, 3.3],
          [1.4, 3.75],
          [1.15, 4.1],
          [0.6, 4.28],
          [0, 4.33]
        ],
        14,
        'box',
        [0.62, 0.62, 0.6],
        0
      ),
      ...wheels([-4.6, 4.6]),
      box(2.7, 0.2, 14.4, 0, 0.92, 0, DK),
      box(0.2, 0.2, 15.4, 0, 0.95, 0, DK)
    ]
  },
  con: {
    L: 13.9,
    b: 4.6,
    make: () => [
      ...hull(
        [
          [1.22, 1.2],
          [1.22, 3.85],
          [0, 3.86]
        ],
        12.2,
        'con',
        [0.7, 0.7, 0.7],
        0
      ),
      ...wheels([-4.6, 4.6]),
      box(2.6, 0.24, 13.2, 0, 1.05, 0, [0.16, 0.07, 0.05]),
      box(0.2, 0.2, 13.9, 0, 0.98, 0, DK)
    ]
  },
  log: {
    L: 14.6,
    b: 4.6,
    make: () => {
      const S = [
        ...wheels([-4.6, 4.6]),
        box(2.7, 0.24, 13.6, 0, 1.05, 0, [0.17, 0.05, 0.03]),
        box(0.2, 0.2, 14.6, 0, 0.98, 0, DK)
      ]
      for (const z of [-3.4, 3.4]) {
        const g = new THREE.BoxGeometry(2.5, 2.35, 5.9).toNonIndexed(),
          q = plain(g, WHITE),
          t = q.attributes.uv,
          n = q.attributes.normal,
          p = q.attributes.position
        for (let i = 0; i < t.count; i++) {
          const [x, y, w, h] = abs(n.getZ(i)) > 0.5 ? PATCH.tim : PATCH.log,
            a = abs(n.getZ(i)) > 0.5 ? p.getX(i) / 2.5 + 0.5 : p.getZ(i) / 5.9 + 0.5,
            b = abs(n.getY(i)) > 0.5 ? p.getX(i) / 2.5 + 0.5 : p.getY(i) / 2.35 + 0.5
          t.setXY(i, (x + a * w) / AW, 1 - (y + (1 - b) * h) / AH)
        }
        S.push(q.translate(0, 2.36, z))
        for (const d of [-2, 2])
          for (const s of [-1, 1]) S.push(box(0.1, 2.6, 0.14, s * 1.32, 2.4, z + d, [0.16, 0.05, 0.03]))
      }
      return S
    }
  }
}
const TINT = [
    [0.32, 0.14, 0.08],
    [0.1, 0.2, 0.15],
    [0.55, 0.55, 0.52],
    [0.05, 0.13, 0.32],
    [0.42, 0.05, 0.04],
    [0.7, 0.34, 0.05],
    [0.62, 0.62, 0.6]
  ].map((c) => new THREE.Color(...c)),
  ONE = new THREE.Color(1, 1, 1)
// what stands at the platforms and in the yard: track, z of the engine's end (or of the first wagon), engine first or last, cars
const STAND = [
  ['t1', -66, 1, 7],
  ['t4', -262, 1, 6],
  ['t5', 60, 1, 5]
]
export const portals = PORT
// single masts beside the line along the lake: x, z, direction (arm along +x of the mast towards the track)
export const masts = (() => {
  const p = TK.t2,
    L = []
  let q = 0
  for (let i = 0; i + 3 < p.length && p[i] < 380; i += 2) {
    const dx = p[i + 2] - p[i],
      dz = p[i + 3] - p[i + 1],
      l = hypot(dx, dz)
    for (; q < l; q += 58) {
      const t = q / l,
        x = p[i] + dx * t,
        z = p[i + 1] + dz * t,
        nx = -dz / l,
        nz = dx / l
      L.push([x + nx * 3.3, z + nz * 3.3, atan2(nz, -nx)])
    }
    q -= l
  }
  return L
})()
let TR = null
const tracks = (W) =>
  (TR ||= {
    W,
    t: Object.fromEntries(Object.entries(TK).map(([k, p]) => [k, new Track(p, W, 40, BED[k])])),
    y: YARD.map((p) => new Track(p, W, 1000))
  })
// contact wire and carrying wire over every track: [from, to, radius] for props3d.js
export function railWires(W) {
  const { t, y } = tracks(W),
    L = [],
    a = [],
    b = []
  for (const [k, T] of [...Object.entries(t), ...y.map((v, i) => ['y' + i, v])]) {
    const st = 55
    for (let s = 0; s + 5 < T.L; s += st) {
      const e = min(T.L, s + st)
      T.at(s, a)
      T.at(e, b)
      if (LOW && a[0] < 300) continue
      const A = [a[0], a[1] + RAIL + 5.95, a[2]],
        B = [b[0], b[1] + RAIL + 5.95, b[2]]
      if (abs(A[1] - B[1]) > 3) continue
      L.push([A, B, 0.011])
      let p = [A[0], A[1] + 1.35, A[2]]
      const n = LOW ? 2 : 4
      for (let i = 1; i <= n; i++) {
        const f = i / n,
          q = [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f + 1.35 - 3.6 * f * (1 - f), A[2] + (B[2] - A[2]) * f]
        L.push([p, q, 0.011])
        if (i < n && a[0] > 300) L.push([q, [q[0], A[1] + (B[1] - A[1]) * f, q[2]], 0.006])
        p = q
      }
    }
    void k
  }
  return L
}
export class Trains {
  constructor(renderer, scene, camera, W) {
    Object.assign(this, { r: renderer, scene, camera, W, on: false, t: 0 })
    this.g = new THREE.Group()
    this.g.name = 'trains'
    scene.add(this.g)
    this.load().catch((e) => console.warn('no trains', e))
  }
  async load() {
    await new Promise((r) => setTimeout(r, 1200))
    const { t, y } = tracks(this.W)
    await new Promise((r) => setTimeout(r, 30))
    const map = art(),
      m = (this.m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.42, metalness: 0.08 }))
    m.customProgramCacheKey = () => 'train'
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, {
        uSnow: U.uSnow,
        uWet: U.uWet,
        uNight: U.uNight,
        tW: U.tW,
        tLamp: U.tLamp,
        uW: U.uW,
        uMk: U.uMk
      })
      s.vertexShader = s.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute float aE; varying float vE,vLz,vLy; varying vec3 vW3,vN3; flat varying float vId;'
        )
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\n{ mat4 I_=modelMatrix*instanceMatrix; vW3=(I_*vec4(transformed,1.)).xyz; vN3=normalize(mat3(I_)*objectNormal); vE=aE; vLz=position.z; vLy=position.y; vId=fract(I_[3].x*.37+I_[3].z*.011); }'
        )
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\nuniform sampler2D tW,tLamp; uniform float uSnow,uWet,uNight; uniform vec4 uW; varying float vE,vLz,vLy; varying vec3 vW3,vN3; flat varying float vId;\n${lampGLSL()}`
        )
        .replace(
          '#include <lights_physical_fragment>',
          `{ vec3 n3_=normalize(vN3); float wn_=step(.5,vE)*step(vE,1.5)*smoothstep(.022,.010,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b))); float sn_=uSnow*smoothstep(.55,.85,n3_.y+(texture2D(tW,vW3.xz*.23).b-.5)*.3)*.94; diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.2*uWet*(1.-uSnow)*max(n3_.y,0.)),vec3(.80,.84,.90),sn_); roughnessFactor=mix(mix(roughnessFactor,.05,wn_),.85,sn_); metalnessFactor*=1.-sn_; totalEmissiveRadiance+=diffuseColor.rgb*lampL(vW3+n3_,1.8); float w_=fract(sin(floor(vLz/1.72)*12.98+vId*91.)*43758.5); { // through the lit panes: ceiling lamps, backs of the seats, heads of passengers; the windows of doors and of the engine are dimmer
  bool up_=vLy>2.7; float y_=up_?(vLy-3.12)/.78:(vLy-1.22)/.82,s_=vLz/.86,i_=floor(s_),r_=fract(sin(i_*78.23+vId*41.+(up_?7.:0.))*43758.5),f_=fract(s_)-.35; vec3 c_=vec3(1.,.80,.52)*(y_>.88?.5:.045+.055*y_); if(abs(f_)<.19-.05*smoothstep(.38,.5,y_)&&y_<.5) c_=vec3(.006,.0085,.016); else if(r_>.42&&length(vec2(f_*.86+.02,(y_-.56)*.80))<.10) c_=r_>.7?vec3(.026,.015,.010):vec3(.010,.006,.004);
  if(vLy>2.08&&vLy<3.05) c_=vec3(1.,.80,.52)*.04; totalEmissiveRadiance+=c_*wn_*uNight*(.75+.35*w_)*step(.1,w_); } totalEmissiveRadiance+=step(1.5,vE)*vec3(1.,.93,.78)*(.8+9.*uNight); }\n#include <lights_physical_fragment>`
        )
    }
    this.geo = {}
    this.geo2 = {}
    for (const k in CAR) {
      const S = CAR[k].make(),
        v = new THREE.Vector3()
      this.geo[k] = mergeGeometries(S)
      this.geo2[k] = mergeGeometries(
        S.filter((g) => {
          g.computeBoundingBox()
          g.boundingBox.getSize(v)
          return max(v.x, v.y, v.z) > 3
        })
      )
      /* from afar: without wheels and small parts */ await new Promise((r) => setTimeout(r, 0))
    }
    const mesh = (k, n) => {
        const q = new THREE.InstancedMesh(this.geo[k], m, n)
        q.castShadow = q.receiveShadow = true
        q.name = 'train_' + k
        q.userData.k = k
        return q
      },
      all = []
    // Keep an engine and a connected rake on each siding. Some sidings
    // converge at the south end. Keep the shorter branch clear of its switch.
    this.go = [
      { T: t.t3, dir: -1, s: t.t3.z(-112), stop: t.t3.z(-112), st: 0, w: 38, v: 0, N: 5 },
      { T: t.t2, dir: 1, s: 700, stop: t.t2.z(108), st: 1, w: 0, v: 22, N: 5 }
    ]
    for (const [k, z, , N] of STAND) this.go.push({ T: t[k], N, s: t[k].z(z), dir: -1, v: 0, st: 0, parked: true })
    const counts = {}
    for (const g of this.go) g.wagons = Array.from({ length: g.N }, () => ({ k: 'ic', color: ONE }))
    for (const [i, T] of y.entries()) {
      // The final yard polyline retraces siding 4.
      if (i === 9) continue
      const end = { 3: 282, 5: 303, 6: 203 }[i] || T.L - 8,
        s = { 3: 110, 5: 125, 6: 85 }[i] || end * 0.27 // three sidings begin in a hall: the wagons stand clear of its wall
      const wagons = [],
        n = Math.floor((end * 0.46) / 15.4)
      for (let j = 0; j < n; j++) {
        const k = ['box', 'con', 'log'][(i + Math.floor(j / 5)) % 3]
        wagons.push({ k, color: k === 'log' ? ONE : TINT[(i + (k === 'con' ? j : 0)) % TINT.length] })
      }
      this.go.push({ T, wagons, end, s, dir: -1, v: 0, st: 0, freight: true, parked: true })
    }
    for (const g of this.go) {
      g.boxes = []
      g.length = CAR.eng.L
      for (const w of g.wagons) {
        const car = CAR[w.k]
        w.offset = g.length + car.L / 2
        g.length += car.L
        w.id = counts[w.k] || 0
        counts[w.k] = w.id + 1
      }
    }
    this.fleet = {}
    for (const [k, n] of Object.entries({ eng: this.go.length, ...counts })) {
      const q = (this.fleet[k] = mesh(k, n))
      for (let i = 0; i < n; i++) q.setColorAt(i, ONE)
      q.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      q.frustumCulled = false
      all.push(q)
    }
    for (const g of this.go) for (const w of g.wagons) this.fleet[w.k].setColorAt(w.id, w.color)
    await warm(this.r, this.scene, this.camera, { traverse: (f) => all.forEach(f) }, 8000)
    for (const q of all) this.g.add(q)
    this.all = all
    this.on = true
    this.move(0, true)
  }
  pose(T, s, b, m) {
    const o = (this.o1 ||= []),
      q = (this.o2 ||= [])
    T.at(max(0, s - b), o)
    T.at(min(T.L, s + b), q)
    const dx = q[0] - o[0],
      dy = q[1] - o[1],
      dz = q[2] - o[2],
      l = hypot(dx, dz) || 1,
      a = atan2(dx, dz),
      p = -atan2(dy, l),
      c = cos(a),
      n = sin(a),
      cp = cos(p),
      sp = sin(p)
    m[0] = c
    m[1] = 0
    m[2] = -n
    m[3] = 0
    m[4] = n * sp
    m[5] = cp
    m[6] = c * sp
    m[7] = 0
    m[8] = n * cp
    m[9] = -sp
    m[10] = c * cp
    m[11] = 0
    m[12] = (o[0] + q[0]) / 2
    m[13] = (o[1] + q[1]) / 2 + RAIL
    m[14] = (o[2] + q[2]) / 2
    m[15] = 1
    return m
  }
  // st 0: at the platform, 1: running, 2: gone. The engine leads; dir -1 runs north (towards smaller s)
  move(dt, all) {
    this.go.forEach((g, i) => {
      const len = g.length + 9.3
      if (g === this.driver || g.parked) {
        /* held by driver or parked */
      } else if (g.st === 0) {
        if ((g.w -= dt) < 0) {
          g.st = 1
          g.out = g.scheduledOut ?? true
          g.scheduledOut = null
        }
      } else if (g.st === 2) {
        if ((g.w -= dt) < 0) {
          g.st = 1
          g.out = false
          g.s = g.dir < 0 ? g.T.L + 10 : -10
          g.v = 20
        }
      } else {
        const d = g.out ? 1e9 : (g.stop - g.s) * g.dir,
          vm = min(23, Math.sqrt(max(0, 2 * 0.55 * d)))
        g.v += max(-1.2 * dt, min(0.45 * dt, vm - g.v))
        g.s += g.dir * g.v * dt
        if (!g.out && d < 0.4) {
          g.st = 0
          g.w = 50
          g.v = 0
        }
        if (g.out && (g.dir < 0 ? g.s < -len : g.s > g.T.L + len)) {
          g.st = 2
          g.w = 45
        }
      }
      if (
        !g.v &&
        !all &&
        !g.dirty &&
        g.boxes.length &&
        (g.boxes[0].id !== undefined || this.W.solid?.state !== 'ready')
      )
        return
      g.dirty = false
      const m = (this.b ||= new Float32Array(16)),
        solids = this.W.solid
      const set = (q, j, s, car, index) => {
        const A = q.instanceMatrix.array,
          b = (g.boxes[index] ||= { k: 'train', half: car.L / 2 })
        b.hide = g.st === 2 || s < car.b || s > g.T.L - car.b
        if (b.hide) A.fill(0, j * 16, j * 16 + 16)
        else {
          this.pose(g.T, s, car.b, m)
          A.set(m, j * 16)
          q.instanceMatrix.needsUpdate = true
          b.x = m[12]
          b.y = m[13]
          b.z = m[14]
          b.a = atan2(m[8], m[10])
          if (solids?.state === 'ready') {
            if (b.id === undefined)
              b.id = solids.add(WALL, b.x, b.z, b.a, 1.55, b.half, 0.05, b.y - 0.6, b.y + 4.6, 0, b)
            else if (abs(s - b.last) > 0.25 || !g.v) solids.move(b.id, b.x, b.z, b.a, b.y - 0.6, b.y + 4.6)
            else return
            b.last = s
          }
        }
        q.instanceMatrix.needsUpdate = true
      }
      set(this.fleet.eng, i, g.s - (g.dir * CAR.eng.L) / 2, CAR.eng, 0)
      for (const [j, w] of g.wagons.entries()) set(this.fleet[w.k], w.id, g.s - g.dir * w.offset, CAR[w.k], j + 1)
    })
  }
  board(g, S, wagon = 0, roof = false) {
    this.driver = g
    this.wagon = wagon
    this.n = 0
    g.reverseTime = g.acc = 0
    S.mode = 'train'
    S.speed = 0
    this.view(S, roof)
  }
  switchRoof(S) {
    this.view(S, !S.roof)
  }
  view(S, roof) {
    S.roof = roof ? { kind: 'roof', index: this.wagon, side: -0.52, sway: 0, phase: 0, pace: 0 } : null
    Object.assign(S, { cam: 1, td: null, pitch: roof ? -0.19 : -0.25, idle: 5 })
    this.follow(S, 0)
    S.yaw = this.a + (roof ? 0.13 : 0.48)
  }
  release(S) {
    S.roof = null
    const g = this.driver
    if (!g) return
    this.driver = null
    if (!g.parked) {
      g.scheduledOut = (g.s - g.stop) * g.dir >= -1
      g.st = 0
      g.w = 18
    }
    g.v = 0
    g.dirty = true
  }
  bounds(g) {
    return g.dir > 0 ? [g.length + 1, g.T.L - 1] : [1, (g.end ?? g.T.L) - 1 - g.length]
  }
  drive(dt, S, K, input) {
    const g = this.driver,
      keys = controls(K, input),
      [lo, hi] = this.bounds(g)
    const r = S.roof
    if (r) {
      const prev = r.side
      r.side = clamp(prev + keys.steer * dt * 1.65, -0.78, 0.78)
      r.phase = (r.phase + abs(r.side - prev) / 0.85) % 1
      r.sway += ((r.side - prev) / Math.max(dt, 0.001) - r.sway) * ease(10, dt)
      r.pace = Math.min(1, abs(g.v) / 19)
    }
    const n = Math.ceil(dt * 60)
    for (let i = 0; i < n; i++) railStep(g, keys, dt / n, lo, hi, this.grade)
    g.dirty = true
    this.follow(S, dt)
  }
  follow(S, dt) {
    const g = this.driver,
      m = this.pose(g.T, g.s - g.dir * 9.3, 5.4, this.b)
    this.a = atan2(-g.dir * m[8], -g.dir * m[10])
    this.grade = clamp(m[9] * g.dir, -0.035, 0.035)
    const r = S.roof
    if (r) {
      // Use the wagon's two bogies, just as the visible carriage does. A
      // constant offset from the engine drifts off the deck in a curve.
      const w = g.wagons[r.index]
      this.pose(g.T, g.s - g.dir * w.offset, CAR[w.k].b, m)
      r.a = atan2(-g.dir * m[8], -g.dir * m[10])
      const side = r.side * g.dir,
        aft = w.k === 'log' ? -3.4 : 0
      const crown = w.k === 'ic' ? 0.135 : w.k === 'box' ? 0.09 : 0
      const h = HEIGHT[w.k] - abs(side) * crown
      S.p.set(
        m[12] + m[0] * side + m[4] * h + m[8] * aft,
        m[13] + m[5] * h + m[9] * aft,
        m[14] + m[2] * side + m[6] * h + m[10] * aft
      )
    } else S.p.set(m[12], m[13], m[14])
    S.idle += dt
    if (S.idle > 1.1) {
      S.yaw += wrap((r ? r.a : this.a) + (S.cam ? (r ? 0.13 : 0.48) : 0) - S.yaw) * ease(3.2, dt)
      S.pitch +=
        ((r ? (S.cam ? -0.19 : -0.07) : S.cam ? -0.25 : (this.seat?.pitch ?? -0.08)) + this.grade - S.pitch) *
        ease(3, dt)
    }
  }
  eye(S, cp, third) {
    if (S.roof) {
      if (S.cam) third(5.2, 1.2, 0.42)
      else cp.set(S.p.x, S.p.y + 1.35 - S.roof.pace * 0.16, S.p.z)
    } else if (S.cam) third(21, 4.2, 0)
    else if (!this.seat?.eye(cp))
      cp.set(S.p.x - 9.45 * sin(this.a), S.p.y + 3.4 + this.grade * 9.45, S.p.z - 9.45 * cos(this.a))
  }
  update(dt) {
    if (!this.on) return
    this.move(dt)
    const p = this.camera.position
    if ((this.n = (this.n || 0) + 1) % 12 !== 1) return
    const up = min(1, max(0, (p.y - this.W.height(p.x, p.z) - 12) / 50)),
      z = this.camera.projectionMatrix.elements[5] / 1.6
    for (const q of this.all) {
      const A = q.instanceMatrix.array
      let d = 1e9
      for (let i = 12; i < q.count * 16; i += 16)
        if (A[i + 3]) d = min(d, hypot(A[i] - p.x, A[i + 2] - p.z, A[i + 1] - p.y))
      d /= z
      q.visible = d < 600 + 3400 * up
      q.geometry = (d > 420 ? this.geo2 : this.geo)[q.userData.k]
      q.castShadow = d < 300
    }
  }
}
