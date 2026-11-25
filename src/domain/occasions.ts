/**
 * Every occasion the app knows about. IDs are stored in the database (profiles.default_occasion,
 * wear_logs.occasion, …), so never rename an id; change the label instead.
 * Engine settings per occasion (formality range, style families, templates) are added in slice 5.
 */
export const OCCASIONS = [
  { id: 'college', label: 'College', group: 'everyday' },
  { id: 'office', label: 'Office', group: 'everyday' },
  { id: 'interview', label: 'Interview', group: 'everyday' },
  { id: 'gym', label: 'Gym', group: 'everyday' },
  { id: 'travel', label: 'Travel', group: 'everyday' },
  { id: 'casual', label: 'Casual hangout', group: 'social' },
  { id: 'date', label: 'Date', group: 'social' },
  { id: 'party', label: 'Party', group: 'social' },
  { id: 'college_fest', label: 'College fest', group: 'social' },
  { id: 'family_function', label: 'Home puja / family function', group: 'family' },
  { id: 'haldi', label: 'Haldi', group: 'wedding' },
  { id: 'mehendi', label: 'Mehendi', group: 'wedding' },
  { id: 'sangeet', label: 'Sangeet', group: 'wedding' },
  { id: 'wedding_ceremony', label: 'Wedding ceremony', group: 'wedding' },
  { id: 'reception', label: 'Reception', group: 'wedding' },
  { id: 'durga_puja', label: 'Durga Puja', group: 'festival' },
  { id: 'diwali', label: 'Diwali', group: 'festival' },
  { id: 'eid', label: 'Eid', group: 'festival' },
  { id: 'holi', label: 'Holi', group: 'festival' },
  { id: 'christmas', label: 'Christmas', group: 'festival' },
  { id: 'festival_other', label: 'Other festival', group: 'festival' },
] as const;

export type Occasion = (typeof OCCASIONS)[number];
export type OccasionId = Occasion['id'];

/** What the user picks as their usual day during onboarding (Today's default occasion). */
export const DEFAULT_OCCASION_CHOICES = [
  'college',
  'office',
] as const satisfies readonly OccasionId[];

const byId = new Map<string, Occasion>(OCCASIONS.map((occasion) => [occasion.id, occasion]));

export function isOccasionId(value: string): value is OccasionId {
  return byId.has(value);
}

/** Label for an occasion id; unknown ids (e.g. removed later) fall back to the raw id. */
export function occasionLabel(id: string): string {
  return byId.get(id)?.label ?? id;
}
