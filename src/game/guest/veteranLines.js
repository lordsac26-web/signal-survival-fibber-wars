// The 30 Year Veteran's actual lines, used verbatim as context-triggered
// captions. Nothing here is invented dialogue — these three are the only lines
// the Veteran speaks, each on its own trigger.
export const VETERAN_ID = 'veteran';

export const VETERAN_LINES = Object.freeze({
  select: "I'm on it",
  dispatch: 'did you even check the drop?',
  swap: "we'll give'r the ole switcharoo"
});

// Wave the fallback line fires on when no swap/reroll happened yet.
export const VETERAN_FALLBACK_WAVE = 4;

export function veteranLineFor(trigger) {
  return VETERAN_LINES[trigger] || '';
}

// Trigger bookkeeping: one fallback per run, and the switcharoo line is shared
// between the swap trigger and the wave-4 fallback.
export function veteranFallbackDue({ characterId, wave, said }) {
  if (characterId !== VETERAN_ID) return false;
  if (said?.swap) return false;
  return wave >= VETERAN_FALLBACK_WAVE;
}