// Work-order paperwork for the guest summary. Every billing line is clearly
// labelled fictional flavour text — no real charges, no real names.

export const PERFORMANCE_TITLES = Object.freeze([
  'Technician of the Quarter (Disputed)',
  'Efficiency Award, Unclaimed',
  'Most Improved Cable',
  'Paperwork Excellence, Bronze',
  'Honorable Mention, Lunchroom',
  'Reliable Van Occupant',
  'Regional Tone-Out Champion',
  'Suspiciously Calm Under Pressure'
]);

export const BILLING_LINES = Object.freeze([
  'Fictional billing: 1× aerial drop inspection — $0.00 (it was the drop)',
  'Fictional billing: 3× ladder relocation — $0.00 (no ladder used)',
  'Fictional billing: 1× squirrel negotiation — $0.00 (declined to negotiate)',
  'Fictional billing: 2× splice cabinet counselling — $0.00 (confidential)',
  'Fictional billing: 1× customer education, advanced — $0.00 (they called back)'
]);

export const PEDESTAL_LINE =
  'Work order item: "The bullet hole through the pedestal" — pre-existing, not billable, and still on every form since 1994.';

export const KEEPSAKE = Object.freeze({
  name: 'The Original',
  text: 'They don’t make them like this anymore.'
});

// The Veteran's secret victory chain, shown only for him and only after a win.
export const VETERAN_VICTORY = Object.freeze([
  'A Job Well Done',
  'Service restored. Tools accounted for. No outstanding tickets.',
  'For once, Dispatch has nothing else for you.'
]);

export function performanceTitle(record) {
  if (!record) return PERFORMANCE_TITLES[0];
  if (record.won) return PERFORMANCE_TITLES[0];
  if (record.wave >= 4) return PERFORMANCE_TITLES[3];
  return PERFORMANCE_TITLES[6];
}

export function ticketState(record) {
  if (!record) return 'Ticket closed';
  return record.won ? 'Ticket closed' : 'Ticket reopened — please hold';
}

// Two deterministic flavour lines per result so the same run reads the same.
export function billingLines(record, count = 2) {
  const start = ((record?.score || 0) + (record?.wave || 0)) % BILLING_LINES.length;
  const out = [];
  for (let i = 0; i < count; i++) out.push(BILLING_LINES[(start + i) % BILLING_LINES.length]);
  return out;
}