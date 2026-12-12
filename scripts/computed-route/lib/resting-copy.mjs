// Which copy of a repeated element stands for the whole loop's resting look. A loop's copies are one element drawn once per item,
// and a copy can be in a state at load (the picked pill, the current menu link: an ARIA state the states vocabulary names, lib/
// skeleton-state-copies.mjs::ariaStates), so the copy at position 0 is not always the resting one. Both readers of "the first
// copy" decide here: the skeleton's part pairing (lib/skeleton-state-copies.mjs::stateCopySlots) and the applier's tile probe
// (lib/apply-probes.mjs::tileProbe, which runs this function in the page). The function holds no outside name: it is passed to the
// page as source.
//
// states: one entry per copy, in order, a truthy value (the state's name) where the copy is in a state at load, else falsy.
// Returns the index of the first copy in no state, or -1 when every copy is in a state (no copy rests: the caller keeps the
// first copy, as before).
export function restingCopyIndex( states ) {
	return states.findIndex( ( s ) => ! s );
}
