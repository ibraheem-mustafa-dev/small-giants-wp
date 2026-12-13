// Fix card R055: a fluid width's ladder cut sits at the draft's own breakpoint, not at the first sweep step. lib/fill-width-ladder.mjs::widthSpans places the cut between two
// read widths at the first 16px sweep step whose value differs from the lower width's value (thresholdBetween). A fluid value (a width of 100%, a 1fr column grid: its
// computed px changes at every step) differs at every step, so the cut lands on the first step (384) instead of the breakpoint the layout changes at (768).
// The card is conditional ("build it only after a search finds a second off-breakpoint ladder"); the search found one: Mama's choice-flow tile grid
// (qa/fill/flow-choice-flow-build-your-zookie/2026-12-09T00-25-06/filled.tree.json: `@media (max-width: 383px)` / `(min-width: 384px) and (max-width: 767px)` / `(min-width: 768px)`),
// besides the Indus drawer width (IN-008). Reversible call: no new parameter is invented; a series with no single changing step (every step differs) has no
// breakpoint of its own, so the cut falls to the tier boundary the pair sits across (768 from a phone width), the fallback thresholdBetween already uses with no sweep.
import test from 'node:test';
import assert from 'node:assert/strict';
import { widthSpans } from '../lib/fill-width-ladder.mjs';

const steps = ( from, to, f ) => Array.from( { length: Math.floor( ( to - from ) / 16 ) + 1 }, ( _, i ) => ( { width: from + i * 16, value: f( from + i * 16 ) } ) );
// 100% of a container that follows the viewport: 359px at 375, 375px at 391 ... (each step differs), then the layout changes at 768 to a fixed 480px column.
const FLUID = [ ...steps( 320, 752, ( w ) => `${ w - 16 }px` ), ...steps( 768, 1440, () => '480px' ) ];

test( 'MUST FAIL (R055, IN-008): a fluid value that differs at every sweep step is cut at the breakpoint (768), not the first step (384)', () => {
	const { ranges } = widthSpans( { widths: [ 375, 768, 1440 ], values: { 375: '359px', 768: '480px', 1440: '480px' }, series: FLUID } );
	assert.deepEqual( ranges.map( ( r ) => r.range ), [ [ 0, 768 ], [ 768, Infinity ] ], `the cuts are ${ JSON.stringify( ranges.map( ( r ) => r.range ) ) }` );
} );

test( 'control: a value that holds until the draft\'s own change step is cut at that step', () => {
	const flat = [ ...steps( 320, 592, () => '10px' ), ...steps( 608, 1440, () => '20px' ) ];
	const { ranges } = widthSpans( { widths: [ 375, 1440 ], values: { 375: '10px', 1440: '20px' }, series: flat } );
	assert.equal( ranges[ 0 ].range[ 1 ], 608 );
} );
