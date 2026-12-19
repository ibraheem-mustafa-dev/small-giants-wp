// IN-198 (not built; for a second opinion before any fix): lib/calibrate.mjs::discoverEffects keeps, for each CSS property a setting's
// value changes, only the shallowest elements where it changes (`depth( p ) < f.depth` resets the slots and the value). A setting whose
// value changes a property on the root and on a part below it (a timeline's orientation setting: the root's margin and the entries' and
// the date's padding or margin) records the root alone, so the deeper change has no recorded owner and Fill finds no setting for it.
// Real case: the Indus Home timeline's entries carry padding-bottom 14px at 375 (the horizontal timeline's stylesheet) which no Fill
// write covers. Each test below is marked `todo` and states what the recorded effects must hold once the discovery records every depth:
// node:test reports a todo that fails without failing the run, and a todo that passes is a sign to take the marker off.
// Run: node --test tests/in-198-discover-deeper-effects.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { discoverEffects } from '../lib/calibrate.mjs';

const ENTRY = '.sgs-timeline__list > .sgs-timeline__entry:nth-of-type(1)';
const DATE = `${ ENTRY } > .sgs-timeline__date`;
const ENTRY2 = '.sgs-timeline__list > .sgs-timeline__entry:nth-of-type(2)';
// The default instance and the instance with the setting's value (orientation horizontal), read at two widths.
const def = {
	375: { '': { 'margin-top': '0px' }, [ ENTRY ]: { 'padding-bottom': '0px' }, [ ENTRY2 ]: { 'padding-bottom': '0px' }, [ DATE ]: { 'margin-bottom': '0px' } },
	1440: { '': { 'margin-top': '0px' }, [ ENTRY ]: { 'padding-bottom': '0px' }, [ ENTRY2 ]: { 'padding-bottom': '0px' }, [ DATE ]: { 'margin-bottom': '0px' } },
};
const mark = {
	375: { '': { 'margin-top': '24px' }, [ ENTRY ]: { 'padding-bottom': '14px' }, [ ENTRY2 ]: { 'padding-bottom': '14px' }, [ DATE ]: { 'margin-bottom': '10px' } },
	1440: { '': { 'margin-top': '24px' }, [ ENTRY ]: { 'padding-bottom': '0px' }, [ ENTRY2 ]: { 'padding-bottom': '0px' }, [ DATE ]: { 'margin-bottom': '10px' } },
};

test( 'the shallowest change is recorded (what holds today)', () => {
	const fx = discoverEffects( def, mark );
	assert.deepEqual( fx[ 'margin-top' ].slots, [ '' ] );
	assert.deepEqual( fx[ 'padding-bottom' ].slots, [ ENTRY, ENTRY2 ], 'the entries are the shallowest change of padding-bottom, so both are kept' );
} );

test( 'IN-198: the date\'s margin-bottom (10px in the horizontal timeline) is recorded though the root\'s margin-bottom changes with the same setting', { todo: 'IN-198: discoverEffects keeps only the shallowest depth per property; the h3 sits 5px low at 1440 because the date\'s 10px margin-bottom has no recorded owner' }, () => {
	const withBottom = ( reads, root, date ) => Object.fromEntries( Object.entries( reads ).map( ( [ w, els ] ) => [ w, { ...els, '': { ...els[ '' ], 'margin-bottom': root }, [ DATE ]: { ...els[ DATE ], 'margin-bottom': date } } ] ) );
	const fx = discoverEffects( withBottom( def, '0px', '0px' ), withBottom( mark, '24px', '10px' ) );
	assert.deepEqual( fx[ 'margin-bottom' ].slots, [ '', DATE ], 'both elements change, at depth 0 and below it' );
	assert.deepEqual( fx[ 'margin-bottom' ].value[ DATE ], { 375: '10px', 1440: '10px' } );
} );
