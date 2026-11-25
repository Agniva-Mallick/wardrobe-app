// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Place } from '@/lib/weather/types';
import { fakeProfile } from '@/test/fakes';
import { ProfileForm } from './ProfileForm';

const kolkata: Place = {
  id: 1275004,
  name: 'Kolkata',
  region: 'West Bengal',
  country: 'India',
  countryCode: 'IN',
  lat: 22.56,
  lon: 88.36,
  label: 'Kolkata, West Bengal',
};

vi.mock('@/lib/weather/openMeteoGeocoder', () => ({
  openMeteoGeocoder: { searchPlaces: vi.fn(() => Promise.resolve([kolkata])) },
}));

function renderForm(onSubmit = vi.fn()) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <ProfileForm
        initial={fakeProfile({ display_name: null, city: null, lat: null, lon: null })}
        submitLabel="Continue"
        pending={false}
        onSubmit={onSubmit}
      />
    </QueryClientProvider>,
  );
  return onSubmit;
}

afterEach(cleanup);

describe('ProfileForm', () => {
  it('asks for a name and a city before saving', async () => {
    const user = userEvent.setup();
    const onSubmit = renderForm();

    await user.click(screen.getByRole('button', { name: 'Continue' }));

    expect(screen.getByText('Tell us what to call you.')).toBeTruthy();
    expect(screen.getByText('Pick your city so we can check the weather.')).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('saves the trimmed name, the picked city and the usual day', async () => {
    const user = userEvent.setup();
    const onSubmit = renderForm();

    await user.type(screen.getByLabelText('Your name'), '  Asha  ');
    await user.type(screen.getByLabelText('City'), 'Kolk');
    await user.click(await screen.findByRole('button', { name: 'Kolkata, West Bengal' }));
    await user.click(screen.getByLabelText('Office'));
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    expect(onSubmit).toHaveBeenCalledWith({
      display_name: 'Asha',
      city: 'Kolkata, West Bengal',
      lat: 22.56,
      lon: 88.36,
      default_occasion: 'office',
    });
  });
});
