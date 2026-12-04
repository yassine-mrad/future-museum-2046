// Generates the museum's original illustrations (no third-party images): one cinematic cover and
// three gallery scenes per curated collection, and one scene per discovery. Each scene is a
// deterministic SVG (seeded by its id) rendered to WebP at two widths for responsive srcset.
// Run: npm run images   (outputs to public/images/, committed so builds stay offline).
import { mkdir, writeFile } from 'node:fs/promises';
import { runnerImport } from 'vite';
import sharp from 'sharp';

const { module: { DISCOVERIES } } = await runnerImport('./src/content/discoveries.ts');
const { module: { COLLECTIONS } } = await runnerImport('./src/content/collections.ts');

const OUT = 'public/images';
const PAL = {
  night: '#0b1230', vault: '#121b3f', hall: '#18234d', ivory: '#f2ebdd',
  reel: ['#e9b44c', '#f6d38a', '#a8741f'], futur: ['#6ed6e6', '#b5f1f8', '#2a8fa0'],
};

/** Subject drawn for each discovery; anything unlisted falls back to its room's first motif. */
const SUBJECT = {
  'accord-de-paris': 'globe', 'amendement-kigali': 'scales', 'cadre-kunming-montreal': 'cells', 'traite-haute-mer': 'waves',
  'ozone-retablissement': 'globe', 'recifs-imprimes': 'waves', 'geothermie-profonde': 'ripples', 'corridors-biodiversite': 'strokes',
  'pacte-vert': 'scales', 'giec-ar6': 'globe', 'fusion-ignition': 'sun',
  'vaccin-hpv': 'cells', 'cellules-ips': 'cells', 'crispr-cas9': 'helix', 'vaccins-arnm': 'helix', 'vaccin-paludisme': 'drops',
  'pont-numerique-marche': 'network', 'diagnostic-universel': 'drops', 'organes-regeneres': 'cells', 'protheses-sensibles': 'lattice',
  'vaccin-ebola': 'cells', 'casgevy': 'helix',
  'smartphone': 'frames', 'alexnet': 'lattice', 'alphago': 'lattice', 'alphafold': 'helix', 'exascale': 'lattice',
  'ia-collaborative': 'network', 'quantique-utile': 'ripples', 'robots-reparateurs': 'wheels', 'watson-jeopardy': 'signal',
  'transformer': 'network', 'chatgpt': 'signal', 'ai-act': 'scales',
  'curiosity': 'mars', 'philae': 'comet', 'ondes-gravitationnelles': 'ripples', 'trou-noir-image': 'blackhole', 'jwst': 'hexmirror',
  'dart': 'comet', 'station-lunaire': 'moon', 'premiers-pas-mars': 'mars', 'voile-laser': 'rocket', 'falcon9-atterrissage': 'rocket',
  'change-4': 'moon', 'ingenuity': 'mars',
  'm-pesa': 'signal', 'velib': 'wheels', 'khan-academy': 'frames', 'odd': 'globe', 'superilles': 'skyline', 'ecole-mondiale': 'frames',
  'villes-sans-voitures': 'skyline', 'reseaux-locaux': 'network', 'droits-autochtones': 'strokes', 'droit-eau': 'drops',
  'europeana': 'frames', 'mooc': 'signal', 'creative-commons-4': 'strokes', 'arc-palmyre': 'arch', 'notre-dame': 'arch',
  'langues-vivantes': 'signal', 'musees-partages': 'frames', 'musee-2046': 'frames', 'html5': 'lattice', 'rgpd': 'scales', 'webrtc': 'network',
};
const ROOM_MOTIFS = {
  planete: ['waves', 'globe', 'sun'], medecine: ['helix', 'cells', 'drops'], ia: ['network', 'lattice', 'signal'],
  espace: ['planet', 'moon', 'blackhole'], cites: ['skyline', 'wheels', 'network'], culture: ['frames', 'arch', 'strokes'],
};

function rng(seedText) {
  let h = 2166136261;
  for (const c of seedText) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const f = (n) => n.toFixed(1);
const between = (r, a, b) => a + r() * (b - a);

function stars(r, w, h, n, maxY) {
  let s = '';
  for (let i = 0; i < n; i++) s += `<circle cx="${f(r() * w)}" cy="${f(r() * h * maxY)}" r="${f(0.4 + r() * 1.4)}" fill="#fff" opacity="${f(0.2 + r() * 0.7)}"/>`;
  return s;
}

/** Motif library. Each returns SVG markup; `dash` marks imagined (future) subjects. */
const MOTIFS = {
  waves(r, w, h, [main, light, deep]) {
    let g = `<circle cx="${f(w * between(r, 0.25, 0.75))}" cy="${f(h * 0.5)}" r="${f(h * 0.15)}" fill="${light}" opacity="0.85" filter="url(#glow)"/>`;
    for (let i = 0; i < 8; i++) {
      const y = h * (0.56 + i * 0.06), a = h * between(r, 0.015, 0.045);
      g += `<path d="M0 ${f(y)} C ${f(w * 0.3)} ${f(y - a)}, ${f(w * 0.6)} ${f(y + a)}, ${w} ${f(y - a / 2)} L ${w} ${h} L 0 ${h} Z" fill="${i % 2 ? deep : main}" opacity="${f(0.08 + i * 0.05)}"/>`;
    }
    return g;
  },
  globe(r, w, h, [main, light], dash) {
    const cx = w * between(r, 0.35, 0.65), cy = h * 0.55, R = h * 0.32;
    let g = `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R)}" fill="url(#planet)" opacity="0.9"/>`;
    for (let i = 1; i < 6; i++) g += `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(R * i / 6)}" ry="${f(R)}" fill="none" stroke="${light}" opacity="0.35"${dash}/>`;
    for (let i = 1; i < 5; i++) { const y = cy - R + (2 * R * i) / 5, half = Math.sqrt(R * R - (y - cy) ** 2); g += `<line x1="${f(cx - half)}" y1="${f(y)}" x2="${f(cx + half)}" y2="${f(y)}" stroke="${light}" opacity="0.3"/>`; }
    g += `<path d="M${f(cx - R * 1.35)} ${f(cy)} A ${f(R * 1.35)} ${f(R * 1.35)} 0 0 1 ${f(cx + R * 1.35)} ${f(cy)}" fill="none" stroke="${main}" stroke-width="4" opacity="0.6" filter="url(#glow)"${dash}/>`;
    return g;
  },
  sun(r, w, h, [main, light]) {
    const cx = w * between(r, 0.4, 0.6), cy = h * 0.5;
    let g = `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(h * 0.14)}" fill="${light}" filter="url(#glow)"/>`;
    for (let i = 0; i < 36; i++) { const a = (i / 36) * Math.PI * 2, r1 = h * 0.2, r2 = h * between(r, 0.3, 0.48); g += `<line x1="${f(cx + Math.cos(a) * r1)}" y1="${f(cy + Math.sin(a) * r1)}" x2="${f(cx + Math.cos(a) * r2)}" y2="${f(cy + Math.sin(a) * r2)}" stroke="${main}" stroke-width="2" opacity="0.5"/>`; }
    for (let i = 0; i < 3; i++) g += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(h * (0.55 + i * 0.12))}" fill="none" stroke="${main}" opacity="0.12"/>`;
    return g;
  },
  helix(r, w, h, [main, light], dash) {
    const cx = w * between(r, 0.3, 0.7), amp = h * 0.18, turn = between(r, 0.35, 0.5);
    let a = '', b = '', g = '';
    for (let i = 0; i <= 40; i++) {
      const y = h * 0.08 + (i / 40) * h * 0.84, ph = i * turn;
      a += `${i ? 'L' : 'M'}${f(cx + Math.sin(ph) * amp)} ${f(y)}`;
      b += `${i ? 'L' : 'M'}${f(cx - Math.sin(ph) * amp)} ${f(y)}`;
      if (i % 2 === 0) g += `<line x1="${f(cx + Math.sin(ph) * amp)}" y1="${f(y)}" x2="${f(cx - Math.sin(ph) * amp)}" y2="${f(y)}" stroke="${light}" stroke-width="2" opacity="0.45"${dash}/>`;
    }
    return g + `<path d="${a}" stroke="${main}" stroke-width="5" fill="none" filter="url(#glow)"/><path d="${b}" stroke="${light}" stroke-width="5" fill="none" opacity="0.8"/>`;
  },
  cells(r, w, h, [main, light, deep], dash) {
    let g = '';
    for (let i = 0; i < 14; i++) {
      const x = r() * w, y = r() * h, R = between(r, 18, 70);
      g += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(R)}" fill="${deep}" fill-opacity="0.25" stroke="${main}" stroke-width="2" opacity="${f(between(r, 0.4, 0.9))}"${dash}/><circle cx="${f(x + R * 0.2)}" cy="${f(y - R * 0.15)}" r="${f(R * 0.3)}" fill="${light}" opacity="0.7" filter="url(#glow)"/>`;
    }
    return g;
  },
  drops(r, w, h, [main, light]) {
    let g = '';
    for (let i = 0; i < 9; i++) {
      const x = w * between(r, 0.1, 0.9), y = h * between(r, 0.2, 0.75), s = between(r, 20, 55);
      g += `<path d="M${f(x)} ${f(y - s)} C ${f(x + s * 0.8)} ${f(y)}, ${f(x + s * 0.6)} ${f(y + s)}, ${f(x)} ${f(y + s)} C ${f(x - s * 0.6)} ${f(y + s)}, ${f(x - s * 0.8)} ${f(y)}, ${f(x)} ${f(y - s)} Z" fill="${main}" opacity="${f(between(r, 0.35, 0.8))}" filter="url(#glow)"/>`;
    }
    for (let i = 0; i < 4; i++) g += `<ellipse cx="${f(w * 0.5)}" cy="${f(h * 0.88)}" rx="${f(w * (0.12 + i * 0.1))}" ry="${f(h * (0.03 + i * 0.02))}" fill="none" stroke="${light}" opacity="${f(0.5 - i * 0.1)}"/>`;
    return g;
  },
  network(r, w, h, [main, light], dash) {
    const pts = Array.from({ length: 26 }, () => [r() * w, h * 0.12 + r() * h * 0.78]);
    let g = '';
    pts.forEach(([x, y], i) => pts.slice(i + 1).forEach(([x2, y2]) => {
      if (Math.hypot(x - x2, y - y2) < w * 0.2) g += `<line x1="${f(x)}" y1="${f(y)}" x2="${f(x2)}" y2="${f(y2)}" stroke="${main}" stroke-width="1.5" opacity="0.4"${dash}/>`;
    }));
    pts.forEach(([x, y]) => (g += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(3 + r() * 6)}" fill="${light}" filter="url(#glow)"/>`));
    return g;
  },
  lattice(r, w, h, [main, light, deep], dash) {
    const cols = 9 + Math.floor(r() * 6), rows = 5 + Math.floor(r() * 3), cw = (w * 0.8) / cols, ch = (h * 0.7) / rows;
    let g = '';
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const on = r() > 0.55, x = w * 0.1 + i * cw, y = h * 0.15 + j * ch;
      g += `<rect x="${f(x + 3)}" y="${f(y + 3)}" width="${f(cw - 6)}" height="${f(ch - 6)}" rx="3" fill="${on ? main : deep}" opacity="${on ? f(between(r, 0.5, 0.95)) : '0.25'}" stroke="${light}" stroke-opacity="0.25"${dash}/>`;
    }
    return g;
  },
  signal(r, w, h, [main, light], dash) {
    const x = w * between(r, 0.3, 0.7), y = h * 0.7;
    let g = `<line x1="${f(x)}" y1="${f(y)}" x2="${f(x)}" y2="${h}" stroke="${light}" stroke-width="4"/><circle cx="${f(x)}" cy="${f(y)}" r="8" fill="${light}" filter="url(#glow)"/>`;
    for (let i = 1; i < 8; i++) g += `<path d="M${f(x - i * 45)} ${f(y - i * 10)} A ${f(i * 48)} ${f(i * 48)} 0 0 1 ${f(x + i * 45)} ${f(y - i * 10)}" fill="none" stroke="${main}" stroke-width="3" opacity="${f(0.85 - i * 0.1)}"${dash}/>`;
    return g;
  },
  planet(r, w, h, [main, light], dash) {
    const px = w * between(r, 0.55, 0.8), py = h * between(r, 0.4, 0.6), pr = h * between(r, 0.18, 0.28);
    let g = `<circle cx="${f(px)}" cy="${f(py)}" r="${f(pr)}" fill="url(#planet)"/>`;
    g += `<ellipse cx="${f(px)}" cy="${f(py)}" rx="${f(pr * 1.8)}" ry="${f(pr * 0.35)}" fill="none" stroke="${light}" stroke-width="3" opacity="0.7" transform="rotate(${f(between(r, -20, -6))} ${f(px)} ${f(py)})"${dash}/>`;
    return g + `<circle cx="${f(w * between(r, 0.12, 0.35))}" cy="${f(h * between(r, 0.2, 0.45))}" r="${f(h * 0.035)}" fill="${PAL.ivory}" opacity="0.9" filter="url(#glow)"/>`;
  },
  moon(r, w, h, [main, light]) {
    const cx = w * between(r, 0.3, 0.7), cy = h * 0.95, R = w * 0.75;
    let g = `<circle cx="${f(w * between(r, 0.2, 0.8))}" cy="${f(h * 0.25)}" r="${f(h * 0.06)}" fill="#5aa0d8" opacity="0.9" filter="url(#glow)"/>`;
    g += `<circle cx="${f(cx)}" cy="${f(cy + R * 0.6)}" r="${f(R)}" fill="#3a3f55"/>`;
    for (let i = 0; i < 12; i++) g += `<ellipse cx="${f(r() * w)}" cy="${f(h * between(r, 0.7, 0.98))}" rx="${f(between(r, 15, 60))}" ry="${f(between(r, 4, 12))}" fill="#262a3d" stroke="${light}" stroke-opacity="0.3"/>`;
    g += `<path d="M${f(w * 0.55)} ${f(h * 0.74)} l 30 -40 l 30 40 z M${f(w * 0.62)} ${f(h * 0.74)} a 28 28 0 0 1 56 0 z" fill="${main}" opacity="0.6"/>`;
    return g;
  },
  mars(r, w, h, [main, light]) {
    let g = `<circle cx="${f(w * between(r, 0.6, 0.85))}" cy="${f(h * 0.3)}" r="${f(h * 0.04)}" fill="${light}" opacity="0.8" filter="url(#glow)"/>`;
    for (let i = 0; i < 5; i++) {
      const y = h * (0.6 + i * 0.09), a = h * between(r, 0.03, 0.09);
      g += `<path d="M0 ${f(y)} Q ${f(w * between(r, 0.2, 0.8))} ${f(y - a)}, ${w} ${f(y + a / 3)} L ${w} ${h} L 0 ${h} Z" fill="${['#7a3b26', '#8f4a2c', '#a35a33', '#6b3322', '#58291b'][i]}" opacity="0.95"/>`;
    }
    return g + `<rect x="${f(w * between(r, 0.2, 0.6))}" y="${f(h * 0.62)}" width="46" height="18" rx="4" fill="${main}" opacity="0.8"/>`;
  },
  blackhole(r, w, h, [main, light]) {
    const cx = w * 0.5, cy = h * 0.5;
    let g = '';
    for (let i = 6; i > 0; i--) g += `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(h * 0.12 * i)}" ry="${f(h * 0.035 * i)}" fill="none" stroke="${i % 2 ? main : light}" stroke-width="${f(8 - i)}" opacity="${f(0.15 + (6 - i) * 0.1)}" filter="url(#glow)"/>`;
    return g + `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(h * 0.17)}" fill="none" stroke="${light}" stroke-width="10" filter="url(#glow)"/><circle cx="${f(cx)}" cy="${f(cy)}" r="${f(h * 0.15)}" fill="#02030a"/>`;
  },
  ripples(r, w, h, [main, light], dash) {
    const cx = w * between(r, 0.3, 0.7), cy = h * between(r, 0.4, 0.6);
    let g = '';
    for (let i = 1; i < 14; i++) g += `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(i * 42)}" ry="${f(i * 18)}" fill="none" stroke="${i % 3 ? main : light}" stroke-width="2" opacity="${f(Math.max(0.08, 0.8 - i * 0.055))}"${dash}/>`;
    return g + `<circle cx="${f(cx - 14)}" cy="${f(cy)}" r="6" fill="${light}" filter="url(#glow)"/><circle cx="${f(cx + 14)}" cy="${f(cy)}" r="6" fill="${light}" filter="url(#glow)"/>`;
  },
  rocket(r, w, h, [main, light], dash) {
    const x0 = w * 0.15, y0 = h * 0.95, x1 = w * between(r, 0.6, 0.85), y1 = h * 0.1;
    let g = `<path d="M${f(x0)} ${f(y0)} Q ${f(w * 0.25)} ${f(h * 0.2)}, ${f(x1)} ${f(y1)}" fill="none" stroke="${light}" stroke-width="3" opacity="0.8" filter="url(#glow)"${dash}/>`;
    g += `<path d="M${f(x0)} ${f(y0)} Q ${f(w * 0.25)} ${f(h * 0.2)}, ${f(x1)} ${f(y1)}" fill="none" stroke="${main}" stroke-width="18" opacity="0.12"/>`;
    return g + `<path d="M${f(x1)} ${f(y1 - 26)} l 12 30 l -24 0 z" fill="${PAL.ivory}"/><line x1="0" y1="${f(h * 0.96)}" x2="${w}" y2="${f(h * 0.96)}" stroke="${main}" opacity="0.4"/>`;
  },
  hexmirror(r, w, h, [main, light]) {
    const s = h * 0.07, cx = w * 0.5, cy = h * 0.5;
    const hex = (x, y) => Array.from({ length: 6 }, (_, k) => `${f(x + s * Math.cos((Math.PI / 3) * k))},${f(y + s * Math.sin((Math.PI / 3) * k))}`).join(' ');
    let g = '';
    for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) {
      if (Math.abs(q + p) > 2) continue;
      const x = cx + s * 1.55 * q, y = cy + s * 1.78 * (p + q / 2);
      g += `<polygon points="${hex(x, y)}" fill="${main}" fill-opacity="${f(between(r, 0.55, 0.95))}" stroke="${light}" stroke-width="2"/>`;
    }
    return `<g filter="url(#glow)">${g}</g>`;
  },
  comet(r, w, h, [main, light], dash) {
    const x = w * between(r, 0.55, 0.75), y = h * between(r, 0.3, 0.5);
    let g = '';
    for (let i = 0; i < 6; i++) g += `<path d="M${f(x)} ${f(y)} L ${f(x - w * between(r, 0.4, 0.6))} ${f(y + h * between(r, -0.15, 0.35))}" stroke="${i % 2 ? main : light}" stroke-width="${f(between(r, 2, 8))}" opacity="${f(between(r, 0.15, 0.5))}" stroke-linecap="round"${dash}/>`;
    return g + `<ellipse cx="${f(x)}" cy="${f(y)}" rx="34" ry="24" fill="#6b6b78" stroke="${light}" stroke-width="2" transform="rotate(${f(between(r, -30, 30))} ${f(x)} ${f(y)})" filter="url(#glow)"/>`;
  },
  skyline(r, w, h, [main, light, deep], dash) {
    let g = '', x = 0;
    while (x < w) {
      const bw = w * between(r, 0.04, 0.11), bh = h * between(r, 0.2, 0.65);
      g += `<rect x="${f(x)}" y="${f(h - bh)}" width="${f(bw - 4)}" height="${f(bh)}" fill="${PAL.hall}" stroke="${deep}" stroke-width="1"/>`;
      for (let wy = h - bh + 12; wy < h - 10; wy += 18) for (let wx = x + 6; wx < x + bw - 12; wx += 14)
        if (r() > 0.55) g += `<rect x="${f(wx)}" y="${f(wy)}" width="6" height="8" fill="${r() > 0.5 ? main : light}" opacity="${f(0.4 + r() * 0.5)}"/>`;
      x += bw;
    }
    for (let i = 0; i < 6; i++) g += `<line x1="${f(w / 2)}" y1="${f(h * 0.55)}" x2="${f((i / 5) * w)}" y2="${h}" stroke="${main}" opacity="0.25"${dash}/>`;
    return g;
  },
  wheels(r, w, h, [main, light], dash) {
    let g = `<line x1="0" y1="${f(h * 0.8)}" x2="${w}" y2="${f(h * 0.8)}" stroke="${main}" opacity="0.4"/>`;
    for (let i = 0; i < 3; i++) {
      const cx = w * (0.2 + i * 0.3) + between(r, -30, 30), cy = h * 0.62, R = h * between(r, 0.1, 0.16);
      g += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R)}" fill="none" stroke="${light}" stroke-width="5" filter="url(#glow)"${dash}/>`;
      for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; g += `<line x1="${f(cx)}" y1="${f(cy)}" x2="${f(cx + Math.cos(a) * R)}" y2="${f(cy + Math.sin(a) * R)}" stroke="${main}" opacity="0.6"/>`; }
    }
    return g;
  },
  scales(r, w, h, [main, light], dash) {
    const cx = w * 0.5, top = h * 0.2, tilt = between(r, -0.08, 0.08) * h, span = w * 0.22;
    let g = `<line x1="${f(cx)}" y1="${f(top)}" x2="${f(cx)}" y2="${f(h * 0.82)}" stroke="${light}" stroke-width="6"/><rect x="${f(cx - 70)}" y="${f(h * 0.82)}" width="140" height="12" fill="${light}"/>`;
    g += `<line x1="${f(cx - span)}" y1="${f(top + 30 - tilt)}" x2="${f(cx + span)}" y2="${f(top + 30 + tilt)}" stroke="${main}" stroke-width="6" filter="url(#glow)"/>`;
    for (const [sx, dy] of [[-1, -tilt], [1, tilt]]) g += `<line x1="${f(cx + sx * span)}" y1="${f(top + 30 + dy)}" x2="${f(cx + sx * span)}" y2="${f(top + 140 + dy)}" stroke="${light}" opacity="0.7"${dash}/><path d="M${f(cx + sx * span - 60)} ${f(top + 140 + dy)} a 60 24 0 0 0 120 0 z" fill="${main}" opacity="0.8"/>`;
    return g;
  },
  frames(r, w, h, [main, light], dash) {
    let g = `<line x1="0" y1="${f(h * 0.82)}" x2="${w}" y2="${f(h * 0.82)}" stroke="${light}" opacity="0.3"/>`;
    let x = w * 0.06;
    while (x < w * 0.9) {
      const fw = w * between(r, 0.1, 0.2), fh = h * between(r, 0.25, 0.45), y = h * 0.45 - fh / 2;
      g += `<rect x="${f(x)}" y="${f(y)}" width="${f(fw)}" height="${f(fh)}" fill="${main}" fill-opacity="${f(between(r, 0.1, 0.35))}" stroke="${light}" stroke-width="3"${dash}/>`;
      g += `<ellipse cx="${f(x + fw / 2)}" cy="${f(y - 30)}" rx="${f(fw * 0.4)}" ry="10" fill="${light}" opacity="0.25" filter="url(#glow)"/>`;
      x += fw + w * between(r, 0.03, 0.07);
    }
    return g;
  },
  arch(r, w, h, [main, light]) {
    let g = '';
    const n = 3 + Math.floor(r() * 2), aw = w / (n + 1);
    for (let i = 0; i < n; i++) {
      const x = aw * (i + 0.5) + aw * 0.25, top = h * between(r, 0.2, 0.35);
      g += `<path d="M${f(x)} ${h} L ${f(x)} ${f(top + aw / 2)} A ${f(aw / 2)} ${f(aw / 2)} 0 0 1 ${f(x + aw)} ${f(top + aw / 2)} L ${f(x + aw)} ${h}" fill="none" stroke="${i % 2 ? main : light}" stroke-width="${f(between(r, 4, 9))}" opacity="0.85" filter="url(#glow)"/>`;
    }
    return g + `<circle cx="${f(w * 0.5)}" cy="${f(h * 0.2)}" r="${f(h * 0.08)}" fill="none" stroke="${light}" stroke-width="3" opacity="0.7"/>`;
  },
  strokes(r, w, h, [main, light]) {
    let g = '';
    for (let i = 0; i < 14; i++) {
      const x = r() * w, y = r() * h;
      g += `<path d="M${f(x)} ${f(h)} Q ${f(x + (r() - 0.5) * w * 0.4)} ${f(y)}, ${f(r() * w)} ${f(r() * h * 0.3)}" stroke="${i % 3 ? main : light}" stroke-width="${f(2 + r() * 10)}" fill="none" stroke-linecap="round" opacity="${f(0.25 + r() * 0.5)}"/>`;
    }
    return g;
  },
};

function scene({ seed, motif, futur, w, h }) {
  const r = rng(seed);
  const pal = futur ? PAL.futur : PAL.reel;
  const gx = f(20 + r() * 60), gy = f(10 + r() * 30);
  const dash = futur ? ' stroke-dasharray="6 7"' : '';
  const sky = ['planet', 'moon', 'blackhole', 'comet', 'rocket', 'hexmirror', 'ripples'].includes(motif);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${PAL.night}"/><stop offset="1" stop-color="${PAL.vault}"/></linearGradient>
  <radialGradient id="light" cx="${gx}%" cy="${gy}%" r="70%"><stop offset="0" stop-color="${pal[0]}" stop-opacity="0.28"/><stop offset="1" stop-color="${pal[0]}" stop-opacity="0"/></radialGradient>
  <radialGradient id="planet" cx="35%" cy="35%" r="70%"><stop offset="0" stop-color="${pal[1]}"/><stop offset="0.6" stop-color="${pal[2]}"/><stop offset="1" stop-color="${PAL.night}"/></radialGradient>
  <radialGradient id="vignette" cx="50%" cy="50%" r="75%"><stop offset="0.6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.65"/></radialGradient>
  <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
</defs>
<rect width="${w}" height="${h}" fill="url(#sky)"/>
<rect width="${w}" height="${h}" fill="url(#light)"/>
${stars(r, w, h, sky ? 260 : 90, motif === 'skyline' || motif === 'mars' ? 0.5 : 1)}
${MOTIFS[motif](r, w, h, pal, dash)}
<rect width="${w}" height="${h}" fill="url(#vignette)"/>
</svg>`;
}

async function render(name, opts, widths) {
  const svg = Buffer.from(scene(opts));
  for (const width of widths) {
    await sharp(svg, { density: 72 }).resize(width).webp({ quality: 68, effort: 6 }).toFile(`${OUT}/${name}-${width}.webp`);
  }
}

for (const dir of ['covers', 'discoveries', 'gallery']) await mkdir(`${OUT}/${dir}`, { recursive: true });

for (const c of COLLECTIONS) {
  const motifs = ROOM_MOTIFS[c.theme];
  await render(`covers/${c.slug}`, { seed: c.id, motif: motifs[0], futur: false, w: 1600, h: 900 }, [1600, 800]);
  for (let i = 1; i <= 3; i++) await render(`gallery/${c.slug}-${i}`, { seed: `${c.id}#${i}`, motif: motifs[i % motifs.length], futur: i === 3, w: 1200, h: 800 }, [1200, 600]);
}
for (const d of DISCOVERIES) {
  const motif = SUBJECT[d.id] ?? ROOM_MOTIFS[d.room][0];
  await render(`discoveries/${d.id}`, { seed: d.id, motif, futur: d.era === 'futur', w: 1200, h: 800 }, [1200, 600]);
}
await writeFile(`${OUT}/README.md`, '# Images\n\nOriginal illustrations generated by `scripts/generate-images.mjs` for Future Museum 2046 (no third-party images). Regenerate with `npm run images`.\n');
console.log(`generated ${COLLECTIONS.length * 4 + DISCOVERIES.length} scenes`);
