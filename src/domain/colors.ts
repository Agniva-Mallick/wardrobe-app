import { deltaE2000, hexToRgb, rgbToLab, type Lab } from './colorScience';

/**
 * The named colours an item can have (stored in `items.colors`). Reference shades are typical
 * fabric colours rather than pure screen colours, because they are matched against photos.
 * `neutral` colours go with anything (outfit harmony, slice 5). Never rename an id.
 */
export const COLORS = [
  { id: 'black', label: 'Black', hex: '#1c1c1c', neutral: true },
  { id: 'white', label: 'White', hex: '#f4f4f2', neutral: true },
  { id: 'grey', label: 'Grey', hex: '#8e8e8e', neutral: true },
  { id: 'navy', label: 'Navy', hex: '#1f2a48', neutral: true },
  { id: 'denim', label: 'Denim', hex: '#4b6a8e', neutral: true },
  { id: 'beige', label: 'Beige', hex: '#d6c29e', neutral: true },
  { id: 'cream', label: 'Cream', hex: '#efe6cf', neutral: true },
  { id: 'brown', label: 'Brown', hex: '#6b4630', neutral: false },
  { id: 'blue', label: 'Blue', hex: '#2e5cb8', neutral: false },
  { id: 'sky_blue', label: 'Sky blue', hex: '#8ec3e6', neutral: false },
  { id: 'teal', label: 'Teal', hex: '#1e8282', neutral: false },
  { id: 'green', label: 'Green', hex: '#2f8a4c', neutral: false },
  { id: 'olive', label: 'Olive', hex: '#6b6a2e', neutral: false },
  { id: 'yellow', label: 'Yellow', hex: '#f0d23c', neutral: false },
  { id: 'mustard', label: 'Mustard', hex: '#cc9f2a', neutral: false },
  { id: 'orange', label: 'Orange', hex: '#e5732b', neutral: false },
  { id: 'red', label: 'Red', hex: '#c0262d', neutral: false },
  { id: 'maroon', label: 'Maroon', hex: '#6b1d2a', neutral: false },
  { id: 'pink', label: 'Pink', hex: '#e78fb3', neutral: false },
  { id: 'purple', label: 'Purple', hex: '#6b3fa0', neutral: false },
  // Zari and festive wear. Not auto-detected: in photos metallic gold reads as mustard/beige,
  // so it's offered only as a manual pick.
  { id: 'gold', label: 'Gold', hex: '#b8923a', neutral: false, manualOnly: true },
] as const;

export type ColorId = (typeof COLORS)[number]['id'];
export type ColorDef = (typeof COLORS)[number];

const byId = new Map<string, ColorDef>(COLORS.map((color) => [color.id, color]));

const detectable = COLORS.filter((color) => !('manualOnly' in color)).map((color) => ({
  id: color.id,
  lab: rgbToLab(hexToRgb(color.hex)),
}));

export const isColorId = (id: string): id is ColorId => byId.has(id);

export function getColor(id: string): ColorDef | undefined {
  return byId.get(id);
}

export function colorLabel(id: string): string {
  return byId.get(id)?.label ?? id;
}

/** The palette colour that looks closest (CIEDE2000) to a measured colour. */
export function nearestColor(lab: Lab): ColorId {
  let best = detectable[0];
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const candidate of detectable) {
    const distance = deltaE2000(lab, candidate.lab);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = candidate;
    }
  }
  if (!best) throw new Error('empty palette');
  return best.id;
}
