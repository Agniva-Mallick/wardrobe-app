import { describe, expect, it } from 'vitest';
import { colourHarmony, isNeutralFor, pairHarmony, type HarmonyPiece } from './colourHarmony';
import { ENGINE_CONFIG } from './config';

const C = ENGINE_CONFIG.colour;
const piece = (
  slot: HarmonyPiece['slot'],
  colour: string,
  pattern: string | null = null,
): HarmonyPiece => ({ slot, colors: [colour], pattern });

describe('colourHarmony', () => {
  it('scores all-neutral outfits well and one accent colour best', () => {
    const neutral = colourHarmony([piece('top', 'white'), piece('bottom', 'navy')]);
    expect(neutral).toMatchObject({ kind: 'neutral', score: C.allNeutral });
    const accent = colourHarmony([piece('top', 'maroon'), piece('bottom', 'white')]);
    expect(accent).toMatchObject({ kind: 'accent', score: C.oneAccent, accents: ['maroon'] });
  });

  it('treats brown as neutral only for shoes and accessories', () => {
    expect(isNeutralFor('footwear', 'brown')).toBe(true);
    expect(isNeutralFor('top', 'brown')).toBe(false);
    expect(isNeutralFor('top', 'gold')).toBe(true); // metallics go with anything
  });

  it('uses the artist colour wheel for pairs of accents', () => {
    expect(pairHarmony('pink', 'green').kind).toBe('complementary');
    expect(pairHarmony('blue', 'orange').kind).toBe('complementary');
    expect(pairHarmony('yellow', 'mustard').kind).toBe('tonal');
    expect(pairHarmony('blue', 'teal').kind).toBe('analogous');
    expect(pairHarmony('red', 'yellow').kind).toBe('triadic');
    expect(pairHarmony('pink', 'orange').kind).toBe('clash');
  });

  it('calls three accent colours busy and penalises two bold patterns', () => {
    const busy = colourHarmony([
      piece('top', 'red'),
      piece('bottom', 'green'),
      piece('layer', 'yellow'),
    ]);
    expect(busy.kind).toBe('busy');
    expect(busy.score).toBeLessThan(C.triadic);

    const plain = colourHarmony([piece('top', 'white', 'checked'), piece('bottom', 'navy')]);
    const clashing = colourHarmony([
      piece('top', 'white', 'checked'),
      piece('bottom', 'navy', 'floral'),
    ]);
    expect(clashing.boldPatterns).toBe(2);
    expect(clashing.score).toBeCloseTo(plain.score * C.twoBoldPatternsFactor);
  });

  it('counts the same accent on two pieces as tone-on-tone', () => {
    const result = colourHarmony([piece('top', 'maroon'), piece('bottom', 'maroon')]);
    expect(result).toMatchObject({ kind: 'tonal', accents: ['maroon'] });
  });
});
