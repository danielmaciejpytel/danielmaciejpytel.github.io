// Makes the 16:9 covers: subject on the left, room for the title on the right
import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';

const from = 'src/assets/projects/', to = 'src/assets/covers/';
const save = (img, name) => img.flatten({ background: '#141312' }).jpeg({ quality: 90 }).toFile(`${to}cover_${name}.jpg`);
await mkdir(to, { recursive: true });

// file, left, top, width, height, columns copied on the right, brightness
const cuts = {
  raven: ['raven_1.png', 560, 215, 1000, 563, 0, 1.45],
  erling: ['erling_creator.png', 735, 170, 545, 412, 188],
  knife_walker: ['knife_walker_street.png', 640, 432, 960, 540],
  bro_bots_hero: ['bro_bots.jpg', 0, 40, 925, 960, 150],
  moon_patrol: ['moon.png', 120, 440, 1200, 675, 0, 1.1],
  cyber_chase: ['cyber_chase.jpg', 340, 190, 1300, 731, 0, 1.5],
  cyber_chase_hero: ['cyber_chase.jpg', 330, 300, 900, 780, 0, 1.5]
};
for (const [name, [file, left, top, width, height, right = 0, brightness = 1]] of Object.entries(cuts))
  await save(sharp(from + file).extract({ left, top, width, height }).extend({ right, extendWith: 'copy' }).modulate({ brightness }), name);

// Hero slides with more ground below, so the caption does not cover the character
for (const [name, file, left, top, width, height, bottom, extendWith, brightness] of [
  ['raven_hero', 'raven_3.png', 0, 90, 770, 700, 260, 'mirror', 1.15],
  ['erling_hero', 'erling_creator.png', 600, 85, 640, 525, 160, 'copy', 1],
  ['knife_walker_hero', 'knife_walker_street.png', 560, 430, 850, 680, 320, 'copy', 1]
]) await save(sharp(from + file).extract({ left, top, width, height }).extend({ bottom, extendWith }).modulate({ brightness }), name);

// BroBots: the empty background continues to the right, over the small robots and the old title
const wall = await sharp(from + 'bro_bots.jpg').extract({ left: 860, top: 60, width: 24, height: 380 }).resize(24, 920, { fit: 'fill' }).blur(60).resize(776, 920, { fit: 'fill' }).toBuffer();
const fade = Buffer.from('<svg width="776" height="920"><defs><linearGradient id="g"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".09" stop-color="#fff"/></linearGradient><filter id="f"><feGaussianBlur stdDeviation="9"/></filter></defs><rect x="40" width="736" height="920" fill="url(#g)"/><rect x="24" y="790" width="752" height="200" fill="#fff" filter="url(#f)"/></svg>');
const patch = await sharp(wall).ensureAlpha().composite([{ input: fade, blend: 'dest-in' }]).png().toBuffer();
const robots = await sharp(from + 'bro_bots.jpg').extract({ left: 0, top: 60, width: 1636, height: 920 }).composite([{ input: patch, left: 860, top: 0 }]).png().toBuffer();
await save(sharp(robots).modulate({ brightness: 1.25 }), 'bro_bots');

// Project Two: a corner of the real board. In the game every character has the same scale and one tile is
// 373 x 217 sprite pixels, so one number (k) sizes everything here.
const W = 1280, H = 720, k = 0.98, tw = 373 * k, th = 216.6 * k, corner = [-8, 452];
const at = (col, row) => [corner[0] + tw / 2 + (col + row) * tw / 2, corner[1] + (row - col) * th / 2];
const place = async (input, left, top) => {
  const { data, info } = await sharp(input).png().toBuffer({ resolveWithObject: true });
  const x = Math.round(left), y = Math.round(top), cx = Math.max(0, -x), cy = Math.max(0, -y);
  const width = Math.min(info.width - cx, W - Math.max(0, x)), height = Math.min(info.height - cy, H - Math.max(0, y));
  return { input: await sharp(data).extract({ left: cx, top: cy, width, height }).toBuffer(), left: Math.max(0, x), top: Math.max(0, y) };
};
// The sprites are 1000 x 1000 and stand on their tile at (500, 640)
const unit = async (file, col, row) => {
  const [x, y] = at(col, row);
  return place(await sharp(`src/assets/project_two/${file}.png`).resize(Math.round(1000 * k)).toBuffer(), x - 500 * k, y - 640 * k);
};
const tile = async (file, col, row) => {
  const [x, y] = at(col, row);
  return place(await sharp(`src/assets/project_two/${file}.png`).resize(Math.round(tw), Math.round(th), { fit: 'fill' }).toBuffer(), x - tw / 2, y - th / 2);
};
const cells = Array.from({ length: 36 }, (_, i) => at(i % 6, Math.floor(i / 6)))
  .map(([x, y]) => `<path d="M${x - tw / 2} ${y}L${x} ${y - th / 2}L${x + tw / 2} ${y}L${x} ${y + th / 2}Z"/>`).join('');
const board = Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
  <rect width="${W}" height="${H}" fill="#6a6a6a"/>
  <path d="M0 0H330L250 250L0 330Z" fill="#747474"/><path d="M330 0H760L250 250Z" fill="#626262"/><path d="M0 330L250 250L330 720H0Z" fill="#5c5c5c"/>
  <g fill="#454545" transform="translate(0 34)">${cells}</g><g fill="#cfcfcf" stroke="#a3a3a3" stroke-width="3">${cells}</g>
</svg>`);
await save(sharp(board).composite([
  await tile('tile_skull', 1, 1), await tile('tile_fist', 0, 2), await tile('tile_aim', 2, 1), await tile('tile_skull', 1, 2),
  await unit('red_katana_up', 1, 0), await unit('red_commander', 0, 0), await unit('red_assassin', 0, 1)
]), 'project_two');
