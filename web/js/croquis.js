// Le croquis : une page web dessinée au trait, avec le numéro de chaque point
// à l'endroit où il se situe. C'est un schéma, pas une image du vrai site.
import { el, svg } from './dom.js';

const NUMBER_SIZE = 25;
const NUMBERS_PER_ROW = 3;

// Pour chaque zone : les règles concernées, l'endroit visé, et le côté où écrire les numéros.
const ZONES = [
  { name: "l'onglet", rules: ['title', 'favicon'], target: [116, 25], side: 'left' },
  { name: "la barre d'adresse", rules: ['https', 'https-redirect', 'mixed-content', 'hsts', 'nosniff', 'frame-protection'], target: [338, 52], side: 'right' },
  { name: 'les titres de la page', rules: ['h1', 'headings', 'lang'], target: [122, 92], side: 'left' },
  { name: 'la vitesse', rules: ['page-weight', 'response-time', 'compression'], target: [380, 118], side: 'right' },
  { name: 'les images', rules: ['heavy-images', 'image-alt', 'image-dimensions'], target: [122, 160], side: 'left' },
  { name: 'les liens et formulaires', rules: ['link-names', 'field-labels'], target: [332, 181], side: 'right' },
  { name: 'le téléphone', rules: ['viewport'], target: [386, 262], side: 'right' },
  { name: 'le bas de page', rules: ['legal', 'privacy', 'contact', 'trackers'], target: [122, 240], side: 'left' },
  { name: 'le résultat Google', rules: ['description', 'indexable', 'social-preview', 'sitemap'], target: [122, 318], side: 'left' },
];

export function sketch(findings) {
  const marked = ZONES
    .map((zone) => ({ ...zone, numbers: findings.filter((f) => zone.rules.includes(f.id)).map((f) => f.number) }))
    .filter((zone) => zone.numbers.length > 0);

  const description = marked.map((zone) => `${zone.name} : ${zone.numbers.join(', ')}`).join(' ; ');
  const drawing = svg('svg', {
    viewBox: '0 0 480 350', role: 'img',
    'aria-label': `Croquis d'une page web avec les numéros des points. ${description}.`,
  }, page(), googleResult(), stopwatch(), phone(), ...marked.map(callout));

  return el('figure', { class: 'croquis' },
    el('h2', {}, 'Où ça coince'),
    drawing,
    el('figcaption', { class: 'discret' }, 'Croquis de principe. Les numéros renvoient aux points détaillés plus bas.'));
}

// --- Le dessin -------------------------------------------------------------

function page() {
  return svg('g', { class: 'encre' },
    box(112, 34, 238, 224),
    path('M124 34C125 24 127 18 131 17 148 16 170 16 187 17c4 1 6 8 7 17'),
    line(136, 26, 176, 26),
    line(112, 70, 350, 69),
    box(126, 44, 210, 16),
    path('M133 52h7v5h-7zM134.5 52c0-5 4-5 4 0'),
    line(146, 52, 218, 52),
    line(126, 86, 262, 85, 'epais'),
    line(126, 99, 214, 100),
    box(126, 114, 96, 82),
    path('M127 186c14-18 25-28 34-37 12 12 22 24 32 38M178 170c8-9 13-14 18-18 9 9 17 18 25 27'),
    svg('circle', { cx: 200, cy: 131, r: 7 }),
    line(236, 118, 334, 117),
    line(236, 131, 326, 132),
    line(236, 144, 334, 143),
    line(236, 157, 296, 157),
    box(236, 171, 92, 20),
    line(258, 181, 306, 181, 'epais'),
    line(112, 222, 350, 223),
    line(126, 240, 172, 240),
    line(186, 240, 232, 241),
    line(246, 240, 284, 240));
}

function phone() {
  return svg('g', { class: 'encre' },
    svg('path', { class: 'papier', d: 'M320 206c0-5 3-7 7-7h46c5 0 7 3 7 7v92c0 5-3 7-7 7h-46c-5 0-7-3-7-7z' }),
    line(341, 207, 359, 207),
    line(330, 222, 366, 222, 'epais'),
    box(330, 231, 40, 26),
    line(330, 268, 370, 268),
    line(330, 278, 362, 278),
    svg('circle', { cx: 350, cy: 294, r: 3.5 }));
}

function googleResult() {
  return svg('g', { class: 'encre' },
    svg('text', { x: 126, y: 294, class: 'legende' }, 'Dans Google'),
    line(126, 307, 238, 306, 'epais'),
    line(126, 319, 290, 320),
    line(126, 330, 262, 330));
}

function stopwatch() {
  return svg('g', { class: 'encre' },
    svg('circle', { cx: 365, cy: 118, r: 12 }),
    path('M365 106v-6M360 100h10M365 118l4-6M374 109l3-3'));
}

// --- Les numéros et leurs flèches ------------------------------------------

function callout({ numbers, target: [x, y], side }) {
  const rows = Math.ceil(numbers.length / NUMBERS_PER_ROW);
  const top = y - (rows * NUMBER_SIZE) / 2;
  const boxes = numbers.map((number, index) => {
    const column = index % NUMBERS_PER_ROW;
    const row = Math.floor(index / NUMBERS_PER_ROW);
    const inRow = Math.min(NUMBERS_PER_ROW, numbers.length - row * NUMBERS_PER_ROW);
    const left = side === 'left' ? 84 - (inRow - column) * NUMBER_SIZE : 402 + column * NUMBER_SIZE;
    return numberBox(number, left, top + row * NUMBER_SIZE);
  });
  const arrow = side === 'left' ? arrowPath(89, y, x - 2, y, -6) : arrowPath(397, y, x + 3, y, 6);
  return svg('g', {}, svg('path', { class: 'fleche', d: arrow }), ...boxes);
}

function numberBox(number, x, y) {
  return svg('g', { class: 'croquis-numero' },
    svg('rect', { x: x + 1, y: y + 1, width: NUMBER_SIZE - 3, height: NUMBER_SIZE - 3 }),
    svg('text', { x: x + NUMBER_SIZE / 2 - 0.5, y: y + 18.5 }, number));
}

function arrowPath(x1, y1, x2, y2, head) {
  return `M${x1} ${y1 + 1}Q${(x1 + x2) / 2} ${y1 - 3} ${x2} ${y2}M${x2 + head} ${y2 - 5}L${x2} ${y2}L${x2 + head} ${y2 + 5}`;
}

// --- Traits à main levée ----------------------------------------------------

function path(d) {
  return svg('path', { d });
}

// Une ligne un peu courbe, comme tracée sans règle.
function line(x1, y1, x2, y2, className = '') {
  const bend = (x1 + y1) % 2 === 0 ? 1.2 : -1.2;
  return svg('path', { class: className, d: `M${x1} ${y1}Q${(x1 + x2) / 2} ${(y1 + y2) / 2 + bend} ${x2} ${y2}` });
}

// Un cadre dont les traits dépassent légèrement aux coins.
function box(x, y, width, height) {
  const right = x + width;
  const bottom = y + height;
  return svg('g', {},
    line(x - 2, y, right + 1, y + 1),
    svg('path', { d: `M${right} ${y - 2}Q${right + 1} ${y + height / 2} ${right - 1} ${bottom + 2}` }),
    line(right + 2, bottom, x - 1, bottom),
    svg('path', { d: `M${x} ${bottom + 1}Q${x - 1} ${y + height / 2} ${x + 1} ${y - 2}` }));
}
