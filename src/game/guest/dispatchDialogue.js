// ETT-1223 party preview — approved Dispatch copy, verbatim (Field Kit 0030).
// Source: dispatch-copy-sheet.txt (26 ordered beats). Copy only: this module
// adds no mechanics, no balance and no spawns, and the guest layer is the only
// caller. Do not edit the strings; they are the QA oracle for the story check.

export const CUES = Object.freeze({
  'OPEN-1': { speaker: 'dispatch', text: 'Emergency Trouble Ticket ETT-1223. Five waves. Emergency classification: routine.' },
  'OPEN-2': { speaker: 'dispatch', text: 'Temporary Contractor, your badge is pending. Your character is not.' },
  'OPEN-3': { speaker: 'dispatch', text: 'Personnel note: 30 Year Veteran, thirty (30) years on this ticket. No corrections.' },

  'W1-VET': { speaker: 'veteran', text: "I'm on it." },
  'W1-DISP': { speaker: 'dispatch', text: 'Acknowledged. Dispatch will now do nothing.' },
  'W1-CLEAR': { speaker: 'dispatch', text: 'Wave one closed. Cause: squirrel. Cause code: squirrel.' },

  'W2-DISP-1': { speaker: 'dispatch', text: 'Wave two. Pedestal four. Intake notes one (1) bullet hole through the pedestal.' },
  'W2-DISP-2': { speaker: 'dispatch', text: 'The hole is pre-existing. The hole is not in scope.' },
  'W2-DISP-3': { speaker: 'dispatch', text: 'Do not fix the hole. Do not file the hole twice. Once is plenty.' },
  'W2-CLEAR': { speaker: 'dispatch', text: 'Pedestal four inspected. One (1) bullet hole through the pedestal, unchanged. Moving on.' },

  'W3-DISP-1': { speaker: 'dispatch', text: 'Wave three. Dispatch has reviewed the route and assigned cause: the drop.' },
  'W3-VET': { speaker: 'veteran', text: 'Did you even check the drop?' },
  'W3-DISP-2': { speaker: 'dispatch', text: 'We checked the drop. We are checking the drop. We will continue to check the drop.' },
  'W3-CLEAR': { speaker: 'dispatch', text: 'Cause reclassified. Cause: squirrel. The drop has been advised.' },

  'W4-DISP-1': { speaker: 'dispatch', text: 'Wave four. Your escalation has been escalated. You are the escalation.' },
  'W4-DISP-2': { speaker: 'dispatch', text: 'Please attach a photo of the fault. The fault has declined to be photographed.' },
  'W4-DISP-3': { speaker: 'dispatch', text: 'Overtime is pre-approved for the duration of the emergency. The emergency is now four waves long.' },
  'W4-CLEAR': { speaker: 'dispatch', text: 'Wave four closed. Paperwork: current. Technician: upright.' },

  'W5-DISP-1': { speaker: 'dispatch', text: 'Wave five. The squirrel has retained counsel. Proceed anyway.' },
  'W5-DISP-2': { speaker: 'dispatch', text: 'Final wave. All prior causes have been consolidated into one cause: squirrel.' },
  'W5-VET': { speaker: 'veteran', text: "We'll give'r the ole switcharoo." },
  // "Service restored" belongs to the close-out only: the wave-five start must
  // never claim a restoration the technician has not finished yet.
  'W5-DISP-3': { speaker: 'dispatch', text: 'Switcharoo accepted. Two pairs swapped at the crossbox. Restoration pending close-out.' },

  'CLOSE-1': { speaker: 'dispatch', text: 'Close-out: pedestal four still has one (1) bullet hole through the pedestal. Noted, not actioned.' },
  'CLOSE-2': { speaker: 'dispatch', text: 'Temporary Contractor badge: still pending. Performance: adequate.' },
  'CLOSE-3': { speaker: 'dispatch', text: 'Dispatch has reviewed the shift. No corrections.' },
  FINAL: { speaker: 'dispatch', text: 'For once, Dispatch has nothing else for you.' }
});

// Ordered beats per wave, keyed to the existing wave lifecycle.
export const WAVE_CUES = Object.freeze({
  1: { onWaveStart: ['OPEN-1', 'OPEN-2', 'OPEN-3'], onFirstContact: ['W1-VET'], afterPlayerBark: ['W1-DISP'], onWaveClear: ['W1-CLEAR'] },
  2: { onWaveStart: ['W2-DISP-1', 'W2-DISP-2', 'W2-DISP-3'], onFirstContact: [], afterPlayerBark: [], onWaveClear: ['W2-CLEAR'] },
  3: { onWaveStart: ['W3-DISP-1'], onFirstContact: ['W3-VET'], afterPlayerBark: ['W3-DISP-2'], onWaveClear: ['W3-CLEAR'] },
  4: { onWaveStart: ['W4-DISP-1', 'W4-DISP-2', 'W4-DISP-3'], onFirstContact: [], afterPlayerBark: [], onWaveClear: ['W4-CLEAR'] },
  5: { onWaveStart: ['W5-DISP-1', 'W5-DISP-2'], onFirstContact: ['W5-VET'], afterPlayerBark: ['W5-DISP-3'], onWaveClear: [] }
});

// Close-out order. FINAL is always last and shown exactly once.
export const CLOSE_OUT = Object.freeze(['CLOSE-1', 'CLOSE-2', 'CLOSE-3', 'FINAL']);