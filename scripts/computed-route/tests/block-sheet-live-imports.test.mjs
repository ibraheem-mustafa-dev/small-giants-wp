// A value a block's script sets while the page runs is live data wherever its custom property stands in the sheet's value, and
// whichever file the block's view script imports sets it (lib/block-sheet.mjs::liveValue, frontScriptOf). Contacts no site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { liveValue } from '../lib/block-sheet.mjs';

const FILL = '.sgs-choice-flow__progress > .sgs-choice-flow__progress-fill';

test( 'MUST FAIL: a progress bar width calculated from a property an imported script sets is live', () => {
	assert.equal( liveValue( 'sgs/choice-flow', FILL, 'width' ), '--sgs-choice-flow-progress' );
} );

test( 'negative control: a property the sheet states outright, and one no script names, are not live', () => {
	const rules = [ { selectors: [ '.sgs-x__bar' ], body: 'height: 100%; width: calc(var(--sgs-x-gap) * 2);' } ];
	assert.equal( liveValue( 'sgs/x', '.sgs-x__bar', 'height', { rules, script: "el.style.setProperty( '--sgs-x-gap', v )" } ), null );
	assert.equal( liveValue( 'sgs/x', '.sgs-x__bar', 'width', { rules, script: "el.style.setProperty( '--sgs-x-other', v )" } ), null );
	assert.equal( liveValue( 'sgs/x', '.sgs-x__bar', 'width', { rules, script: "el.style.setProperty( '--sgs-x-gap', v )" } ), '--sgs-x-gap' );
} );
