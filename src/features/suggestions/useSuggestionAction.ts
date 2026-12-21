import { useState } from 'react';
import { useReactToSuggestion } from './api';
import { saveAction, savedActions, type SuggestionAction } from './shownLog';
import type { SuggestionScreen } from './suggestionData';

/**
 * The user's reaction to one suggestion (shown / liked / skipped / worn): kept on the card,
 * remembered for the day (a revisit shows the same state) and written to its logged row.
 */
export function useSuggestionAction(screen: SuggestionScreen, outfitKey: string) {
  const react = useReactToSuggestion();
  const [action, setAction] = useState<SuggestionAction>(
    () => savedActions(screen.shownOn, screen.signature)[outfitKey] ?? 'shown',
  );

  function choose(next: SuggestionAction) {
    setAction(next);
    saveAction(screen.shownOn, screen.signature, outfitKey, next);
    react.mutate({ screen, outfitKey, action: next });
  }

  return [action, choose] as const;
}
