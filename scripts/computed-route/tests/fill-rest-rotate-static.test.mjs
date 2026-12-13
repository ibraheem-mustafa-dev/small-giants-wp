// lib/fill-rest-rotate.mjs: a still tilt the draft gives an element with no hover (`transform: rotate(-2deg)`, a label, a note, a
// card) is written as its motion target's hover state restRotate with the pivot as restOrigin, creating the motion document where the
// node holds none; a repeated part's copies take the shortest repeating list of their angles; a turn the framework cannot hold is
// left raised with a named reason; and a pure resting turn still raised with no reason given is unplaced, which stops Fill
// (restTurnsUnplaced). Each case has a negative control.
// Run: node tools/run-tests.mjs tests/fill-rest-rotate-static.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { restRotateWrites, restTurnsUnplaced, unplacedMessage, pivotOf } from '../lib/fill-rest-rotate.mjs';
import { motionSettled } from '../lib/fill-motion-settle.mjs';
import { openDb } from '../lib/db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadMotionSchema } from '../lib/motion-schema.mjs';

const schema = loadMotionSchema();
const db = openDb();
const mdb = motionDb( db );
const turn = ( deg, e = 0, f = 0 ) => {
	const r = ( deg * Math.PI ) / 180;
	return `matrix(${ [ Math.cos( r ), Math.sin( r ), -Math.sin( r ), Math.cos( r ), e, f ].map( ( n ) => Number( n.toFixed( 6 ) ) ).join( ', ' ) })`;
};
const W3 = ( v ) => ( { 375: v, 768: v, 1440: v } );
// The outline of a box w by h turned by deg (what getBoundingClientRect reads).
const outline = ( w, h, deg ) => {
	const r = ( Math.abs( deg ) * Math.PI ) / 180;
	return { w: +( ( w * Math.cos( r ) ) + ( h * Math.sin( r ) ) ).toFixed( 1 ), h: +( ( h * Math.cos( r ) ) + ( w * Math.sin( r ) ) ).toFixed( 1 ) };
};

// One block node `n1` with its targets; rows raised on it; returns what the pass, motionSettled and the stop say.
function run( { block = 'sgs/text', held = undefined, rows, targets = [ { id: 't', slot: '', finder: { tpl: 'Root/7#0' } } ], inventory = null, reads = { widths: {} }, motionSchema = schema } ) {
	const node = { name: block, attributes: undefined === held ? {} : { sgsMotion: structuredClone( held ) } };
	const nodes = [ { index: 0, name: block, node: { draftRef: targets[ 0 ].finder }, targets } ];
	const opts = { unmapped: rows, nodes, flat: [ node ], refOf: () => 'n1', mdb, reads, schema: motionSchema, inventory };
	const out = restRotateWrites( opts );
	const settled = motionSettled( { ...opts, unmapped: out.unmapped, writes: out.writes, db, calFor: () => null, rawSnapshot: {} } );
	const unplaced = restTurnsUnplaced( { unmapped: settled.unmapped, noted: out.noted, nodes, flat: [ node ], refOf: () => 'n1', mdb, reads } );
	return { out, settled, unplaced, doc: node.attributes.sgsMotion };
}
const row = ( value, x = {} ) => ( { property: 'transform', value, node: 'n1', block: 'sgs/text', slot: '', state: null, reason: 'no-setting: sgs/text has no setting for transform', ...x } );
const pivotRow = ( value, x = {} ) => ( { property: 'transform-origin', value, node: 'n1', block: 'sgs/text', slot: '', state: null, reason: 'no-setting: sgs/text has no setting for transform-origin', ...x } );
// A label 315.5 wide and 33 high at 375 (a footer label), pivoting on its left edge's middle.
const label = ( deg = -2, h = 33 ) => ( { elements: [ { key: 'Root/7#0', visible: W3( true ), box: { 375: outline( 315.5, h, deg ), 768: outline( 389.8, h, deg ), 1440: outline( 482, h, deg ) } } ] } );

test( 'MUST FAIL: a still tilt on an element with no motion document is the root target\'s restRotate with its pivot, and both rows are settled', () => {
	const { out, settled, unplaced, doc } = run( { rows: [ row( turn( -2 ) ), pivotRow( '0px 16.5px' ) ], inventory: label() } );
	assert.deepEqual( doc, { v: 1, elements: { root: { hover: { state: { values: { restRotate: -2, restOrigin: 'left' } } } } } } );
	assert.equal( out.writes.length, 1 );
	assert.equal( out.writes[ 0 ].how, 'rest-rotate' );
	assert.equal( out.answered.length, 1, 'the pivot row is answered by the pass' );
	assert.equal( out.unmapped.length, 1, 'and leaves the rows' );
	assert.equal( settled.unmapped.length, 0, 'the transform row is settled by the rest pose' );
	assert.deepEqual( unplaced, [] );
	assert.equal( run( { rows: [ row( turn( -1 ) ) ] } ).doc.elements.root.hover.state.values.restRotate, -1, 'a card with no pivot row takes the turn alone' );
	assert.equal( run( { rows: [ row( turn( -1 ) ) ] } ).doc.elements.root.hover.state.values.restOrigin, undefined );
} );

test( 'MUST FAIL: a node whose document holds only an entrance keeps it and gains the rest turn', () => {
	const entrance = { base: { trigger: 'scroll', values: { from: { opacity: 0, translateY: 24 }, to: { opacity: 1, translateY: 0 }, duration: 600 } } };
	const { doc, settled } = run( { block: 'sgs/container', held: { v: 1, elements: { root: { entrance } } }, rows: [ row( turn( -1 ), { block: 'sgs/container' } ) ] } );
	assert.deepEqual( doc.elements.root.entrance, entrance );
	assert.equal( doc.elements.root.hover.state.values.restRotate, -1 );
	assert.equal( settled.unmapped.length, 0 );
	const hover = run( { held: { v: 1, elements: { root: { hover: { state: { values: { translateY: -4, duration: 350 } } } } } }, rows: [ row( turn( 2 ) ) ] } ).doc.elements.root.hover.state.values;
	assert.deepEqual( hover, { translateY: -4, duration: 350, restRotate: 2 }, 'a hover the motion pass wrote keeps its values' );
} );

test( 'the pivot: an edge, the centre or a custom point, the element\'s own turn taken out of its outline; a tier whose pivot differs takes its own; a pivot not read is refused', () => {
	const one = ( f ) => ( { pivot: f, devices: {} } );
	assert.deepEqual( pivotOf( W3( '0px 16.5px' ), W3( outline( 315.5, 33, -2 ) ), -2 ), one( { restOrigin: 'left' } ) );
	assert.deepEqual( pivotOf( W3( '315.5px 16.5px' ), W3( outline( 315.5, 33, 3 ) ), 3 ), one( { restOrigin: 'right' } ) );
	assert.deepEqual( pivotOf( W3( '100px 0px' ), W3( outline( 200, 80, 1 ) ), 1 ), one( { restOrigin: 'top' } ) );
	assert.deepEqual( pivotOf( W3( '100px 80px' ), W3( outline( 200, 80, 1 ) ), 1 ), one( { restOrigin: 'bottom' } ) );
	assert.deepEqual( pivotOf( W3( '100px 40px' ), W3( outline( 200, 80, 1 ) ), 1 ), one( { restOrigin: 'centre' } ) );
	assert.deepEqual( pivotOf( W3( '50px 20px' ), W3( outline( 200, 80, -1 ) ), -1 ), one( { restOrigin: 'custom', restOriginCustom: '25% 25%' } ) );
	// A greeting that pivots 0.5em from its top: one line on desktop (half its height), two lines below (a quarter).
	const greeting = pivotOf( { 375: '0px 13px', 768: '0px 14px', 1440: '0px 16px' }, { 375: outline( 315, 52, -2 ), 768: outline( 320, 56, -2 ), 1440: outline( 560, 32, -2 ) }, -2 );
	assert.deepEqual( greeting, { pivot: { restOrigin: 'left' }, devices: { tablet: { restOrigin: 'custom', restOriginCustom: '0% 25%' } } }, 'the tablet tier changes it and the phone inherits' );
	const phone = pivotOf( { 375: '0px 13px', 768: '0px 16px', 1440: '0px 16px' }, { 375: outline( 315, 52, -2 ), 768: outline( 320, 32, -2 ), 1440: outline( 560, 32, -2 ) }, -2 );
	assert.deepEqual( phone.devices, { mobile: { restOrigin: 'custom', restOriginCustom: '0% 25%' } }, 'only the phone tier changes it' );
	assert.match( pivotOf( W3( '0px 16.5px' ), { 375: outline( 315.5, 33, -2 ) }, -2 ).why, /box at 768 is not read/ );
	assert.match( pivotOf( W3( '0px 16.5px' ), W3( outline( 40, 40, 45 ) ), 45 ).why, /hides the element's own box/ );
	const moved = run( { rows: [ row( turn( -2 ) ), pivotRow( JSON.stringify( { 375: '0px 16.5px', 768: '0px 16.5px', 1440: '241px 16.5px' } ) ) ], inventory: label() } );
	const state = moved.doc.elements.root.hover.state;
	assert.deepEqual( [ state.values.restRotate, state.values.restOrigin, state.values.restOriginCustom ], [ -2, 'centre', undefined ], 'the widest width\'s pivot is the base' );
	assert.deepEqual( state.devices, { tablet: { restOrigin: 'left' } }, 'and a narrower tier\'s own is its override' );
	assert.equal( moved.out.unmapped.length, 1, 'the pivot row is answered' );
	const unread = run( { rows: [ row( turn( -2 ) ), pivotRow( '0px 16.5px' ) ] } );
	assert.equal( unread.doc.elements.root.hover.state.values.restRotate, -2, 'the turn is written' );
	assert.equal( unread.doc.elements.root.hover.state.values.restOrigin, undefined, 'without a pivot whose box is not read' );
	assert.equal( unread.out.unmapped.length, 2, 'and the pivot row stays raised' );
	assert.match( unread.out.notes.join( ' ' ), /written without its pivot/ );
} );

// A gallery whose six tiles the draft turns -2, 1.5, -1, 2, -1.5, 1 at rest: Fill reads the first copy, the inventory every copy.
const ITEM = '.sgs-gallery__grid > .sgs-gallery__item:nth-of-type(1)';
const galleryTargets = [ { id: 't', slot: '', finder: { tpl: 'Root/14#0' } }, { id: 't2', slot: ITEM, finder: { tpl: 'Root/16#0' } } ];
const tiles = ( turns ) => ( { elements: [ { key: 'Root/14#0', visible: W3( true ) }, ...turns.map( ( t, i ) => ( { key: `Root/16#${ i }`, visible: W3( true ), ...( 0 === t ? {} : { transform: W3( turn( t ) ) } ) } ) ) ] } );
const gallery = ( turns, x = {} ) => run( { block: 'sgs/gallery', targets: galleryTargets, rows: [ row( turn( turns[ 0 ] ), { block: 'sgs/gallery', slot: ITEM } ) ], inventory: tiles( turns ), ...x } );

test( 'MUST FAIL: a repeated part\'s copies take the shortest repeating list of their angles at the part\'s target, and the first copy\'s row is settled', () => {
	const { doc, settled, unplaced } = gallery( [ -2, 1.5, -1, 2, -1.5, 1 ] );
	assert.deepEqual( doc.elements.item.hover.state.values.restRotate, [ -2, 1.5, -1, 2, -1.5, 1 ] );
	assert.equal( doc.elements.root, undefined, 'the gallery itself is not turned' );
	assert.equal( settled.unmapped.length, 0 );
	assert.deepEqual( unplaced, [] );
	assert.deepEqual( gallery( [ -2, 2, -2, 2 ] ).doc.elements.item.hover.state.values.restRotate, [ -2, 2 ] );
	const lifted = gallery( [ -2, 1.5, -1 ], { held: { v: 1, elements: { item: { hover: { state: { values: { rotate: 0, translateY: -6, duration: 350 } } } } } } } );
	assert.deepEqual( lifted.doc.elements.item.hover.state.values, { rotate: 0, translateY: -6, duration: 350, restRotate: [ -2, 1.5, -1 ] }, 'the tiles\' hover lift stays' );
} );

test( 'negative controls: copies that follow no list of up to 12 angles, or whose first is not the row\'s, write nothing and say why; nothing turned is not this pass\'s', () => {
	const thirteen = gallery( [ 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13 ] );
	assert.equal( thirteen.doc, undefined );
	assert.match( thirteen.out.notes.join( ' ' ), /no list of up to 12 angles/ );
	assert.deepEqual( thirteen.unplaced, [], 'a refusal with its reason does not stop the run' );
	const other = run( { block: 'sgs/gallery', targets: galleryTargets, rows: [ row( turn( 3 ), { block: 'sgs/gallery', slot: ITEM } ) ], inventory: tiles( [ -2, 1.5 ] ) } );
	assert.equal( other.doc, undefined );
	assert.match( other.out.notes.join( ' ' ), /not the -2deg the inventory read/ );
	const none = run( { rows: [ row( 'none' ), row( turn( 0, 0, 12 ) ) ] } );
	assert.equal( none.doc, undefined );
	assert.deepEqual( [ none.out.notes, none.unplaced ], [ [], [] ], 'no turn and a move that is not a turn are left alone and stop nothing' );
} );

// Indus-like: a button whose arrow rests at `transform: var(--tt, rotate(-90deg))`, a variable the button's hover sets.
const ICON = '.sgs-button__icon';
const buttonTargets = [ { id: 't', slot: '', finder: { tpl: 'Root/40#0' } }, { id: 't2', slot: ICON, finder: { tpl: 'Root/44#0' } }, { id: 't3', slot: '.sgs-button__label', finder: { tpl: 'Root/45#0' } } ];
const byVariable = { widths: {}, declaredWritten: W3( { t2: { transform: 'var(--tt,rotate(-90deg))' } } ), declared: W3( { t2: { transform: 'rotate(-90deg)' } } ) };

// The same arrow, whose variable's fallback (-45deg) is not the turn the render shows at rest (-90deg): another rule sets the variable at rest.
const otherFallback = { widths: {}, declaredWritten: W3( { t2: { transform: 'var(--tt,rotate(-45deg))' } } ), declared: W3( { t2: { transform: 'rotate(-90deg)' } } ) };

test( 'MUST FAIL: a turn written through a custom property rests at the variable\'s fallback (written as restRotate), a variable whose fallback is not the rest turn is left to the hover-variable read, and a part with no motion target is named; neither stops the run', () => {
	const rows = [ row( 'matrix(0, -1, 1, 0, 0, 0)', { block: 'sgs/button', slot: ICON } ), row( 'matrix(0, -1, 1, 0, 0, 0)', { block: 'sgs/button', slot: '.sgs-button__label' } ) ];
	const written = run( { block: 'sgs/button', targets: buttonTargets, rows, reads: byVariable } );
	assert.equal( written.doc.elements.icon.hover.state.values.restRotate, -90, 'the fallback is the rest turn' );
	const r = run( { block: 'sgs/button', targets: buttonTargets, rows, reads: otherFallback } );
	assert.equal( r.doc, undefined, 'nothing is written' );
	assert.match( r.out.notes.join( ' ' ), /rest-turn-hover-driven/ );
	assert.match( r.out.notes.join( ' ' ), /rest-turn-no-motion-target/ );
	assert.deepEqual( r.unplaced, [] );
	const nodes = [ { index: 0, name: 'sgs/button', node: {}, targets: buttonTargets } ];
	assert.deepEqual( restTurnsUnplaced( { unmapped: rows.slice( 1 ), nodes, flat: [ {} ], refOf: () => 'n1', mdb, reads: { widths: {} } } ), [], 'the stop leaves a part with no motion target' );
	const plain = run( { block: 'sgs/button', targets: buttonTargets, rows: rows.slice( 0, 1 ) } );
	assert.equal( plain.doc.elements.icon.hover.state.values.restRotate, -90, 'negative control: the same turn written plainly is placed' );
} );

test( 'MUST FAIL: a pure resting turn a motion target could hold, still raised with no reason given, is unplaced and stops Fill', () => {
	const nodes = [ { index: 0, name: 'sgs/text', node: {}, targets: [ { id: 't', slot: '', finder: { tpl: 'Root/7#0' } } ] } ];
	const ctx = { nodes, flat: [ { name: 'sgs/text', attributes: {} } ], refOf: () => 'n1', mdb, reads: { widths: {} } };
	const left = restTurnsUnplaced( { ...ctx, unmapped: [ row( turn( -2 ) ) ] } );
	assert.deepEqual( left, [ { node: 'n1', slot: '', value: turn( -2 ) } ] );
	assert.match( unplacedMessage( 'footer', left ), /^rest-turn-unplaced: fill footer: 1 resting turn the draft gives found no rest pose/ );
	assert.deepEqual( restTurnsUnplaced( { ...ctx, unmapped: [ row( turn( -2 ) ) ], noted: [ row( turn( -2 ) ) ] } ), [], 'a row left with a reason' );
	assert.deepEqual( restTurnsUnplaced( { ...ctx, unmapped: [ row( turn( -2 ), { reason: 'shape: cannot be held' } ) ] } ), [], 'a row refused for another reason' );
	assert.deepEqual( restTurnsUnplaced( { ...ctx, unmapped: [ row( turn( -2 ), { state: 'hover' } ) ] } ), [], 'a hover row' );
	assert.deepEqual( restTurnsUnplaced( { ...ctx, unmapped: [ row( 'none' ), row( turn( 0, -42, 0 ) ) ] } ), [], 'no pure rotation: the check passes' );
	assert.deepEqual( restTurnsUnplaced( { ...ctx, unmapped: [ row( turn( -2 ) ) ], reads: byVariable, nodes: [ { ...nodes[ 0 ], targets: [ { id: 't2', slot: '', finder: { tpl: 'Root/7#0' } } ] } ] } ), [], 'a turn through a custom property' );
} );

test( 'a part that is the root\'s own draft element is left to the root\'s turn, and that stops nothing', () => {
	const slot = '.sgs-responsive-logo__link > .sgs-responsive-logo__picture > .sgs-media-el';
	const targets = [ { id: 't', slot: '', finder: { tpl: 'Root/26#0' } }, { id: 't2', slot, finder: { tpl: 'Root/26#0' } } ];
	const rows = [ row( turn( -8 ), { block: 'sgs/responsive-logo' } ), row( turn( -8 ), { block: 'sgs/responsive-logo', slot } ) ];
	const r = run( { block: 'sgs/responsive-logo', targets, rows } );
	assert.equal( r.doc.elements.root.hover.state.values.restRotate, -8, 'the root is turned once' );
	assert.deepEqual( Object.keys( r.doc.elements ), [ 'root' ], 'the part is not turned again' );
	assert.match( r.out.notes.join( ' ' ), /the block's own draft element/ );
	assert.deepEqual( r.unplaced, [] );
	const nodes = [ { index: 0, name: 'sgs/responsive-logo', node: {}, targets } ];
	assert.deepEqual( restTurnsUnplaced( { unmapped: rows.slice( 1 ), nodes, flat: [ {} ], refOf: () => 'n1', mdb, reads: { widths: {} } } ), [], 'the stop leaves the part to the turn of the root' );
	// A part with a motion target of its own that is the root's draft element too.
	const own = [ { id: 't', slot: '', finder: { tpl: 'Root/7#0' } }, { id: 't2', slot: '.sgs-text__text', finder: { tpl: 'Root/7#0' } } ];
	const text = run( { targets: own, rows: [ row( turn( -2 ) ), row( turn( -2 ), { slot: '.sgs-text__text' } ) ] } );
	assert.deepEqual( Object.keys( text.doc.elements ), [ 'root' ], 'the text part is not turned again' );
	assert.deepEqual( restTurnsUnplaced( { unmapped: [ row( turn( -2 ), { slot: '.sgs-text__text' } ) ], nodes: [ { index: 0, name: 'sgs/text', node: {}, targets: own } ], flat: [ {} ], refOf: () => 'n1', mdb, reads: { widths: {} } } ), [], 'and the stop leaves it to the root' );
	assert.equal( restTurnsUnplaced( { unmapped: [ row( turn( -2 ), { slot: '.sgs-text__text' } ) ], nodes: [ { index: 0, name: 'sgs/text', node: {}, targets: [ own[ 0 ], { ...own[ 1 ], finder: { tpl: 'Root/8#0' } } ] } ], flat: [ {} ], refOf: () => 'n1', mdb, reads: { widths: {} } } ).length, 1, 'negative control: the part of another element is unplaced' );
} );
