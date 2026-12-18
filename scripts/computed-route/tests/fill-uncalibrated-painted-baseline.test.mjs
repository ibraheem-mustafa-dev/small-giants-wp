// EC-307: an element calibration never measured, that a setting of the block paints, is not judged equal to what its parent
// shows (lib/fill-resolve-state.mjs::baselineSourceFn). Real case: Eye Care's header trust bar (badgeStyle icon-bare) draws each
// label in a span carrying both `__badge-label` and `__label`; calibration recorded the span as `__label` (a block-own colour of
// near-black) and no element under `__badge-label`, while labelColour paints both. The label read cream; the baseline of the
// uncalibrated `__badge-label` was the cream the root shows (own-element), so the label was judged equal, the later slots were
// tried, the icon's colour setting took the write and the pairing rule refused it: the label stayed near-black on the clone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { resolveProperty } from '../lib/fill-prop.mjs';
import { baselineFn, baselineSourceFn } from '../lib/fill-resolve-state.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const CREAM = 'rgb(250, 248, 245)';
const INK = 'rgb(20, 20, 20)';
const every = ( v ) => Object.fromEntries( THREE.map( ( w ) => [ w, v ] ) );
const BADGE = '.sgs-trust-bar__badge:nth-of-type(1)';
const LABEL_CALIBRATED = `${ BADGE } > .sgs-trust-bar__label`;
const LABEL_DRAWN = `${ BADGE } > .sgs-trust-bar__badge-label`;
const CIRCLE = `${ BADGE } > .sgs-trust-bar__circle`;
const paint = ( extra = {} ) => every( { display: 'block', color: INK, '_parentDisplay': 'flex', '_position': 'static', ...extra } );
const cal = {
	block: 'sgs/trust-bar',
	elements: { '': paint( { _parentDisplay: 'block' } ), [ BADGE ]: paint(), [ LABEL_CALIBRATED ]: paint( { '_own:color': INK, _fs: '16px' } ), [ CIRCLE ]: paint() },
	settings: {
		labelColour: { slot: LABEL_CALIBRATED, slots: [ LABEL_CALIBRATED, LABEL_DRAWN ], property: 'color', state: null, reachedAt: THREE, effects: [] },
		iconColour: { slot: CIRCLE, slots: [ CIRCLE ], property: 'color', state: null, reachedAt: THREE, effects: [] },
	},
	discovered: {},
};
// A run's state: the root shows the cream the draft's text colour resolved to, so an element with no paint of its own shows it too.
const stub = ( attributes = { badgeStyle: 'icon-bare', textColour: 'paper' } ) => ( {
	page: () => ( { own: () => false, value: () => undefined } ),
	flat: [ { attributes } ],
	nodes: [ { index: 0, parent: null, name: 'sgs/trust-bar' } ],
	db,
	fixtures: null,
	shown: new Map( [ [ '0|color', every( CREAM ) ] ] ),
} );
const slotsOf = [ LABEL_DRAWN, LABEL_CALIBRATED, CIRCLE ];
const run = ( st, calibration, slots = slotsOf ) => resolveProperty( { node: st.flat[ 0 ], block: 'sgs/trust-bar', prop: 'color', draft: every( CREAM ), baseline: baselineFn( st, st.nodes[ 0 ], calibration, 'color', () => 16 ), slots, calibration, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, log: [], siblings: {} } );

test( 'MUST FAIL: a label no calibrated element records, that labelColour paints, has no known baseline and takes the label write', () => {
	const st = stub();
	assert.deepEqual( baselineSourceFn( st, st.nodes[ 0 ], cal, 'color', () => 16 )( LABEL_DRAWN, 1440 ), { value: undefined, source: 'context-uncalibrated' } );
	const r = run( st, cal );
	assert.equal( r.status, 'written' );
	assert.equal( r.slot, LABEL_DRAWN );
	assert.deepEqual( r.writes.map( ( w ) => w.attr ), [ 'labelColour' ] );
} );

test( 'negative control: an element calibration recorded keeps its own paint as the baseline (the near-black label differs from the cream draft)', () => {
	const st = stub();
	assert.deepEqual( baselineSourceFn( st, st.nodes[ 0 ], cal, 'color', () => 16 )( LABEL_CALIBRATED, 1440 ), { value: INK, source: 'block-own' } );
	// A calibrated element a setting paints, with no own colour recorded, still shows what its parent shows.
	assert.deepEqual( baselineSourceFn( st, st.nodes[ 0 ], cal, 'color', () => 16 )( CIRCLE, 1440 ), { value: CREAM, source: 'own-element' } );
} );

test( 'negative control: an uncalibrated element no setting paints still shows what its parent shows, so an equal draft writes nothing', () => {
	const st = stub();
	const noPaint = { ...cal, settings: { ...cal.settings, labelColour: { ...cal.settings.labelColour, slots: [ LABEL_CALIBRATED ], slot: LABEL_CALIBRATED } } };
	assert.deepEqual( baselineSourceFn( st, st.nodes[ 0 ], noPaint, 'color', () => 16 )( LABEL_DRAWN, 1440 ), { value: CREAM, source: 'own-element' } );
	assert.equal( run( st, noPaint, [ LABEL_DRAWN ] ).status, 'equal' );
} );

test( 'negative control: a state setting of the property on the uncalibrated element is not a paint at rest', () => {
	const st = stub();
	const hoverOnly = { ...cal, settings: { ...cal.settings, labelColour: { ...cal.settings.labelColour, slots: [ LABEL_CALIBRATED ], slot: LABEL_CALIBRATED }, labelColourHover: { slot: LABEL_DRAWN, slots: [ LABEL_DRAWN ], property: 'color', state: 'hover', reachedAt: THREE, effects: [] } } };
	assert.equal( baselineSourceFn( st, st.nodes[ 0 ], hoverOnly, 'color', () => 16 )( LABEL_DRAWN, 1440 ).source, 'own-element' );
} );

test( 'negative control: a non-inherited property of an uncalibrated element keeps its baseline path', () => {
	const st = stub();
	assert.notEqual( baselineSourceFn( st, st.nodes[ 0 ], cal, 'background-color', () => 16 )( LABEL_DRAWN, 1440 ).source, 'context-uncalibrated' );
} );
