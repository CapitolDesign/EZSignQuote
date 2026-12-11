export interface RGBColor {
  r: number;
  g: number;
  b: number;
}

export function isGreenScreen(r: number, g: number, b: number, a: number): boolean {
  return a < 10 || (g >= 250 && r <= 10 && b <= 10);
}

export function sanitizePixel(r: number, g: number, b: number, a: number): RGBColor | null {
  if (a < 10 || isGreenScreen(r, g, b, a)) return null;
  return { r, g, b };
}

export function rgbToHex(rgb: RGBColor): string {
  return '#' + ((1 << 24) + (rgb.r << 16) + (rgb.g << 8) + rgb.b).toString(16).slice(1).padStart(6, '0').toUpperCase();
}

export const STANDARD_ONE_WORD_COLORS = new Set<string>([
  'WHITE',
  'BLACK',
  'BLUE',
  'GREEN',
  'RED',
  'YELLOW',
  'ORANGE',
  'PURPLE',
  'BROWN',
  'GRAY',
  'GREY',
  'PINK',
  'TAN',
  'GOLD',
  'SILVER',
  'NAVY',
  'TEAL',
  'CYAN',
  'MAGENTA',
  'MAROON',
  'OLIVE',
  'BEIGE',
  'CREAM',
  'IVORY',
  'CHARCOAL',
  'BURGUNDY',
  'BRONZE',
  'COPPER',
  'VIOLET',
  'INDIGO',
  'LIME',
  'AQUA',
  'CORAL',
  'CRIMSON',
  'KHAKI',
  'LAVENDER',
  'PEACH',
  'PLUM',
  'SALMON',
  'TURQUOISE',
]);

export function isStandardOneWordColorName(name: string): boolean {
  const trimmed = (name || '').trim().toUpperCase();
  if (!trimmed || /\s/.test(trimmed)) return false;
  return STANDARD_ONE_WORD_COLORS.has(trimmed);
}

export const STANDARD_SIGN_COLORS: Record<string, string> = {
  'ROYAL BLUE': '#002060',
  'DEEP BLUE': '#001155',
  'NAVY BLUE': '#001a4d',
  'NAVY': '#001a4d',
  'CYAN / SKY BLUE': '#00aaff',
  'SKY BLUE': '#00aaff',
  'CYAN': '#00aaff',
  'BLUE': '#002060',
  'METALLIC GOLD': '#d4af37',
  'GOLD': '#d4af37',
  'SILVER': '#c0c0c0',
  'BRIGHT YELLOW': '#ffee00',
  'YELLOW': '#ffee00',
  'BRONZE / TAN': '#8c6239',
  'TAN': '#d2b48c',
  'BROWN': '#6b4226',
  'SAFETY ORANGE': '#ff6600',
  'ORANGE': '#ff6600',
  'CRIMSON RED': '#cc0000',
  'SAFETY RED': '#d32f2f',
  'RED': '#cc0000',
  'BURGUNDY': '#800020',
  'MAROON': '#800000',
  'PINK': '#ff69b4',
  'VIBRANT GREEN': '#00aa33',
  'FOREST GREEN': '#005522',
  'LIME GREEN': '#32cd32',
  'EMERALD GREEN': '#008844',
  'GREEN': '#00aa33',
  'TEAL': '#008080',
  'REGAL PURPLE': '#660099',
  'PURPLE': '#660099',
  'PURE WHITE': '#ffffff',
  'WHITE': '#ffffff',
  'OFF-WHITE': '#f5f5f0',
  'CREAM': '#fffdd0',
  'BEIGE': '#f5f5dc',
  'IVORY': '#fffff0',
  'CHARCOAL': '#333333',
  'DEEP BLACK': '#111111',
  'BLACK': '#111111',
  'LIGHT GRAY': '#cccccc',
  'MEDIUM GRAY': '#888888',
  'GRAY': '#888888',
  'GREY': '#888888',
};

export function getGeneralColorName(c: RGBColor): string {
  const { r, g, b } = c;
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const chroma = maxC - minC;

  if (minC > 195 && chroma < 30) return 'WHITE';
  if (maxC < 52 && chroma < 24) return 'BLACK';
  if (chroma < 22) return 'GRAY';
  if (r > 200 && g > 180 && b < 70) return 'YELLOW';
  if (r > 200 && g >= 80 && g <= 165 && b < 50) return 'ORANGE';
  if (r > 150 && g < 55 && b < 55) return 'RED';
  if (b > r + 15 && b > g + 15 && b >= 60) return 'BLUE';
  if (g > r + 15 && g > b + 15 && g >= 60) return 'GREEN';
  if (r > 110 && b > 110 && g < 80) return 'PURPLE';
  if (r > 100 && r < 180 && g > 45 && g < 115 && b < 55 && r > g + 20) return 'BROWN';

  return rgbToHex(c);
}

interface LabColor {
  l: number;
  a: number;
  b: number;
}

function rgbToLab(c: RGBColor): LabColor {
  const toLinear = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const r = toLinear(c.r);
  const g = toLinear(c.g);
  const b = toLinear(c.b);

  const x = (r * 0.4124564 + g * 0.3575761 + b * 0.1804375) / 0.95047;
  const y = (r * 0.2126729 + g * 0.7151522 + b * 0.072175) / 1.0;
  const z = (r * 0.0193339 + g * 0.119192 + b * 0.9503041) / 1.08883;

  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);

  return {
    l: 116 * fy - 16,
    a: 500 * (fx - fy),
    b: 200 * (fy - fz),
  };
}

function labDistance(c1: LabColor, c2: LabColor): number {
  const dl = c1.l - c2.l;
  const da = c1.a - c2.a;
  const db = c1.b - c2.b;
  return Math.sqrt(dl * dl + da * da + db * db);
}

function isNearGrayscale(lab: LabColor): boolean {
  return Math.hypot(lab.a, lab.b) < 12;
}

export function generatePrintedDecPatternDataUrl(): string {
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const colors = [
    '#e11e0f', '#0f87c3', '#8ac43f', '#8ac43f',
    '#f9ba15', '#0f87c3', '#f9ba15', '#e11e0f',
    '#e11e0f', '#0f87c3', '#0f87c3', '#e11e0f',
  ];
  ctx.beginPath();
  ctx.moveTo(16, 2);
  ctx.lineTo(30, 16);
  ctx.lineTo(16, 30);
  ctx.lineTo(2, 16);
  ctx.closePath();
  ctx.clip();
  const sliceHeight = 32 / colors.length;
  colors.forEach((c, idx) => {
    ctx.fillStyle = c;
    ctx.fillRect(0, idx * sliceHeight, 32, sliceHeight + 0.5);
  });
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(16, 2);
  ctx.lineTo(30, 16);
  ctx.lineTo(16, 30);
  ctx.lineTo(2, 16);
  ctx.closePath();
  ctx.stroke();
  return canvas.toDataURL();
}

const CSS_NAMED_COLORS: Record<string, RGBColor> = {
  black: { r: 0, g: 0, b: 0 },
  white: { r: 255, g: 255, b: 255 },
  gray: { r: 128, g: 128, b: 128 },
  grey: { r: 128, g: 128, b: 128 },
  silver: { r: 192, g: 192, b: 192 },
  red: { r: 255, g: 0, b: 0 },
  green: { r: 0, g: 128, b: 0 },
  blue: { r: 0, g: 0, b: 255 },
  yellow: { r: 255, g: 255, b: 0 },
  cyan: { r: 0, g: 255, b: 255 },
  magenta: { r: 255, g: 0, b: 255 },
  chartreuse: { r: 127, g: 255, b: 0 },
  gold: { r: 255, g: 215, b: 0 },
  orange: { r: 255, g: 165, b: 0 },
  purple: { r: 128, g: 0, b: 128 },
  navy: { r: 0, g: 0, b: 128 },
  maroon: { r: 128, g: 0, b: 0 },
  olive: { r: 128, g: 128, b: 0 },
  teal: { r: 0, g: 128, b: 128 },
};

export function extractSvgColors(svgText: string): RGBColor[] {
  const colorSet = new Set<string>();
  let helperCanvas: HTMLCanvasElement | null = null;
  let helperCtx: CanvasRenderingContext2D | null = null;
  if (typeof document !== 'undefined') {
    helperCanvas = document.createElement('canvas');
    helperCanvas.width = 1;
    helperCanvas.height = 1;
    helperCtx = helperCanvas.getContext('2d', { willReadFrequently: true });
  }

  const parseColor = (raw: string): RGBColor | null => {
    if (!raw || raw === 'none' || raw === 'transparent' || raw === 'currentColor' || raw === 'inherit') {
      return null;
    }
    const val = raw.trim().toLowerCase();
    if (val.startsWith('url(') || val === 'lime' || val === '#00ff00') return null;

    if (CSS_NAMED_COLORS[val]) {
      const match = CSS_NAMED_COLORS[val];
      return isGreenScreen(match.r, match.g, match.b, 255) ? null : match;
    }

    let hex = val;
    if (/^#([0-9a-f]{3})$/i.test(hex)) {
      hex = `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`;
    }
    if (/^#[0-9a-f]{6}$/i.test(hex)) {
      const r = parseInt(hex.substring(1, 3), 16);
      const g = parseInt(hex.substring(3, 5), 16);
      const b = parseInt(hex.substring(5, 7), 16);
      return isGreenScreen(r, g, b, 255) ? null : { r, g, b };
    }

    const rgbMatch = val.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
    if (rgbMatch) {
      const r = parseInt(rgbMatch[1], 10);
      const g = parseInt(rgbMatch[2], 10);
      const b = parseInt(rgbMatch[3], 10);
      return isGreenScreen(r, g, b, 255) ? null : { r, g, b };
    }

    try {
      if (helperCtx) {
        helperCtx.clearRect(0, 0, 1, 1);
        helperCtx.fillStyle = '#123456';
        helperCtx.fillStyle = val;
        if (helperCtx.fillStyle !== '#123456' || val === '#123456') {
          helperCtx.fillRect(0, 0, 1, 1);
          const data = helperCtx.getImageData(0, 0, 1, 1).data;
          if (data[3] > 10 && !isGreenScreen(data[0], data[1], data[2], data[3])) {
            return { r: data[0], g: data[1], b: data[2] };
          }
        }
      }
    } catch {
      // ignore
    }
    return null;
  };

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgText, 'image/svg+xml');
    doc.querySelectorAll('style').forEach(styleTag => {
      const cssText = styleTag.textContent || '';
      const fillMatches = cssText.matchAll(/fill\s*:\s*([^;}\s]+)/gi);
      for (const m of fillMatches) {
        const parsed = parseColor(m[1]);
        if (parsed) colorSet.add(`${parsed.r},${parsed.g},${parsed.b}`);
      }
      const strokeMatches = cssText.matchAll(/stroke\s*:\s*([^;}\s]+)/gi);
      for (const m of strokeMatches) {
        const parsed = parseColor(m[1]);
        if (parsed) colorSet.add(`${parsed.r},${parsed.g},${parsed.b}`);
      }
    });
    doc.querySelectorAll('*').forEach(el => {
      const fill = el.getAttribute('fill');
      const stroke = el.getAttribute('stroke');
      const stopColor = el.getAttribute('stop-color');
      const color = el.getAttribute('color');
      [fill, stroke, stopColor, color].forEach(attr => {
        if (attr) {
          const parsed = parseColor(attr);
          if (parsed) colorSet.add(`${parsed.r},${parsed.g},${parsed.b}`);
        }
      });
      const style = el.getAttribute('style');
      if (style) {
        const fMatch = style.match(/(?:^|;)\s*fill\s*:\s*([^;]+)/i);
        const sMatch = style.match(/(?:^|;)\s*stroke\s*:\s*([^;]+)/i);
        const scMatch = style.match(/(?:^|;)\s*stop-color\s*:\s*([^;]+)/i);
        [fMatch, sMatch, scMatch].forEach(m => {
          if (m && m[1]) {
            const parsed = parseColor(m[1]);
            if (parsed) colorSet.add(`${parsed.r},${parsed.g},${parsed.b}`);
          }
        });
      }
    });
  } catch (err) {
    console.warn('DOMParser SVG warning:', err);
  }

  const hexMatches = svgText.match(/#[0-9a-fA-F]{3,8}\b/g);
  if (hexMatches) {
    hexMatches.forEach(h => {
      const parsed = parseColor(h);
      if (parsed) colorSet.add(`${parsed.r},${parsed.g},${parsed.b}`);
    });
  }

  const rgbMatches = svgText.match(/rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+/gi);
  if (rgbMatches) {
    rgbMatches.forEach(rgb => {
      const parsed = parseColor(rgb);
      if (parsed) colorSet.add(`${parsed.r},${parsed.g},${parsed.b}`);
    });
  }

  const uniqueColors: RGBColor[] = [];
  const uniqueLabs: LabColor[] = [];
  Array.from(colorSet).forEach(item => {
    const [r, g, b] = item.split(',').map(Number);
    const rgb = { r, g, b };
    const lab = rgbToLab(rgb);
    const exists = uniqueLabs.some(ex => {
      const thresh = isNearGrayscale(lab) && isNearGrayscale(ex) ? 24 : 18;
      return labDistance(ex, lab) < thresh;
    });
    if (!exists) {
      uniqueColors.push(rgb);
      uniqueLabs.push(lab);
    }
  });

  return uniqueColors;
}

export function matchHexFromColorName(name: string): string | null {
  if (!name) return null;
  const clean = name.trim().toUpperCase();
  if (STANDARD_SIGN_COLORS[clean]) return STANDARD_SIGN_COLORS[clean];
  for (const [k, v] of Object.entries(STANDARD_SIGN_COLORS)) {
    if (clean.includes(k) || k.includes(clean)) return v;
  }
  return null;
}

export function extractPlanesFromSvg(svgText: string): { name: string; hex: string; originalHex: string; depth: number; render: boolean; keyVisible: boolean; outerPerim: boolean; profile: 'flat' }[] {
  const colors = extractSvgColors(svgText);
  if (colors.length === 0) return [];

  return colors.map((c) => {
    const rawHex = rgbToHex(c);
    const colorTitle = getGeneralColorName(c);

    return {
      name: colorTitle,
      hex: rawHex,
      originalHex: rawHex,
      depth: 0.0,
      render: true,
      keyVisible: true,
      outerPerim: false,
      profile: 'flat' as const,
    };
  });
}

export function extractPaletteFromImage(image: HTMLImageElement): { name: string; hex: string; originalHex: string; depth: number; render: boolean; keyVisible: boolean; outerPerim: boolean; profile: 'flat' }[] {
  if (typeof document === 'undefined') return [];
  const canvas = document.createElement('canvas');
  const targetW = 400;
  const w = targetW;
  const h = Math.max(1, Math.floor(targetW * (image.height / Math.max(1, image.width))));
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];

  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;

  const pixelCount = w * h;
  const pixels: (RGBColor | null)[] = new Array(pixelCount);
  let validPixelCount = 0;

  for (let i = 0; i < pixelCount; i++) {
    const idx = i * 4;
    const sanitized = sanitizePixel(data[idx], data[idx + 1], data[idx + 2], data[idx + 3]);
    pixels[i] = sanitized;
    if (sanitized) validPixelCount++;
  }

  interface ColorBin {
    sumR: number;
    sumG: number;
    sumB: number;
    count: number;
    interiorCount: number;
  }

  const QUANT_STEP = 8;
  const bins = new Map<string, ColorBin>();
  let totalInteriorPixels = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const c = pixels[idx];
      if (!c) continue;

      let isInterior = false;
      if (x >= 2 && x < w - 2 && y >= 2 && y < h - 2) {
        const neighbors = [
          pixels[idx - w],
          pixels[idx + w],
          pixels[idx - 1],
          pixels[idx + 1],
          pixels[idx - w * 2],
          pixels[idx + w * 2],
          pixels[idx - 2],
          pixels[idx + 2],
        ];
        let allClose = true;
        for (let k = 0; k < neighbors.length; k++) {
          const nb = neighbors[k];
          if (!nb) {
            allClose = false;
            break;
          }
          const d = Math.max(Math.abs(c.r - nb.r), Math.abs(c.g - nb.g), Math.abs(c.b - nb.b));
          if (d > 24) {
            allClose = false;
            break;
          }
        }
        if (allClose) {
          isInterior = true;
          totalInteriorPixels++;
        }
      }

      const qr = Math.round(c.r / QUANT_STEP) * QUANT_STEP;
      const qg = Math.round(c.g / QUANT_STEP) * QUANT_STEP;
      const qb = Math.round(c.b / QUANT_STEP) * QUANT_STEP;
      const key = `${qr},${qg},${qb}`;
      const existing = bins.get(key);
      if (existing) {
        existing.sumR += c.r;
        existing.sumG += c.g;
        existing.sumB += c.b;
        existing.count += 1;
        if (isInterior) existing.interiorCount += 1;
      } else {
        bins.set(key, {
          sumR: c.r,
          sumG: c.g,
          sumB: c.b,
          count: 1,
          interiorCount: isInterior ? 1 : 0,
        });
      }
    }
  }

  const hasReliableInteriors = validPixelCount > 0 && totalInteriorPixels >= validPixelCount * 0.15;

  interface CandidateBin {
    rgb: RGBColor;
    lab: LabColor;
    count: number;
    interiorCount: number;
    score: number;
  }

  const sortedBins: CandidateBin[] = Array.from(bins.values())
    .map(b => {
      const rgb: RGBColor = {
        r: Math.round(b.sumR / b.count),
        g: Math.round(b.sumG / b.count),
        b: Math.round(b.sumB / b.count),
      };
      return {
        rgb,
        lab: rgbToLab(rgb),
        count: b.count,
        interiorCount: b.interiorCount,
        score: hasReliableInteriors ? b.interiorCount * 4 + b.count : b.count,
      };
    })
    .sort((a, b) => b.score - a.score);

  const selected: CandidateBin[] = [];
  const minCount = Math.max(8, Math.floor(validPixelCount * 0.003));
  const minInteriorForSecondary = Math.max(4, Math.floor(totalInteriorPixels * 0.008));

  const isBlendBetweenSelected = (c: RGBColor): boolean => {
    for (let i = 0; i < selected.length; i++) {
      for (let j = i + 1; j < selected.length; j++) {
        const a = selected[i].rgb;
        const b = selected[j].rgb;
        const abx = b.r - a.r;
        const aby = b.g - a.g;
        const abz = b.b - a.b;
        const abLenSq = abx * abx + aby * aby + abz * abz;
        if (abLenSq < 1) continue;
        const t = ((c.r - a.r) * abx + (c.g - a.g) * aby + (c.b - a.b) * abz) / abLenSq;
        if (t <= 0.04 || t >= 0.96) continue;
        const px = a.r + t * abx - c.r;
        const py = a.g + t * aby - c.g;
        const pz = a.b + t * abz - c.b;
        const distToSegment = Math.sqrt(px * px + py * py + pz * pz);
        if (distToSegment < 26) return true;
      }
    }
    return false;
  };

  for (const item of sortedBins) {
    if (selected.length >= 16) break;
    if (item.count < minCount && selected.length >= 2) continue;

    // Human-eyesight perceptual color merge in CIELAB space
    const isTooSimilar = selected.some(ex => {
      const bothGray = isNearGrayscale(item.lab) && isNearGrayscale(ex.lab);
      const labThresh = bothGray ? 30 : 24;
      return labDistance(item.lab, ex.lab) < labThresh;
    });
    if (isTooSimilar) continue;

    // Suppress edge-only anti-aliased transition shades lying between two dominant colors
    if (selected.length >= 2 && hasReliableInteriors) {
      const interiorRatio = item.interiorCount / Math.max(1, item.count);
      const isEdgeHalo = item.interiorCount < minInteriorForSecondary || interiorRatio < 0.25;
      if (isEdgeHalo && isBlendBetweenSelected(item.rgb)) {
        continue;
      }
    }

    selected.push(item);
  }

  const distinctColors = selected.map(s => s.rgb);

  if (distinctColors.length === 0) {
    return [
      { name: 'WHITE', hex: '#FFFFFF', originalHex: '#FFFFFF', depth: 0.0, render: true, keyVisible: true, outerPerim: false, profile: 'flat' },
      { name: 'BLUE', hex: '#002060', originalHex: '#002060', depth: 0.0, render: true, keyVisible: true, outerPerim: false, profile: 'flat' },
    ];
  }

  return distinctColors.map((c) => {
    const rawHex = rgbToHex(c);
    const colorTitle = getGeneralColorName(c);

    return {
      name: colorTitle,
      hex: rawHex,
      originalHex: rawHex,
      depth: 0.0,
      render: true,
      keyVisible: true,
      outerPerim: false,
      profile: 'flat' as const,
    };
  });
}

export function upscaleAndAutoCropImage(
  sourceImg: HTMLImageElement,
  isSVG: boolean
): Promise<HTMLImageElement> {
  return new Promise((resolve) => {
    const MAX_DIM = 4000;
    const natW = sourceImg.naturalWidth || sourceImg.width || 1000;
    const natH = sourceImg.naturalHeight || sourceImg.height || 1000;
    const currentMax = Math.max(natW, natH) || 1000;

    let targetW = natW;
    let targetH = natH;
    if (isSVG || currentMax < MAX_DIM) {
      const scale = MAX_DIM / currentMax;
      targetW = Math.max(1, Math.round(natW * scale));
      targetH = Math.max(1, Math.round(natH * scale));
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      resolve(sourceImg);
      return;
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sourceImg, 0, 0, targetW, targetH);

    // Auto-crop empty transparent / chroma-green padding from oversized artboards
    let finalCanvas = canvas;
    const imgData = ctx.getImageData(0, 0, targetW, targetH).data;
    let minX = targetW;
    let minY = targetH;
    let maxX = 0;
    let maxY = 0;
    let hasContent = false;

    for (let y = 0; y < targetH; y += 4) {
      for (let x = 0; x < targetW; x += 4) {
        const idx = (y * targetW + x) * 4;
        if (imgData[idx + 3] > 10 && !isGreenScreen(imgData[idx], imgData[idx + 1], imgData[idx + 2], imgData[idx + 3])) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          hasContent = true;
        }
      }
    }

    if (hasContent && (minX > targetW * 0.03 || minY > targetH * 0.03 || maxX < targetW * 0.97 || maxY < targetH * 0.97)) {
      minX = Math.max(0, minX - 4);
      minY = Math.max(0, minY - 4);
      maxX = Math.min(targetW - 1, maxX + 4);
      maxY = Math.min(targetH - 1, maxY + 4);
      const cropW = maxX - minX + 1;
      const cropH = maxY - minY + 1;
      const cCanvas = document.createElement('canvas');
      cCanvas.width = cropW;
      cCanvas.height = cropH;
      const cCtx = cCanvas.getContext('2d');
      if (cCtx) {
        cCtx.drawImage(canvas, minX, minY, cropW, cropH, 0, 0, cropW, cropH);
        finalCanvas = cCanvas;
      }
    }

    const outImg = new Image();
    outImg.onload = () => resolve(outImg);
    outImg.onerror = () => resolve(sourceImg);
    outImg.src = finalCanvas.toDataURL('image/png');
  });
}

