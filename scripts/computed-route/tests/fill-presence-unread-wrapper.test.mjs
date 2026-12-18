// A presence entry's absent element counts as evidence only when the part around it was read (lib/fill-presence.mjs::margin).
// Indus Foods' header logo: the draft draws the logo as an inline drawing inside its link, so the block's picture image is
// absent, and the link around it (which no read reached) was taken to be absent too: `linkToHome` was written false and the
// logo lost its link (IN-227). Tests marked MUST FAIL fail before margin ignored an absence under an unread wrapper.
import test from 'node:test';
import assert from 'node:assert/strict';
import { presenceDecisions } from '../lib/fill-presence.mjs';

const LINK = '.sgs-responsive-logo__link';
const PIC = `${ LINK } > .sgs-responsive-logo__picture`;
const IMG = `${ PIC } > .sgs-media-el`;
const BARE = '.sgs-responsive-logo__picture';
const calibration = { presence: { linkToHome: { shows: [ BARE, `${ BARE } > .sgs-media-el` ], hides: [ LINK, PIC, IMG ] } } };
const schema = { linkToHome: { type: 'boolean', default: true } };
const run = ( evidence ) => presenceDecisions( { calibration, schema, attributes: {}, evidence } );

test( 'MUST FAIL: the image absent under an unread link does not switch the link off', () => {
	const r = run( { [ IMG ]: false } );
	assert.deepEqual( r.writes, [], JSON.stringify( r.writes ) );
} );

test( 'a link the draft lacks, read, switches the link off', () => {
	const r = run( { [ LINK ]: false, [ IMG ]: false } );
	assert.deepEqual( r.writes, [ { attr: 'linkToHome', value: false, merge: 'replace' } ] );
} );

test( 'a link the draft draws, read, stays on although its image is absent', () => {
	const r = run( { [ LINK ]: true, [ IMG ]: false } );
	assert.deepEqual( r.writes, [] );
} );

test( 'a shown element under an unread wrapper still counts', () => {
	const cal = { presence: { showRow: { shows: [ '.x__row', '.x__row > .x__icon' ], hides: [] } } };
	const r = presenceDecisions( { calibration: cal, schema: { showRow: { type: 'boolean', default: false } }, attributes: {}, evidence: { '.x__row > .x__icon': true } } );
	assert.deepEqual( r.writes, [ { attr: 'showRow', value: true, merge: 'replace' } ] );
} );

test( 'MUST FAIL: a shown part the draft lacks under an unread wrapper does not count against the setting', () => {
	const cal = { presence: { showRow: { shows: [ '.x__row', '.x__row > .x__icon', '.x__tag' ], hides: [] } } };
	const r = presenceDecisions( { calibration: cal, schema: { showRow: { type: 'boolean', default: false } }, attributes: {}, evidence: { '.x__row > .x__icon': false, '.x__tag': true } } );
	assert.deepEqual( r.writes, [ { attr: 'showRow', value: true, merge: 'replace' } ] );
} );

test( 'a part whose class only starts like an unread one is not inside it', () => {
	const cal = { presence: { showBar: { shows: [], hides: [ '.x__bar', '.x__bar-extra' ] } } };
	const r = presenceDecisions( { calibration: cal, schema: { showBar: { type: 'boolean', default: true } }, attributes: {}, evidence: { '.x__bar-extra': false } } );
	assert.deepEqual( r.writes, [ { attr: 'showBar', value: false, merge: 'replace' } ] );
} );
