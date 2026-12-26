// Eight Arms, One Ramen Pot — a pure-code illustration.
// Zero dependencies: own rasterizer + own PNG encoder (only node builtins).
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync, chmodSync } from "node:fs";
import { join } from "node:path";

const W = 1024, H = 1024;
const buf = new Uint8Array(W * H * 4);
type C = [number, number, number, number?];
const hex = (s: string): C => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16), 255];
function px(x: number, y: number, c: C) {
  x |= 0; y |= 0;
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const a = (c[3] ?? 255) / 255, i = (y * W + x) * 4;
  buf[i] = c[0] * a + buf[i] * (1 - a);
  buf[i + 1] = c[1] * a + buf[i + 1] * (1 - a);
  buf[i + 2] = c[2] * a + buf[i + 2] * (1 - a);
  buf[i + 3] = 255;
}
function rect(x: number, y: number, w: number, h: number, c: C) {
  for (let j = Math.max(0, y | 0); j < Math.min(H, y + h); j++)
    for (let i = Math.max(0, x | 0); i < Math.min(W, x + w); i++) px(i, j, c);
}
function ellipse(cx: number, cy: number, rx: number, ry: number, c: C) {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const dx = (x - cx) / rx, dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1) px(x, y, c);
    }
}
const circle = (cx: number, cy: number, r: number, c: C) => ellipse(cx, cy, r, r, c);
function ring(cx: number, cy: number, rx: number, ry: number, t: number, c: C) {
  for (let y = Math.floor(cy - ry - t); y <= cy + ry + t; y++)
    for (let x = Math.floor(cx - rx - t); x <= cx + rx + t; x++) {
      const dx = (x - cx) / rx, dy = (y - cy) / ry, d = Math.sqrt(dx * dx + dy * dy);
      if (Math.abs(d - 1) * Math.min(rx, ry) <= t / 2) px(x, y, c);
    }
}
function poly(pts: [number, number][], c: C) {
  let mnY = 1e9, mxY = -1e9;
  for (const p of pts) { mnY = Math.min(mnY, p[1]); mxY = Math.max(mxY, p[1]); }
  for (let y = Math.floor(mnY); y <= mxY; y++) {
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
      if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) xs.push(x1 + (y - y1) / (y2 - y1) * (x2 - x1));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2)
      for (let x = Math.ceil(xs[k]); x <= xs[k + 1]; x++) px(x, y, c);
  }
}
// Thick tapered stroke along a cubic bezier — tentacles, steam, noodle strands.
function bez(p: [number, number][], r0: number, r1: number, c: C, suckers = false) {
  const N = 90;
  for (let s = 0; s <= N; s++) {
    const t = s / N, u = 1 - t;
    const x = u*u*u*p[0][0] + 3*u*u*t*p[1][0] + 3*u*t*t*p[2][0] + t*t*t*p[3][0];
    const y = u*u*u*p[0][1] + 3*u*u*t*p[1][1] + 3*u*t*t*p[2][1] + t*t*t*p[3][1];
    circle(x, y, r0 + (r1 - r0) * t, c);
    if (suckers && s % 11 === 5 && t > 0.25) circle(x, y + (r0 + (r1 - r0) * t) * 0.45, 6.5, [255, 205, 180, 190]);
  }
}
function line(x1: number, y1: number, x2: number, y2: number, r: number, c: C) {
  const n = Math.max(2, Math.ceil(Math.hypot(x2 - x1, y2 - y1)));
  for (let s = 0; s <= n; s++) circle(x1 + (x2 - x1) * s / n, y1 + (y2 - y1) * s / n, r, c);
}
function rrect(x: number, y: number, w: number, h: number, r: number, c: C) {
  rect(x + r, y, w - 2 * r, h, c); rect(x, y + r, w, h - 2 * r, c);
  circle(x + r, y + r, r, c); circle(x + w - r, y + r, r, c);
  circle(x + r, y + h - r, r, c); circle(x + w - r, y + h - r, r, c);
}
// Deterministic pseudo-random for sparkle / grain placement.
let seed = 918097;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;

// ---- Palette ----
const INK = hex("#33182b"), OCT = hex("#ef6a52"), OCT_D = hex("#c73e33"), OCT_L = hex("#ffb59a");
const CREAM = hex("#fff3dd"), RED = hex("#d63a2f"), TEAL = hex("#177e74"), TEAL_D = hex("#0f5a54");
const WOOD = hex("#8a4a26"), WOOD_D = hex("#5f3018"), WOOD_L = hex("#c07a3e"), GOLD = hex("#ffc94d");

// ---- Warm kitchen backdrop: plum wall, radial lamplight, floor glow ----
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const t = y / H, glow = Math.max(0, 1 - Math.hypot(x - 512, y - 430) / 720);
  px(x, y, [46 + 58 * t + 95 * glow, 24 + 30 * t + 52 * glow, 44 + 18 * t + 18 * glow]);
}
// Wall planks + a teal noren curtain strip across the top.
for (let x = 64; x < W; x += 128) rect(x, 0, 3, 800, [0, 0, 0, 46]);
rect(0, 0, W, 118, TEAL_D);
for (let x = 0; x < W; x += 171) { rect(x, 0, 5, 118, [0, 0, 0, 70]); circle(x + 86, 58, 30, [255, 243, 221, 235]); circle(x + 86, 58, 19, TEAL); }
rect(0, 112, W, 8, GOLD);
// Hanging paper lanterns with halos.
function lantern(x: number, y: number, s: number, body: C) {
  for (let r = 120 * s; r > 40 * s; r -= 12) circle(x, y, r, [255, 190, 90, 13]);
  line(x, 118, x, y - 52 * s, 3, INK);
  ellipse(x, y, 52 * s, 60 * s, body);
  for (const f of [-0.62, -0.3, 0, 0.3, 0.62]) ring(x, y, 52 * s * Math.sqrt(1 - f * f) + 2, 60 * s, 3, [0, 0, 0, 55]);
  ellipse(x - 16 * s, y - 18 * s, 15 * s, 26 * s, [255, 255, 255, 90]);
  rect(x - 17 * s, y - 64 * s, 34 * s, 12 * s, INK); rect(x - 17 * s, y + 52 * s, 34 * s, 12 * s, INK);
  line(x, y + 64 * s, x, y + 92 * s, 3, RED); circle(x, y + 98 * s, 7 * s, GOLD);
}
lantern(128, 225, 0.92, hex("#ff9d45")); lantern(896, 225, 0.92, hex("#ff7a59")); lantern(512, 188, 0.72, hex("#ffd166"));
// Shelves with jars, stacked bowls and bottles on both sides.
function shelf(x: number, y: number) {
  rect(x, y, 196, 12, WOOD_D); rect(x, y, 196, 4, WOOD_L);
  const jarCols = ["#e8b04b", "#7fb069", "#d64550", "#4d96ff", "#f2e3c6"];
  for (let i = 0; i < 5; i++) {
    const jx = x + 14 + i * 38;
    rrect(jx, y - 44, 28, 44, 6, hex(jarCols[i])); rect(jx + 3, y - 52, 22, 10, WOOD_D);
    ellipse(jx + 9, y - 30, 5, 12, [255, 255, 255, 80]);
  }
}
shelf(28, 392); shelf(800, 392);
// Menu boards (icon + scribble lines, no text needed).
function menu(x: number, y: number) {
  rrect(x, y, 118, 150, 8, WOOD_D); rrect(x + 8, y + 8, 102, 134, 6, CREAM);
  ellipse(x + 59, y + 44, 30, 12, RED); poly([[x + 29, y + 44], [x + 89, y + 44], [x + 76, y + 66], [x + 42, y + 66]], hex("#2b5ea7"));
  for (let i = 0; i < 4; i++) { rect(x + 20, y + 82 + i * 15, 52 + (i % 2) * 18, 5, [90, 60, 50, 200]); circle(x + 96, y + 84 + i * 15, 4, GOLD); }
}
menu(36, 430); menu(870, 430);
// Hanging utensils + string of order tickets above the pass.
for (let i = 0; i < 6; i++) {
  const tx = 330 + i * 66; line(320, 140, 704, 140, 2, [255, 220, 170, 140]);
  rrect(tx, 142, 46, 58, 4, CREAM); rect(tx, 142, 46, 10, RED);
  for (let j = 0; j < 3; j++) rect(tx + 8, 162 + j * 12, 30 - j * 6, 4, [90, 60, 50, 190]);
}

// ---- Eight arms, eight jobs. Drawn first so the body overlaps the roots. ----
// Each arm: root near the body -> sweeping curve -> busy endpoint.
const arms: [number, number][][] = [
  [[372, 470], [250, 380], [190, 330], [168, 282]],   // 1 fans the steam (top-left)
  [[360, 560], [262, 512], [268, 486], [274, 450]],   // 2 lifts noodle strainer over pot
  [[368, 660], [238, 716], [172, 722], [152, 688]],   // 3 chops scallions (left board)
  [[420, 760], [340, 828], [330, 812], [338, 788]],   // 4 cradles a small bowl (front-left)
  [[604, 760], [706, 820], [756, 786], [768, 738]],   // 5 serves a big bowl (front-right)
  [[656, 660], [776, 696], [840, 682], [854, 634]],   // 6 chopsticks lift an egg (right)
  [[664, 560], [792, 516], [862, 486], [890, 440]],   // 7 pours from the kettle
  [[652, 470], [776, 380], [838, 332], [858, 284]],   // 8 grabs the next order ticket
];
for (const a of arms) bez(a, 34, 20, OCT_D);            // outline pass
for (const a of arms) bez(a, 28, 15, OCT, true);       // colour + suckers
for (const a of arms) circle(a[3][0], a[3][1], 17, OCT); // rounded tips / "hands"
// Motion swooshes around the busiest arms.
for (const [x, y, r] of [[150, 360, 62], [880, 360, 62], [128, 600, 52], [902, 596, 52]] as const)
  ring(x, y, r, r * 0.72, 5, [255, 220, 170, 70]);

// ---- The chef: big coral dome body, apron, focused face, hachimaki headband ----
ellipse(512, 560, 196, 268, OCT_D);                    // silhouette / outline
ellipse(512, 552, 186, 258, OCT);
ellipse(512, 650, 150, 170, hex("#f47c5f"));           // belly light
ellipse(428, 420, 74, 118, [255, 200, 170, 70]);       // warm rim highlight
for (const [x, y, r] of [[420, 350, 15], [468, 318, 10], [596, 342, 13], [640, 398, 9], [392, 452, 9]])
  circle(x, y, r, [199, 62, 51, 130]);                 // spots
// Apron with pocket and strap.
poly([[420, 652], [604, 652], [634, 826], [390, 826]], CREAM);
poly([[420, 652], [604, 652], [610, 688], [414, 688]], hex("#f0dfc2"));
rrect(466, 736, 92, 62, 10, hex("#f0dfc2")); ring(512, 767, 34, 22, 4, [180, 140, 100, 160]);
circle(512, 700, 17, RED); ellipse(512, 696, 12, 6, CREAM); // apron badge bowl
// Headband: white band, red disc, fluttering knot tails on the right.
poly([[338, 392], [686, 392], [676, 322], [348, 322]], CREAM);
poly([[338, 392], [686, 392], [682, 368], [342, 368]], hex("#f0dfc2"));
circle(512, 357, 27, RED); circle(503, 348, 8, [255, 255, 255, 110]);
poly([[676, 340], [756, 300], [742, 356], [682, 372]], CREAM);
poly([[682, 368], [762, 372], [724, 420], [676, 392]], hex("#f7ead2"));
circle(678, 356, 17, RED);
// Focused face: angled brows, eyes locked on the pot (down-left), effort mouth.
line(398, 452, 468, 470, 11, INK); line(626, 452, 556, 470, 11, INK);
ellipse(436, 505, 34, 40, [255, 255, 255]); ellipse(588, 505, 34, 40, [255, 255, 255]);
circle(424, 518, 17, INK); circle(576, 518, 17, INK);
circle(418, 511, 6, [255, 255, 255]); circle(570, 511, 6, [255, 255, 255]);
ellipse(380, 566, 30, 16, [255, 130, 110, 150]); ellipse(644, 566, 30, 16, [255, 130, 110, 150]);
ellipse(512, 582, 24, 18, INK); ellipse(512, 590, 15, 9, hex("#e86a7a")); // open "concentrating" mouth
// Sweat drops flying — it is a busy shift.
for (const [x, y, s] of [[322, 452, 1], [706, 440, 0.8], [356, 520, 0.7]] as const) {
  poly([[x, y - 22 * s], [x - 13 * s, y + 8 * s], [x + 13 * s, y + 8 * s]], hex("#7fd4e8"));
  circle(x, y + 8 * s, 13 * s, hex("#7fd4e8")); circle(x - 4 * s, y + 4 * s, 4 * s, [255, 255, 255, 200]);
}

// ---- Counter, pot, bowls and every prop the eight hands are working ----
function steam(x: number, y: number, s: number, a = 34) {
  // Low per-stamp alpha: overlapping stamps accumulate into a soft wisp.
  bez([[x, y], [x - 26 * s, y - 52 * s], [x + 26 * s, y - 96 * s], [x - 8 * s, y - 150 * s]], 9 * s, 4 * s, [255, 250, 240, a]);
  bez([[x + 34 * s, y + 6], [x + 58 * s, y - 40 * s], [x + 14 * s, y - 82 * s], [x + 40 * s, y - 124 * s]], 7 * s, 3.5 * s, [255, 250, 240, Math.max(12, a - 12)]);
}
function bowl(cx: number, cy: number, s: number, body: C) {
  ellipse(cx, cy + 34 * s, 62 * s, 12 * s, [0, 0, 0, 70]);              // shadow
  poly([[cx - 78 * s, cy], [cx + 78 * s, cy], [cx + 52 * s, cy + 52 * s], [cx - 52 * s, cy + 52 * s]], body);
  rect(cx - 34 * s, cy + 52 * s, 68 * s, 12 * s, body);
  ellipse(cx, cy, 78 * s, 20 * s, hex("#f6c453"));                        // broth
  ellipse(cx, cy - 2 * s, 62 * s, 14 * s, hex("#ffd97a"));                // noodles
  for (let i = -2; i <= 2; i++) ring(cx + i * 24 * s, cy - 3 * s, 13 * s, 6 * s, 4 * s, hex("#e8a93d"));
  circle(cx - 38 * s, cy - 6 * s, 13 * s, [255, 255, 255]); circle(cx - 38 * s, cy - 6 * s, 7 * s, hex("#ff9f2e")); // egg half
  circle(cx + 36 * s, cy - 7 * s, 12 * s, hex("#e88ca0")); circle(cx + 36 * s, cy - 7 * s, 6 * s, [255, 255, 255]); // narutomaki
  for (let i = 0; i < 7; i++) circle(cx - 18 * s + rnd() * 44 * s, cy - 10 * s + rnd() * 10 * s, 4 * s, hex("#58a447")); // scallion
  ring(cx, cy + 26 * s, 58 * s, 16 * s, 4 * s, [255, 255, 255, 120]);
}
// Wooden counter across the front.
rect(0, 812, W, 212, WOOD); rect(0, 796, W, 26, WOOD_L); rect(0, 796, W, 6, hex("#e0a05c"));
for (let x = 42; x < W; x += 118) { rect(x, 838, 86, 150, [0, 0, 0, 36]); rect(x, 838, 86, 5, [255, 210, 160, 60]); }
// The one big ramen pot (front-left), broth bubbling, ladle resting in it.
ellipse(258, 822, 122, 16, [0, 0, 0, 80]);
poly([[148, 700], [368, 700], [348, 818], [168, 818]], hex("#3d4a5c"));
poly([[148, 700], [368, 700], [362, 748], [154, 748]], hex("#55677d"));
ellipse(258, 700, 110, 26, hex("#2c3646")); ellipse(258, 698, 98, 21, hex("#f0a83e"));
for (let i = 0; i < 9; i++) circle(190 + rnd() * 140, 690 + rnd() * 14, 5 + rnd() * 6, [255, 220, 150, 170]);
ring(146, 742, 20, 26, 9, hex("#2c3646")); ring(370, 742, 20, 26, 9, hex("#2c3646"));
line(196, 690, 150, 606, 8, hex("#8a5a33")); ellipse(200, 694, 24, 12, hex("#c9d4e0")); // ladle
for (let i = 0; i < 5; i++) circle(196 + i * 30, 846, 9, i % 2 ? GOLD : RED);            // stove knobs / flames row
// Arm 2: strainer held high, noodle strands stretching down into the pot.
for (let i = 0; i < 7; i++) {
  const nx = 168 + i * 15;
  for (let y = 486; y < 694; y += 14) line(nx + Math.sin(y / 34 + i) * 7, y, nx + Math.sin((y + 14) / 34 + i) * 7, y + 14, 3.4, hex("#ffd97a"));
}
ellipse(212, 472, 62, 28, hex("#93a7ba")); ellipse(212, 462, 56, 23, hex("#5b6b7d"));
ellipse(212, 458, 50, 19, hex("#ffd97a"));
for (let i = -2; i <= 2; i++) ring(212 + i * 19, 456, 11, 6, 4, hex("#e8a93d"));
line(262, 458, 300, 446, 7, WOOD_D); circle(274, 450, 17, OCT); // hand grips the handle
// Arm 1: paper fan waving steam away. Arm 8: fresh order ticket.
poly([[168, 282], [86, 196], [150, 158], [226, 214]], CREAM);
for (let i = 0; i < 5; i++) line(168, 282, 100 + i * 30, 178 + Math.abs(i - 2) * 16, 3, [200, 150, 110, 160]);
circle(162, 222, 20, RED); circle(168, 282, 17, OCT);
rrect(826, 196, 66, 92, 5, CREAM); rect(826, 196, 66, 16, RED);
for (let j = 0; j < 4; j++) rect(838, 226 + j * 15, 42 - j * 7, 5, [90, 60, 50, 200]);
circle(858, 284, 17, OCT);
// Arm 3: knife mid-chop over a scallion board at the counter's left end.
rrect(22, 784, 128, 22, 8, hex("#d9a05f"));
for (let i = 0; i < 12; i++) circle(44 + rnd() * 84, 780 - rnd() * 16, 5, i % 2 ? hex("#58a447") : hex("#a8d97a"));
poly([[152, 688], [64, 762], [98, 778], [172, 712]], hex("#d7e1ec")); // blade
line(152, 688, 92, 764, 4, [255, 255, 255, 170]); circle(152, 688, 17, OCT);
// Arm 7: kettle pouring a thin stream into a cup on the side shelf.
rect(716, 622, 266, 14, WOOD_D);
rrect(750, 568, 54, 54, 8, TEAL); ellipse(777, 568, 27, 9, hex("#6b3a1f")); ring(810, 595, 15, 17, 7, TEAL);
ellipse(850, 478, 54, 46, hex("#2b5ea7")); ellipse(832, 458, 20, 14, [255, 255, 255, 90]);
poly([[806, 492], [764, 540], [792, 552], [824, 514]], hex("#2b5ea7")); // spout tipped toward the cup
ring(898, 458, 28, 34, 10, hex("#1d4376")); circle(850, 430, 11, GOLD); circle(890, 440, 17, OCT);
line(778, 548, 777, 564, 3.4, [190, 225, 255, 220]); steam(777, 556, 0.5, 30);
// Arm 6: chopsticks lowering a halved egg onto the right-hand bowl.
bowl(852, 748, 0.92, hex("#2b5ea7"));
line(846, 622, 820, 700, 6.5, hex("#4a2c14")); line(874, 634, 848, 704, 6.5, hex("#4a2c14"));
circle(833, 702, 18, [255, 255, 255]); circle(833, 702, 9, hex("#ff9f2e")); circle(854, 634, 17, OCT);
// Arms 4 + 5: bowls being cradled / served across the counter, hands at the rims.
bowl(338, 742, 0.78, TEAL); circle(338, 788, 17, OCT);
bowl(688, 736, 1.02, RED); circle(768, 738, 17, OCT);
bowl(512, 762, 0.66, hex("#7a4a9e")); // one more waiting in the middle
// Service bell + soy bottle + stacked spare bowls on the counter.
ellipse(452, 800, 30, 18, GOLD); circle(452, 778, 8, GOLD); rect(416, 812, 72, 8, WOOD_D);
rrect(596, 742, 30, 62, 8, hex("#4a2c20")); rect(604, 724, 14, 20, RED); rrect(600, 762, 22, 26, 4, CREAM);
for (let i = 0; i < 3; i++) { ellipse(958, 770 - i * 20, 42, 14, i % 2 ? TEAL : hex("#2b5ea7")); ellipse(958, 764 - i * 20, 35, 10, CREAM); }
// Steam everywhere + sparkles: busy, hot, alive.
steam(258, 676, 1.15); steam(688, 716, 0.9); steam(338, 724, 0.7); steam(512, 744, 0.6); steam(852, 728, 0.75);
for (let i = 0; i < 26; i++) {
  const x = 60 + rnd() * 904, y = 150 + rnd() * 560, s = 4 + rnd() * 7;
  poly([[x, y - s], [x + s * 0.32, y - s * 0.32], [x + s, y], [x + s * 0.32, y + s * 0.32], [x, y + s], [x - s * 0.32, y + s * 0.32], [x - s, y], [x - s * 0.32, y - s * 0.32]], [255, 214, 120, 150]);
}
// Two hungry little customers peeking over the counter (bottom corners).
function customer(x: number, fur: C, ear: "cat" | "bear") {
  if (ear === "cat") { poly([[x - 52, 946], [x - 44, 884], [x - 6, 928]], fur); poly([[x + 52, 946], [x + 44, 884], [x + 6, 928]], fur); }
  else { circle(x - 46, 922, 24, fur); circle(x + 46, 922, 24, fur); circle(x - 46, 922, 12, OCT_L); circle(x + 46, 922, 12, OCT_L); }
  circle(x, 972, 62, fur); ellipse(x, 992, 34, 24, CREAM);
  circle(x - 22, 962, 7, INK); circle(x + 22, 962, 7, INK);
  ellipse(x, 984, 8, 6, RED); ring(x, 994, 14, 9, 3.4, INK);
  ellipse(x - 40, 984, 13, 8, [255, 140, 140, 150]); ellipse(x + 40, 984, 13, 8, [255, 140, 140, 150]);
  circle(x - 58, 1010, 17, fur); circle(x + 58, 1010, 17, fur); // paws on counter edge
}
customer(112, hex("#f2a541"), "cat"); customer(912, hex("#a9744f"), "bear");
// Warm vignette to finish the lighting.
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const d = Math.hypot(x - 512, y - 500) / 760;
  if (d > 0.72) px(x, y, [24, 8, 18, Math.min(120, (d - 0.72) * 300)]);
}

// ---- PNG encoding (CRC32 + zlib deflate from node builtins) ----
const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcTable[n] = c; }
function crc32(data: Uint8Array): number {
  let c = -1;
  for (let i = 0; i < data.length; i++) c = crcTable[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length), dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}
const raw = new Uint8Array(H * (1 + W * 4));
for (let y = 0; y < H; y++) { raw[y * (1 + W * 4)] = 0; raw.set(buf.subarray(y * W * 4, (y + 1) * W * 4), y * (1 + W * 4) + 1); }
const ihdr = new Uint8Array(13), idv = new DataView(ihdr.buffer);
idv.setUint32(0, W); idv.setUint32(4, H); ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", new Uint8Array(0)),
]);
const OUT_DIR = process.env.MAKEFUN_OUTPUT_DIR || join(process.cwd(), "output");
mkdirSync(OUT_DIR, { recursive: true });
const outPath = join(OUT_DIR, "entry.png");
writeFileSync(outPath, png);
chmodSync(outPath, 0o644);
console.log(`wrote ${outPath} (${png.length} bytes, ${W}x${H})`);
