import type { ReactNode } from 'react';
import { brand } from '@/app/brand';
import { BackButton } from '@/components/ui/BackButton';

/** Bump when the text below changes. */
const UPDATED = '31 December 2026';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="mt-2 space-y-2 text-stone-700">{children}</div>
    </section>
  );
}

/**
 * The privacy page, public (readable before signing in; the Play Store listing will link here
 * too). Plain language, and only what the app really does: check it whenever a feature
 * starts sending or storing something new.
 */
export function PrivacyPage() {
  return (
    <main className="mx-auto max-w-lg px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
      <BackButton fallback="/" label="Back" />
      <h1 className="text-2xl font-bold tracking-tight">Privacy</h1>
      <p className="mt-1 text-sm text-stone-500">Last updated {UPDATED}</p>

      <p className="mt-4 text-stone-700">
        {brand.name} keeps your closet so it can suggest outfits. Here is everything it stores, who
        can see it and what leaves your phone.
      </p>

      <Section title="What we store">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            From Google sign-in: your name, email address and profile picture link. We never see
            your Google password.
          </li>
          <li>
            Your profile: the name you choose, your city and its map position, your usual day.
          </li>
          <li>
            Your clothes: photos, type, colours, notes, whether they are in the wash, at the
            istriwala or lent (and to whom).
          </li>
          <li>What you wore and when, and the outfits you plan.</li>
          <li>
            Which suggested outfits you were shown and what you did with them (liked, skipped, wore,
            saved). This is how suggestions get better over time.
          </li>
        </ul>
        <p>
          It is stored with Supabase (a database and private photo storage) in Mumbai, India. The
          app itself is served by Cloudflare Pages.
        </p>
      </Section>

      <Section title="Who can see it">
        <p>
          Only you. The database refuses to show anyone else your rows, and photos sit in private
          storage that is opened only through short-lived links made for your account. We don&apos;t
          sell or share your data, and there are no ads, analytics or trackers in the app.
        </p>
      </Section>

      <Section title="Your photos">
        <p>
          Before a photo is uploaded, your phone redraws it at a smaller size. That removes the
          hidden details cameras add, including the location where it was taken. Colours are
          detected on your phone. Photos are never sent to AI services.
        </p>
      </Section>

      <Section title="What leaves your phone">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Weather: your city&apos;s position, rounded to about 1 km, goes to Open-Meteo to get the
            forecast or the usual weather for a date.
          </li>
          <li>City search: the text you type while picking your city goes to Open-Meteo.</li>
          <li>
            Share: the outfit picture is made on your phone and goes only to the app you pick
            (WhatsApp, for example). We don&apos;t upload it anywhere.
          </li>
          <li>Everything else goes only to your own account on Supabase.</li>
        </ul>
      </Section>

      <Section title="On this phone">
        <p>
          The app keeps you signed in and keeps copies of your photos so it opens quickly, even
          offline. Signing out removes them from this phone.
        </p>
      </Section>

      <Section title="Getting a copy">
        <p>
          Open <strong>Profile → Download my data</strong> for one file (JSON) with everything
          stored about you: your profile, closet, wear history, plans and the suggestions you were
          shown. It is made on your phone and goes only to your downloads. Photos aren&apos;t in it;
          they stay viewable in the app.
        </p>
      </Section>

      <Section title="Deleting your data">
        <p>Delete any item from your closet at any time; its photo is deleted straight away.</p>
        <p>
          To delete everything, open <strong>Profile → Delete account</strong>. Your photos, closet,
          wear history, plans, suggestions and profile are deleted from our servers at once; nothing
          is kept. Your Google account isn&apos;t affected.
        </p>
        {brand.contactEmail ? (
          <p>
            If you can&apos;t sign in any more, email{' '}
            <a
              href={`mailto:${brand.contactEmail}`}
              className="font-medium text-brand-700 underline underline-offset-2"
            >
              {brand.contactEmail}
            </a>{' '}
            from the address you signed in with, and we will delete everything within 7 days.
          </p>
        ) : null}
      </Section>
    </main>
  );
}
