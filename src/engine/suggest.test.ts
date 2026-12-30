import { describe, expect, it } from 'vitest';
import { addDays } from './dates';
import { suggestOutfits } from './suggest';
import { COLD, HOT_HUMID, MILD, makeItem } from './testing';
import type { EngineItem, SuggestInput } from './types';

const DATE = '2026-12-15';
const YESTERDAY = addDays(DATE, -1);

function run(items: EngineItem[], overrides: Partial<SuggestInput> = {}) {
  return suggestOutfits({
    occasion: 'college',
    date: DATE,
    weather: MILD,
    items,
    seed: 1,
    ...overrides,
  });
}

const ids = (result: ReturnType<typeof run>) =>
  result.suggestions.map((s) => s.pieces.map((p) => p.item.id));

function basicCloset() {
  return [
    makeItem('t_shirt', ['white'], { id: 'tee-white', fabric: 'cotton' }),
    makeItem('t_shirt', ['black'], { id: 'tee-black', fabric: 'cotton' }),
    makeItem('kurta', ['maroon'], { id: 'kurta-maroon', fabric: 'cotton' }),
    makeItem('jeans', ['denim'], { id: 'jeans', fabric: 'denim' }),
    makeItem('chinos', ['beige'], { id: 'chinos', fabric: 'cotton' }),
    makeItem('sneakers', ['white'], { id: 'sneakers' }),
    makeItem('kolhapuri', ['brown'], { id: 'kolhapuri' }),
  ];
}

describe('suggestOutfits', () => {
  it('returns 3 complete outfits that share at most one piece', () => {
    const result = run(basicCloset());
    expect(result.suggestions).toHaveLength(3);
    expect(result.relaxed).toEqual([]);
    expect(result.note).toBeNull();
    for (const suggestion of result.suggestions) {
      const slots = suggestion.pieces.map((p) => p.slot);
      expect(slots).toEqual(expect.arrayContaining(['top', 'bottom', 'footwear']));
      expect(suggestion.reasons.length).toBeGreaterThanOrEqual(1);
      expect(suggestion.reasons.length).toBeLessThanOrEqual(3);
      expect(suggestion.score).toBeGreaterThan(0);
      expect(suggestion.score).toBeLessThanOrEqual(1);
    }
    const [a, b, c] = ids(result);
    const shared = (x: string[] = [], y: string[] = []) => x.filter((id) => y.includes(id)).length;
    expect(shared(a, b)).toBeLessThanOrEqual(1);
    expect(shared(a, c)).toBeLessThanOrEqual(1);
    expect(shared(b, c)).toBeLessThanOrEqual(1);
  });

  it('is deterministic for a seed', () => {
    const closet = basicCloset();
    expect(ids(run(closet, { seed: 42 }))).toEqual(ids(run(closet, { seed: 42 })));
  });

  it('logs features for every suggestion', () => {
    const [first] = run(basicCloset()).suggestions;
    expect(first?.features).toMatchObject({
      pieces: expect.any(Number) as number,
      c_colour: expect.any(Number) as number,
      relax_repeat: 0,
      max_c: MILD.maxC,
    });
  });

  it('relaxes the repeat rule first, with a note, when the only clean top was worn yesterday', () => {
    const closet = [
      makeItem('shirt', ['white'], { id: 'shirt', lastWornOn: YESTERDAY }),
      makeItem('t_shirt', ['black'], { id: 'tee-in-wash', status: 'in_laundry' }),
      makeItem('jeans', ['denim'], { id: 'jeans' }),
      makeItem('sneakers', ['white'], { id: 'sneakers' }),
    ];
    const result = run(closet);
    expect(result.relaxed).toEqual(['repeat']);
    expect(ids(result)).toEqual([['shirt', 'jeans', 'sneakers']]);
    expect(result.note).toBe(
      "Not enough fresh tops for college, so here's one you wore yesterday.",
    );
  });

  it('never relaxes status: laundry, ironing, lent and stored items are never suggested', () => {
    const closet = [
      makeItem('t_shirt', ['black'], { status: 'in_laundry' }),
      makeItem('shirt', ['white'], { status: 'at_ironing' }),
      makeItem('polo', ['navy'], { status: 'lent' }),
      makeItem('top', ['red'], { status: 'stored' }),
      makeItem('t_shirt', ['grey'], { archived: true }),
      makeItem('jeans', ['denim']),
      makeItem('sneakers', ['white']),
    ];
    const result = run(closet);
    expect(result.suggestions).toEqual([]);
    expect(result.missing).toBe('No clean tops or sets for college.');
  });

  it('re-tightens an earlier rule that turned out not to be needed', () => {
    // Interview: the t-shirts are too casual. Relaxing "repeat" alone doesn't help; relaxing
    // formality does, and then the repeat rule is restored, so the worn t-shirt stays out.
    const closet = [
      makeItem('t_shirt', ['white'], { id: 'tee-fresh' }),
      makeItem('t_shirt', ['grey'], { id: 'tee-worn', lastWornOn: YESTERDAY }),
      makeItem('trousers', ['grey'], { id: 'trousers' }),
      makeItem('formal_shoes', ['black'], { id: 'shoes' }),
    ];
    const result = run(closet, { occasion: 'interview' });
    expect(result.relaxed).toEqual(['formality']);
    expect(ids(result).flat()).not.toContain('tee-worn');
    expect(result.note).toBe(
      'Nothing in your closet is quite dressy enough for an interview, so this is a little more casual than usual.',
    );
  });

  it('widens style families for haldi when only western clothes are clean', () => {
    const closet = [
      makeItem('t_shirt', ['yellow']),
      makeItem('jeans', ['denim']),
      makeItem('sneakers', ['white']),
    ];
    const result = run(closet, { occasion: 'haldi' });
    expect(result.relaxed).toEqual(['style']);
    expect(result.note).toBe(
      'No complete ethnic or fusion outfit for haldi, so this includes western pieces.',
    );
  });

  it('relaxes weather last: cold and no warm layer still gives an outfit, with a note', () => {
    const closet = [
      makeItem('t_shirt', ['white']),
      makeItem('jeans', ['denim']),
      makeItem('sneakers', ['white']),
    ];
    const result = run(closet, { weather: COLD });
    expect(result.relaxed).toEqual(['weather']);
    expect(result.note).toBe(
      "It'll be 11°C and there's no clean warm layer that fits, so take one along if you can.",
    );
  });

  it('picks trousers over shorts when it is cold, and explains when only shorts are clean', () => {
    const base = [
      makeItem('t_shirt', ['white']),
      makeItem('sneakers', ['white']),
      makeItem('sweater', ['grey'], { fabric: 'wool' }),
    ];
    const shorts = makeItem('shorts', ['navy'], { id: 'shorts' });
    const jeans = makeItem('jeans', ['denim'], { id: 'jeans' });

    const both = run([...base, shorts, jeans], { weather: COLD });
    expect(both.relaxed).toEqual([]);
    expect(both.suggestions.flatMap((s) => s.pieces.map((p) => p.item.id))).not.toContain('shorts');

    const onlyShorts = run([...base, shorts], { weather: COLD });
    expect(onlyShorts.relaxed).toEqual(['weather']);
    expect(onlyShorts.note).toBe("It'll be 11°C, but nothing longer than shorts is clean.");
  });

  it('adds a warm layer when it is cold', () => {
    const closet = [
      makeItem('t_shirt', ['white']),
      makeItem('jeans', ['denim']),
      makeItem('sneakers', ['white']),
      makeItem('sweater', ['grey'], { id: 'sweater', fabric: 'wool' }),
      makeItem('stole', ['pink'], { id: 'stole' }),
    ];
    const result = run(closet, { weather: COLD });
    expect(result.relaxed).toEqual([]);
    const [first] = result.suggestions;
    expect(first?.pieces.map((p) => p.item.id)).toContain('sweater');
    expect(first?.reasons).toContain('Grey wool sweater keeps you warm at 11°C');
  });

  it('prefers cotton over polyester in humid heat and says why', () => {
    const closet = [
      makeItem('t_shirt', ['white'], { id: 'cotton', fabric: 'cotton' }),
      makeItem('t_shirt', ['white'], { id: 'poly', fabric: 'polyester' }),
      makeItem('chinos', ['beige'], { fabric: 'cotton' }),
      makeItem('sneakers', ['white']),
      makeItem('sweater', ['grey'], { id: 'sweater', fabric: 'wool' }),
    ];
    const result = run(closet, { weather: HOT_HUMID });
    const [first] = result.suggestions;
    expect(first?.pieces.map((p) => p.item.id)).toContain('cotton');
    expect(first?.reasons).toContain('Cotton breathes in humid 35°C');
    expect(ids(result).flat()).not.toContain('sweater');
  });

  it("follows the occasion's colour customs (yellow for haldi, no black)", () => {
    const outfitWith = (colour: string) =>
      run(
        [
          makeItem('kurta', [colour], { fabric: 'cotton' }),
          makeItem('pyjama', ['white'], { fabric: 'cotton' }),
          makeItem('kolhapuri', ['brown']),
        ],
        { occasion: 'haldi' },
      ).suggestions[0];
    const yellow = outfitWith('yellow');
    const white = outfitWith('white');
    const black = outfitWith('black');
    expect(yellow?.reasons).toContain('Yellow for haldi');
    expect(yellow?.score).toBeGreaterThan(white?.score ?? 1);
    expect(white?.score).toBeGreaterThan(black?.score ?? 1);
  });

  it('never suggests jeans for the gym', () => {
    const closet = [
      makeItem('t_shirt', ['black']),
      makeItem('jeans', ['denim'], { id: 'jeans' }),
      makeItem('track_pants', ['black'], { id: 'track' }),
      makeItem('sports_shoes', ['grey']),
    ];
    const result = run(closet, { occasion: 'gym' });
    expect(result.suggestions).toHaveLength(1);
    expect(ids(result).flat()).toContain('track');
    expect(ids(result).flat()).not.toContain('jeans');
  });

  it('says what is missing when nothing works even after relaxing', () => {
    const noShoes = [makeItem('t_shirt', ['white']), makeItem('jeans', ['denim'])];
    expect(run(noShoes).missing).toBe('No clean footwear for college.');
    expect(run([]).missing).toBe('Add some clothes to your closet to get suggestions.');
  });

  it('Shuffle never repeats a shown outfit and says when there are no more', () => {
    const closet = basicCloset();
    const seen = new Set<string>();
    let result = run(closet);
    for (let round = 0; round < 20 && result.suggestions.length > 0; round += 1) {
      for (const suggestion of result.suggestions) {
        expect(seen.has(suggestion.key)).toBe(false);
        seen.add(suggestion.key);
      }
      result = run(closet, { seed: round + 2, excludeKeys: [...seen] });
    }
    expect(seen.size).toBe(12); // 3 tops × 2 bottoms × 2 shoes
    expect(result.missing).toBe("You've seen every outfit for college your clean clothes allow.");
  });

  it('Shuffle prefers a top that was not just shown', () => {
    const closet = basicCloset();
    const topOf = (r: ReturnType<typeof run>) =>
      r.suggestions[0]?.pieces.find((p) => p.slot === 'top')?.item.id;
    const first = run(closet, { count: 1 });
    const shuffled = run(closet, {
      count: 1,
      seed: 2,
      excludeKeys: first.suggestions.map((s) => s.key),
    });
    expect(topOf(shuffled)).toBeDefined();
    expect(topOf(shuffled)).not.toBe(topOf(first));
  });

  it('gives items saved for an upcoming event a lower rank', () => {
    const closet = basicCloset();
    const firstTop = (r: ReturnType<typeof run>) =>
      r.suggestions[0]?.pieces.find((p) => p.slot === 'top')?.item.id;
    const before = firstTop(run(closet));
    expect(before).toBeDefined();
    const after = firstTop(run(closet, { reservedItemIds: [before ?? ''] }));
    expect(after).not.toBe(before);
  });

  it('prefers a piece not worn recently, and one not worn to the same occasion lately', () => {
    const closet = [
      makeItem('kurta', ['white'], {
        id: 'worn-to-puja',
        fabric: 'cotton',
        lastWornOn: addDays(DATE, -20),
      }),
      makeItem('kurta', ['white'], { id: 'fresh', fabric: 'cotton' }),
      makeItem('pyjama', ['white']),
      makeItem('kolhapuri', ['brown']),
    ];
    const result = run(closet, {
      occasion: 'durga_puja',
      history: [{ itemId: 'worn-to-puja', wornOn: addDays(DATE, -20), occasion: 'durga_puja' }],
    });
    expect(result.suggestions[0]?.pieces.map((p) => p.item.id)).toContain('fresh');
  });

  it('uses one-piece outfits (saree + footwear) for occasions that allow them', () => {
    const closet = [
      makeItem('saree', ['green'], { id: 'saree', fabric: 'silk' }),
      makeItem('juttis', ['gold'], { id: 'juttis' }),
    ];
    const result = run(closet, { occasion: 'mehendi' });
    expect(ids(result)).toEqual([['saree', 'juttis']]);
    expect(result.suggestions[0]?.reasons).toContain('Green for mehendi');
  });

  it('never pairs pieces that clash (kurta + shorts, saree + sports shoes)', () => {
    const closet = [
      makeItem('kurta', ['white'], { id: 'kurta' }),
      makeItem('shorts', ['navy'], { id: 'shorts' }),
      makeItem('sports_shoes', ['grey']),
    ];
    const result = run(closet, { occasion: 'casual' });
    expect(result.suggestions).toEqual([]);
    expect(result.missing).toBe(
      "Your clean clothes don't make a complete outfit for a casual hangout.",
    );

    const saree = [makeItem('saree', ['blue']), makeItem('sports_shoes', ['grey'])];
    expect(run(saree).suggestions).toEqual([]);
  });

  it('puts a layer only over what it suits (no blazer over a saree)', () => {
    const closet = [
      makeItem('saree', ['blue'], { id: 'saree' }),
      makeItem('shirt', ['white'], { id: 'shirt' }),
      makeItem('trousers', ['grey']),
      makeItem('heels', ['black']),
      makeItem('blazer', ['navy'], { id: 'blazer' }),
    ];
    const result = run(closet, { occasion: 'office', weather: COLD });
    const withSaree = result.suggestions.find((s) => s.pieces.some((p) => p.item.id === 'saree'));
    const withShirt = result.suggestions.find((s) => s.pieces.some((p) => p.item.id === 'shirt'));
    expect(withShirt?.pieces.map((p) => p.item.id)).toContain('blazer');
    // Too cold for a saree without a layer, and a blazer doesn't go over one.
    expect(withSaree).toBeUndefined();
  });

  it('never adds a belt where there is nothing to put it on (sherwani, saree, kurta)', () => {
    const closet = [
      makeItem('sherwani', ['maroon'], { id: 'sherwani' }),
      makeItem('juttis', ['gold']),
      makeItem('belt', ['brown'], { id: 'belt' }),
    ];
    const sangeet = run(closet, { occasion: 'sangeet', weather: null });
    expect(sangeet.suggestions).toHaveLength(1);
    expect(ids(sangeet).flat()).not.toContain('belt');
    const withBelt = run(closet, { occasion: 'sangeet', weather: null, anchorItemId: 'belt' });
    expect(withBelt.suggestions).toEqual([]);
  });

  it('gives each suggestion its own top or one-piece', () => {
    const closet = [
      makeItem('dress', ['red'], { id: 'dress' }),
      makeItem('sneakers', ['white']),
      makeItem('flats', ['beige']),
      makeItem('sandals', ['brown']),
    ];
    expect(run(closet).suggestions).toHaveLength(1);
  });

  it('adds no optional warm layer when there is no forecast', () => {
    const closet = [
      makeItem('t_shirt', ['white']),
      makeItem('jeans', ['denim']),
      makeItem('sneakers', ['white']),
      makeItem('sweater', ['maroon'], { id: 'sweater' }),
    ];
    expect(ids(run(closet, { weather: null })).flat()).not.toContain('sweater');
  });
});

describe('suggestOutfits with an anchor item ("Wear it with")', () => {
  const allContain = (result: ReturnType<typeof run>, id: string) =>
    result.suggestions.every((s) => s.pieces.some((p) => p.item.id === id));

  it('builds every outfit around a top, each with a different bottom', () => {
    const result = run(basicCloset(), { anchorItemId: 'kurta-maroon' });
    expect(result.suggestions.length).toBeGreaterThanOrEqual(2);
    expect(allContain(result, 'kurta-maroon')).toBe(true);
    const bottoms = result.suggestions.map(
      (s) => s.pieces.find((p) => p.slot === 'bottom')?.item.id,
    );
    expect(new Set(bottoms).size).toBe(bottoms.length);
  });

  it('pairs jeans with a different top each time', () => {
    const result = run(basicCloset(), { anchorItemId: 'jeans' });
    expect(result.suggestions).toHaveLength(3);
    expect(allContain(result, 'jeans')).toBe(true);
    const tops = result.suggestions.map((s) => s.pieces.find((p) => p.slot === 'top')?.item.id);
    expect(new Set(tops).size).toBe(3);
  });

  it('builds around shoes, a saree (one-piece outfits only) and a layer', () => {
    expect(allContain(run(basicCloset(), { anchorItemId: 'sneakers' }), 'sneakers')).toBe(true);

    const festive = [
      makeItem('saree', ['red'], { id: 'saree' }),
      makeItem('kurta', ['maroon'], { id: 'kurta' }),
      makeItem('churidar', ['cream']),
      makeItem('juttis', ['gold'], { id: 'juttis' }),
      makeItem('heels', ['black'], { id: 'heels' }),
    ];
    const saree = run(festive, { occasion: 'sangeet', anchorItemId: 'saree' });
    expect(saree.suggestions.length).toBe(2);
    for (const s of saree.suggestions) {
      expect(s.pieces.map((p) => p.slot)).not.toContain('top');
    }

    const office = [
      makeItem('saree', ['blue'], { id: 'saree' }),
      makeItem('shirt', ['white'], { id: 'shirt' }),
      makeItem('trousers', ['grey']),
      makeItem('formal_shoes', ['black']),
      makeItem('blazer', ['navy'], { id: 'blazer' }),
    ];
    const blazer = run(office, { occasion: 'office', weather: null, anchorItemId: 'blazer' });
    expect(blazer.suggestions).toHaveLength(1);
    expect(allContain(blazer, 'blazer')).toBe(true);
    expect(allContain(blazer, 'shirt')).toBe(true); // never over the saree
  });

  it('adds no optional layer around an anchor, but still a needed warm one', () => {
    const closet = [
      makeItem('shirt', ['white'], { id: 'shirt' }),
      makeItem('trousers', ['grey']),
      makeItem('sneakers', ['white']),
      makeItem('hoodie', ['grey'], { id: 'hoodie' }),
    ];
    const mild = run(closet, { weather: null, anchorItemId: 'shirt' });
    expect(ids(mild).flat()).not.toContain('hoodie');
    const cold = run(closet, { weather: COLD, anchorItemId: 'shirt' });
    expect(ids(cold).flat()).toContain('hoodie');
  });

  it('says when the piece is not for this occasion', () => {
    const result = run(basicCloset(), { occasion: 'gym', anchorItemId: 'jeans' });
    expect(result.suggestions).toEqual([]);
    expect(result.missing).toBe("This piece isn't usually worn to the gym.");
  });

  it('says what else is missing, and when Shuffle has shown every outfit with it', () => {
    const noShoes = basicCloset().filter((item) => item.slot !== 'footwear');
    expect(run(noShoes, { anchorItemId: 'jeans' }).missing).toBe('No clean footwear for college.');

    const small = [
      makeItem('t_shirt', ['white'], { id: 'tee' }),
      makeItem('jeans', ['denim'], { id: 'jeans' }),
      makeItem('sneakers', ['white']),
    ];
    const first = run(small, { anchorItemId: 'jeans' });
    expect(first.suggestions).toHaveLength(1);
    const again = run(small, {
      anchorItemId: 'jeans',
      excludeKeys: first.suggestions.map((s) => s.key),
    });
    expect(again.suggestions).toEqual([]);
    expect(again.missing).toBe("That's every outfit with this piece for college.");
  });
});
