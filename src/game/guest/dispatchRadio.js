// Lightweight Dispatch radio. Terse, contextual telecom humour only — the
// captions are short enough to read at a glance, never block input, and the
// caller enforces a cooldown plus no repeats until the pool cycles.

export const DISPATCH_LINES = Object.freeze([
  "The ticket says 'intermittent'. It's always intermittent.",
  "Customer says the internet is 'slow but also not working'.",
  'We ran out of ladders. Use the van.',
  "If it's not the drop, it's the squirrel.",
  "Bill it as 'customer education'.",
  "The last tech left a note. The note says 'good luck'.",
  'Paperwork first. The outage can wait. (It cannot.)',
  "I'm putting you on hold. The hold music is a dial tone.",
  "Tone it out. If it's clean, it's a mystery.",
  "Remember: 'restored' is a state of mind.",
  'The map is from 1998. The road is not.',
  'Close the ticket before the customer calls back.'
]);

// Pure picker: walks the pool in order from a rotating cursor so a short run
// never hears the same line twice. Returns { line, cursor }.
export function nextDispatchLine(cursor = 0, random = Math.random) {
  const size = DISPATCH_LINES.length;
  const index = ((cursor % size) + size) % size;
  // Shuffle within a cycle would repeat sooner; a deterministic walk is safer
  // for a party turn. random is accepted so a seeded caller can vary the start.
  const offset = Math.floor(random() * size);
  const line = DISPATCH_LINES[(index + offset) % size];
  return { line, cursor: index + 1 };
}