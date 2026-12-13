// R148 (IN-117): a focused label shrinks to the draft's floated size. Indus contact form: the draft's label rests at 17px and floats to
// 13px. The live floated label (read before this plan's labelFontSize 17px write lands) already computes the stylesheet default 13px, so
// floatedSize returns nothing; the write then raises the floated label to 17px, because an empty labelFloatedFontSize falls back to the
// label font size. The plan must write labelFloatedFontSize 13px whenever the label size it writes differs from the draft's floated size.
// Entry point: the form family's decide, as the apply stage calls it. Clone side unverified.
import assert from 'node:assert/strict';
import test from 'node:test';
import { form } from '../lib/apply-family-form.mjs';
import { openDb } from '../lib/db.mjs';
import { loadCalibration } from '../lib/cache.mjs';
import { FIXTURE_RECORDS } from '../tools/record-fixtures.mjs';

const db = openDb();
const calFor = ( block ) => loadCalibration( FIXTURE_RECORDS, block, 'indus-foods' );
const lab = ( px ) => ( { color: 'rgb(0, 0, 0)', 'font-size': px, 'font-weight': '600', 'font-family': 'x', 'letter-spacing': 'normal', 'text-transform': 'none', 'line-height': '24px' } );
const probe = ( rest, floated ) => ( { 1440: { probes: { fields: [ { field: {}, label: lab( rest ) } ], steps: 1, focus: null, consent: null, focusLabel: { 'font-size': floated } } } } );
const ctx = ( draft, live, saved = {} ) => ( { target: { ref: 'cr-ref-x-1', tpl: 'Root/9#0' }, block: 'sgs/form', saved, recordsIndex: new Map(), calFor, db, snapshot: null, draft, live } );

test( 'a label that rests at 17px and floats to 13px gets labelFloatedFontSize 13px even though the live floated label already reads 13px', () => {
	const items = form.decide( ctx( probe( '17px', '13px' ), probe( '16px', '13px' ) ) );
	assert.equal( items.find( ( i ) => 'labelFontSize' === i.prop )?.status, 'op', 'the plan writes the resting label size' );
	const floated = items.find( ( i ) => 'labelFloatedFontSize' === i.prop );
	assert.ok( floated, `no labelFloatedFontSize decision; props: ${ JSON.stringify( items.map( ( i ) => [ i.prop, i.status ] ) ) }` );
	assert.deepEqual( floated.writes[ 0 ].value, { desktop: '13px' } );
} );

test( 'negative control: a label whose rest size is also 13px needs no floated size', () => {
	const items = form.decide( ctx( probe( '13px', '13px' ), probe( '16px', '13px' ) ) );
	assert.equal( items.find( ( i ) => 'labelFloatedFontSize' === i.prop ), undefined );
} );

test( 'control: a floated size already saved is kept, not written again', () => {
	const items = form.decide( ctx( probe( '17px', '13px' ), probe( '16px', '13px' ), { labelFloatedFontSize: { desktop: '13px' } } ) );
	assert.equal( items.find( ( i ) => 'labelFloatedFontSize' === i.prop ), undefined );
} );

test( 'control: a label size already on the clone writes no label size, and the live floated size that matches the draft stands', () => {
	const items = form.decide( ctx( probe( '17px', '13px' ), probe( '17px', '13px' ) ) );
	assert.equal( items.find( ( i ) => 'labelFontSize' === i.prop ), undefined );
	assert.equal( items.find( ( i ) => 'labelFloatedFontSize' === i.prop ), undefined );
} );
