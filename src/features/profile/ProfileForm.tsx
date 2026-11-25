import { Briefcase, GraduationCap, type LucideIcon } from 'lucide-react';
import { useId, useState, type SubmitEvent } from 'react';
import { Button } from '@/components/ui/Button';
import {
  DEFAULT_OCCASION_CHOICES,
  isOccasionId,
  occasionLabel,
  type OccasionId,
} from '@/domain/occasions';
import type { Profile } from '@/lib/supabase/types';
import type { EditableProfile } from './api';
import { CitySearch, type SelectedPlace } from './CitySearch';

const NAME_MAX = 60;

const occasionIcons: Partial<Record<OccasionId, LucideIcon>> = {
  college: GraduationCap,
  office: Briefcase,
};

interface ProfileFormProps {
  initial: Profile;
  submitLabel: string;
  pending: boolean;
  /** Server error from the last save, if any. */
  error?: string | null;
  onSubmit: (patch: EditableProfile) => void;
  onCancel?: () => void;
}

function initialPlace(profile: Profile): SelectedPlace | null {
  if (profile.city === null || profile.lat === null || profile.lon === null) return null;
  return { label: profile.city, lat: profile.lat, lon: profile.lon };
}

export function ProfileForm({
  initial,
  submitLabel,
  pending,
  error,
  onSubmit,
  onCancel,
}: ProfileFormProps) {
  const ids = useId();
  const [name, setName] = useState(initial.display_name ?? '');
  const [place, setPlace] = useState<SelectedPlace | null>(() => initialPlace(initial));
  const [occasion, setOccasion] = useState<OccasionId>(
    isOccasionId(initial.default_occasion) ? initial.default_occasion : 'college',
  );
  const [showErrors, setShowErrors] = useState(false);

  const trimmedName = name.trim();
  const nameError = trimmedName.length === 0 ? 'Tell us what to call you.' : null;
  const placeError = place === null ? 'Pick your city so we can check the weather.' : null;

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (nameError || placeError || place === null) {
      setShowErrors(true);
      return;
    }
    onSubmit({
      display_name: trimmedName,
      city: place.label,
      lat: place.lat,
      lon: place.lon,
      default_occasion: occasion,
    });
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-6">
      <div>
        <label htmlFor={`${ids}-name`} className="mb-1.5 block font-medium">
          Your name
        </label>
        <input
          id={`${ids}-name`}
          type="text"
          autoComplete="given-name"
          maxLength={NAME_MAX}
          value={name}
          aria-invalid={(showErrors && nameError !== null) || undefined}
          aria-describedby={showErrors && nameError ? `${ids}-name-error` : undefined}
          onChange={(event) => {
            setName(event.target.value);
          }}
          className="min-h-12 w-full rounded-xl border border-stone-300 bg-white px-4 text-base outline-none focus:border-brand-700 focus:ring-2 focus:ring-brand-100 aria-invalid:border-red-600"
        />
        {showErrors && nameError ? (
          <p id={`${ids}-name-error`} className="mt-1.5 text-sm text-red-700">
            {nameError}
          </p>
        ) : null}
      </div>

      <div>
        <label htmlFor={`${ids}-city`} className="mb-1.5 block font-medium">
          City
        </label>
        <CitySearch
          inputId={`${ids}-city`}
          value={place}
          onChange={setPlace}
          invalid={showErrors && placeError !== null}
        />
        {showErrors && placeError ? (
          <p className="mt-1.5 text-sm text-red-700">{placeError}</p>
        ) : null}
      </div>

      <fieldset>
        <legend className="mb-1.5 font-medium">Your usual day</legend>
        <div className="grid grid-cols-2 gap-3">
          {DEFAULT_OCCASION_CHOICES.map((id) => {
            const Icon = occasionIcons[id] ?? GraduationCap;
            return (
              <label
                key={id}
                className="flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border border-stone-300 bg-white px-4 has-checked:border-brand-700 has-checked:bg-brand-50 has-checked:text-brand-800 has-focus-visible:ring-2 has-focus-visible:ring-brand-700"
              >
                <input
                  type="radio"
                  name={`${ids}-occasion`}
                  value={id}
                  checked={occasion === id}
                  onChange={() => {
                    setOccasion(id);
                  }}
                  className="sr-only"
                />
                <Icon aria-hidden className="size-5" />
                <span className="font-medium">{occasionLabel(id)}</span>
              </label>
            );
          })}
        </div>
        <p className="mt-1.5 text-sm text-stone-500">Today&apos;s suggestions start from this.</p>
      </fieldset>

      {error ? (
        <p role="alert" className="text-sm text-red-700">
          Couldn&apos;t save: {error}
        </p>
      ) : null}

      <div className="flex flex-col gap-3">
        <Button type="submit" fullWidth loading={pending}>
          {submitLabel}
        </Button>
        {onCancel ? (
          <Button variant="ghost" fullWidth onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}
