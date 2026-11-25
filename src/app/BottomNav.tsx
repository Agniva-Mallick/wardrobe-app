import { CalendarDays, Shirt, Sun, UserRound, type LucideIcon } from 'lucide-react';
import { NavLink } from 'react-router';

interface Tab {
  to: string;
  label: string;
  Icon: LucideIcon;
}

const TABS: readonly Tab[] = [
  { to: '/today', label: 'Today', Icon: Sun },
  { to: '/closet', label: 'Closet', Icon: Shirt },
  { to: '/plan', label: 'Plan', Icon: CalendarDays },
  { to: '/profile', label: 'Profile', Icon: UserRound },
];

export function BottomNav() {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-stone-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-4">
        {TABS.map(({ to, label, Icon }) => (
          <li key={to}>
            {/* NavLink sets aria-current="page" on the active tab for screen readers. */}
            <NavLink
              to={to}
              className={({ isActive }) =>
                `flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors ${
                  isActive ? 'text-brand-700' : 'text-stone-500 hover:text-stone-700'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon aria-hidden className="size-6" strokeWidth={isActive ? 2.25 : 1.75} />
                  {label}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
