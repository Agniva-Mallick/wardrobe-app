/**
 * `npm run engine:demo`: prints suggestions for a few occasions and weathers against both demo
 * closets, so the engine can be judged by eye. Fixed date and seeds, so the output only changes
 * when the engine or its config does.
 */
import { occasionLabel, type OccasionId } from '@/domain/occasions';
import { suggestOutfits } from '../suggest';
import type { SuggestResult, Weather } from '../types';
import { outfitCountsWith, wholeCloset } from '../unlocks';
import { DEMO_CLOSET_IDS, DEMO_CLOSETS, demoEngineItems } from './closets';

const TODAY = '2026-12-15';

interface Scenario {
  occasion: OccasionId;
  where: string;
  weather: Weather | null;
}

const SCENARIOS: Scenario[] = [
  {
    occasion: 'college',
    where: 'Kolkata, humid April',
    weather: { maxC: 34, minC: 29, humidity: 78, rainChance: 20 },
  },
  {
    occasion: 'interview',
    where: 'Bengaluru',
    weather: { maxC: 27, minC: 21, humidity: 55, rainChance: 10 },
  },
  {
    occasion: 'haldi',
    where: 'hot morning',
    weather: { maxC: 33, minC: 28, humidity: 70, rainChance: 10 },
  },
  {
    occasion: 'durga_puja',
    where: 'October evening, showers',
    weather: { maxC: 30, minC: 27, humidity: 85, rainChance: 65 },
  },
  {
    occasion: 'wedding_ceremony',
    where: 'Delhi, January evening',
    weather: { maxC: 16, minC: 10, humidity: 60, rainChance: 0 },
  },
  {
    occasion: 'gym',
    where: 'morning',
    weather: { maxC: 28, minC: 26, humidity: 80, rainChance: 0 },
  },
  { occasion: 'party', where: 'no forecast', weather: null },
];

const describeWeather = (w: Weather | null) =>
  w
    ? `${String(w.minC)}–${String(w.maxC)}°C, ${String(w.humidity)}% humidity, ${String(w.rainChance)}% rain`
    : 'no forecast';

function print(result: SuggestResult, ms: number) {
  if (result.note) console.log(`  Note: ${result.note}`);
  if (result.missing) console.log(`  ${result.missing}`);
  result.suggestions.forEach((suggestion, index) => {
    const names = suggestion.pieces.map((piece) => piece.item.name).join(' + ');
    console.log(`  ${String(index + 1)}. ${names}  (${suggestion.score.toFixed(2)})`);
    for (const reason of suggestion.reasons) console.log(`       · ${reason}`);
  });
  console.log(`  [${ms.toFixed(1)} ms]`);
}

for (const closet of DEMO_CLOSET_IDS) {
  const items = demoEngineItems(closet, TODAY);
  console.log(
    `\n=== ${DEMO_CLOSETS[closet].label} demo closet (${String(items.length)} items) ===`,
  );
  for (const scenario of SCENARIOS) {
    console.log(
      `\n${occasionLabel(scenario.occasion)} · ${scenario.where} · ${describeWeather(scenario.weather)}`,
    );
    const start = performance.now();
    const result = suggestOutfits({
      occasion: scenario.occasion,
      date: TODAY,
      weather: scenario.weather,
      items,
      seed: 7,
    });
    print(result, performance.now() - start);
  }

  // Shuffle: a new seed, never the outfits already shown.
  const first = suggestOutfits({ occasion: 'college', date: TODAY, weather: null, items, seed: 7 });
  const start = performance.now();
  const shuffled = suggestOutfits({
    occasion: 'college',
    date: TODAY,
    weather: null,
    items,
    seed: 8,
    excludeKeys: first.suggestions.map((s) => s.key),
  });
  console.log('\nCollege · Shuffle (new seed, first 3 excluded)');
  print(shuffled, performance.now() - start);

  // "Wear it with" (item page): the first kurta, counted and dressed from the whole closet.
  const closetNow = wholeCloset(items);
  const kurta = closetNow.find(
    (item) => item.subcategory === 'kurta' || item.subcategory === 'kurti',
  );
  if (kurta) {
    const countStart = performance.now();
    const counts = outfitCountsWith(kurta.id, closetNow, TODAY);
    const countMs = performance.now() - countStart;
    const chips = counts.byOccasion
      .map((entry) => `${occasionLabel(entry.occasion)} ${String(entry.count)}`)
      .join(', ');
    console.log(
      `\nWear it with · ${kurta.name}: goes into ${String(counts.total)} outfits [${countMs.toFixed(1)} ms]\n  ${chips}`,
    );
    const anchorStart = performance.now();
    const anchored = suggestOutfits({
      occasion: 'college',
      date: TODAY,
      weather: null,
      items: closetNow,
      seed: 7,
      anchorItemId: kurta.id,
    });
    print(anchored, performance.now() - anchorStart);
  }
}
