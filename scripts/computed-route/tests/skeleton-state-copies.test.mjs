// A loop's copies the draft shows in a state at rest (lib/skeleton-state-copies.mjs): a row of filter pills, the picked one
// marked aria-pressed="true". Before it the part pairing read the first copy, the picked one on Mama's budget and help
// filters, as every pill's resting look, and the option picker's picked settings (pillSelected*) were never written
// (MM-077, MM-085, 2026-12-09). The last test reads the states vocabulary from the framework DB.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ariaStates, stateOf, stateCopySlots, currentCopies, oddCopies } from '../lib/skeleton-state-copies.mjs';
import { inventoryModel } from '../lib/skeleton-model.mjs';
import { openDb, statesVocabulary } from '../lib/db.mjs';

const VOCAB = [
	{ state: 'current', kind: 'aria', token: '[aria-pressed="true"]' },
	{ state: 'current', kind: 'aria', token: '[aria-current]' },
	{ state: 'open', kind: 'aria', token: '[aria-expanded="true"]' },
	{ state: 'hover', kind: 'pseudo-class', token: ':hover' },
	{ state: 'disabled', kind: 'attribute', token: '[disabled]' },
];
const P1 = '.x__options > .x__option:nth-of-type(1) > .x__pill';
const P2 = '.x__options > .x__option:nth-of-type(2) > .x__pill';
const SETTINGS = {
	pillShadow: { slot: P1, slots: [ P1, P2 ], state: null },
	pillSelectedShadow: { slot: P1, slots: [ P1, P2 ], state: 'current' },
	pillHoverShadow: { slot: P1, slots: [ P1, P2 ], state: 'hover' },
};

const el = ( key, parentKey, depth, extra = {} ) => ( { key, parentKey, depth, tag: 'button', attrs: {}, words: '', allText: '', box: { 1440: { x: 0, y: 0, w: 10, h: 10 } }, visible: { 1440: true }, ...extra } );
function model( pressed = [ true, false, false ], aria = 'aria-pressed' ) {
	return inventoryModel( { elements: [
		el( 'Root/1#0', null, 0, { tag: 'div' } ),
		el( 'Root/2#0', 'Root/1#0', 1, { tag: 'div' } ),
		...pressed.map( ( p, i ) => el( `Root/3#${ i }`, 'Root/2#0', 2, undefined === p ? {} : { aria: { [ aria ]: String( p ) } } ) ),
		...pressed.map( ( p, i ) => el( `Root/4#${ i }`, `Root/3#${ i }`, 3, { tag: 'span' } ) ),
	] } );
}
const finder = ( e ) => ( { tpl: e.key } );
const run = ( m, node, settings = SETTINGS, vocab = VOCAB ) => stateCopySlots( { nodes: [ { key: 'Root/2#0', node } ], m, finder, settings: () => settings, matchers: ariaStates( vocab ) } );

test( 'ariaStates and stateOf read the vocabulary\'s ARIA tokens: a value token needs that value, a bare one any value but false', () => {
	const ms = ariaStates( VOCAB );
	assert.deepEqual( ms.map( ( x ) => x.attr ), [ 'aria-pressed', 'aria-current', 'aria-expanded' ] );
	assert.equal( stateOf( { aria: { 'aria-pressed': 'true' } }, ms ), 'current' );
	assert.equal( stateOf( { aria: { 'aria-pressed': 'false' } }, ms ), null );
	assert.equal( stateOf( { aria: { 'aria-pressed': 'mixed' } }, ms ), null, 'a value token needs its own value' );
	assert.equal( stateOf( { aria: { 'aria-current': 'page' } }, ms ), 'current' );
	assert.equal( stateOf( { aria: { 'aria-current': 'false' } }, ms ), null );
	assert.equal( stateOf( { attrs: {} }, ms ), null );
} );

test( 'MUST FAIL: the picked first copy is read in its state at the record\'s other slot; a copy in no state is the resting read', () => {
	const node = { name: 'x/picker', draftSlots: { [ P1 ]: { tpl: 'Root/3#0' } } };
	const r = run( model( [ true, false, false ] ), node );
	assert.deepEqual( node.draftSlots, { [ P1 ]: { tpl: 'Root/3#1' }, [ P2 ]: { tpl: 'Root/3#0' } } );
	assert.deepEqual( node.draftSlotStates, { [ P2 ]: 'current' } );
	assert.deepEqual( Object.keys( node.draftSlots ), [ P1, P2 ], 'the resting read is listed first, so it owns a setting both reads reach' );
	assert.equal( r.changed[ 0 ].key, 'Root/2#0' );
} );

test( 'MUST FAIL: a part inside the control (its label) takes the state of its copy of the control', () => {
	const L1 = `${ P1 } > .x__label`;
	const L2 = `${ P2 } > .x__label`;
	const node = { name: 'x/picker', draftSlots: { [ L1 ]: { tpl: 'Root/4#0' } } };
	run( model( [ true, false, false ] ), node, { labelSelected: { slot: L1, slots: [ L1, L2 ], state: 'current' } } );
	assert.deepEqual( node.draftSlots, { [ L1 ]: { tpl: 'Root/4#1' }, [ L2 ]: { tpl: 'Root/4#0' } } );
	assert.deepEqual( node.draftSlotStates, { [ L2 ]: 'current' } );
} );

test( 'MUST FAIL: a picked copy later in the row is read in its state, and the resting read stays where it was', () => {
	const node = { name: 'x/picker', draftSlots: { [ P1 ]: { tpl: 'Root/3#0' } } };
	run( model( [ false, true, false ] ), node );
	assert.deepEqual( node.draftSlots, { [ P1 ]: { tpl: 'Root/3#0' }, [ P2 ]: { tpl: 'Root/3#1' } } );
	assert.deepEqual( node.draftSlotStates, { [ P2 ]: 'current' } );
} );

test( 'negative controls: copies that agree, an inventory with no ARIA record, every copy picked, a node another rule gave state slots, one copy', () => {
	for ( const pressed of [ [ false, false, false ], [ undefined, undefined, undefined ], [ true, true, true ] ] ) {
		const node = { name: 'x/picker', draftSlots: { [ P1 ]: { tpl: 'Root/3#0' } } };
		assert.deepEqual( run( model( pressed ), node ).changed, [], JSON.stringify( pressed ) );
		assert.deepEqual( node.draftSlots, { [ P1 ]: { tpl: 'Root/3#0' } } );
		assert.equal( node.draftSlotStates, undefined );
	}
	const held = { name: 'x/slider', draftSlots: { [ P1 ]: { tpl: 'Root/3#0' } }, draftSlotStates: { [ P2 ]: 'current' } };
	assert.deepEqual( run( model( [ true, false, false ] ), held ).changed, [] );
	assert.deepEqual( held.draftSlots, { [ P1 ]: { tpl: 'Root/3#0' } } );
	const one = { name: 'x/picker', draftSlots: { [ P1 ]: { tpl: 'Root/3#0' } } };
	assert.deepEqual( run( model( [ true ] ), one ).changed, [] );
	const vocabless = { name: 'x/picker', draftSlots: { [ P1 ]: { tpl: 'Root/3#0' } } };
	assert.deepEqual( run( model( [ true, false ] ), vocabless, SETTINGS, [] ).changed, [] );
} );

test( 'negative control: a block with no setting of the state at another slot keeps the resting read alone and says so', () => {
	const node = { name: 'x/picker', draftSlots: { [ P1 ]: { tpl: 'Root/3#0' } } };
	const r = run( model( [ true, false, false ] ), node, { pillShadow: SETTINGS.pillShadow, pillHoverShadow: SETTINGS.pillHoverShadow } );
	assert.deepEqual( node.draftSlots, { [ P1 ]: { tpl: 'Root/3#1' } } );
	assert.equal( node.draftSlotStates, undefined );
	assert.match( r.notes[ 0 ].note, /Root\/3#0 is drawn current and the record measures no current setting at another slot/ );
} );

test( 'negative control: an expanded copy is the open state, never the picked one; copies in two states are read at rest only', () => {
	const open = { name: 'x/picker', draftSlots: { [ P1 ]: { tpl: 'Root/3#0' } } };
	run( model( [ true, false ], 'aria-expanded' ), open );
	assert.deepEqual( open.draftSlots, { [ P1 ]: { tpl: 'Root/3#1' } }, 'no setting measures the open state, so only the resting read moves' );
	const m = inventoryModel( { elements: [
		el( 'Root/1#0', null, 0 ), el( 'Root/2#0', 'Root/1#0', 1 ),
		el( 'Root/3#0', 'Root/2#0', 2, { aria: { 'aria-pressed': 'true' } } ), el( 'Root/3#1', 'Root/2#0', 2, { aria: { 'aria-expanded': 'true' } } ), el( 'Root/3#2', 'Root/2#0', 2 ),
	] } );
	const two = { name: 'x/picker', draftSlots: { [ P1 ]: { tpl: 'Root/3#0' } } };
	const r = run( m, two );
	assert.deepEqual( two.draftSlots, { [ P1 ]: { tpl: 'Root/3#0' } } );
	assert.match( r.notes[ 0 ].note, /in current and open/ );
} );

test( 'MUST FAIL (framework DB): the states vocabulary makes aria-pressed, aria-selected, aria-checked and aria-current the current state, and the option picker picked settings are of that state', () => {
	const db = openDb();
	const ms = ariaStates( statesVocabulary( db ).rows );
	for ( const [ attr, value ] of [ [ 'aria-pressed', 'true' ], [ 'aria-selected', 'true' ], [ 'aria-checked', 'true' ], [ 'aria-current', 'page' ] ] ) {
		assert.equal( stateOf( { aria: { [ attr ]: value } }, ms ), 'current', attr );
	}
	assert.equal( stateOf( { aria: { 'aria-pressed': 'false' } }, ms ), null );
	const picked = db.prepare( "SELECT DISTINCT css_state FROM block_attributes WHERE block_slug = 'sgs/option-picker' AND attr_name LIKE 'pillSelected%'" ).all().map( ( r ) => r.css_state );
	assert.deepEqual( picked, [ 'current' ] );
	const node = { name: 'sgs/option-picker', draftSlots: { [ P1 ]: { tpl: 'Root/3#0' } } };
	stateCopySlots( { nodes: [ { key: 'Root/2#0', node } ], m: model( [ true, false, false ] ), finder, settings: () => SETTINGS, matchers: ms } );
	assert.deepEqual( node.draftSlotStates, { [ P2 ]: 'current' } );
} );

// ---- a draft that marks the picked or current copy by its own logic, not ARIA (IN-183, IN-118, IN-210, IN-206) ----
// A chip row whose template binds its style (`style="background:{{ p.bg }}"`) and whose code picked one chip: the rendered styles differ.
const SNIP = '<button type="button" sc-camel-on-click="{{ p.onClick }}" style="background:{{ p.bg }};color:{{ p.fg }}" data-dc-tpl="3">{{ p.label }}</button>';
const PICKED = 'background: rgb(44, 62, 80); color: rgb(255, 255, 255);';
const PLAIN = 'background: rgb(255, 255, 255); color: rgb(44, 62, 80);';
function logicModel( styles, extra = () => ( {} ) ) {
	return inventoryModel( { elements: [
		el( 'Root/1#0', null, 0, { tag: 'div' } ),
		el( 'Root/2#0', 'Root/1#0', 1, { tag: 'div' } ),
		...styles.map( ( st, i ) => el( `Root/3#${ i }`, 'Root/2#0', 2, { attrs: { style: st }, snippet: SNIP, ...extra( i ) } ) ),
		...styles.map( ( st, i ) => el( `Root/4#${ i }`, `Root/3#${ i }`, 3, { tag: 'span' } ) ),
	] } );
}

test( 'MUST FAIL: the chip the draft\'s code picked (one copy alone in a bound style) is the current state, and the resting read is a copy in no state', () => {
	const m = logicModel( [ PICKED, PLAIN, PLAIN ] );
	assert.deepEqual( [ ...oddCopies( m ) ], [ 'Root/3#0' ] );
	const node = { name: 'x/picker', draftSlots: { [ P1 ]: { tpl: 'Root/3#0' } } };
	run( m, node );
	assert.deepEqual( node.draftSlots, { [ P1 ]: { tpl: 'Root/3#1' }, [ P2 ]: { tpl: 'Root/3#0' } } );
	assert.deepEqual( node.draftSlotStates, { [ P2 ]: 'current' } );
} );

test( 'MUST FAIL: the picked chip later in the row is found too, and a part inside it takes its chip\'s state', () => {
	const m = logicModel( [ PLAIN, PLAIN, PICKED, PLAIN ] );
	assert.deepEqual( [ ...oddCopies( m ) ], [ 'Root/3#2' ] );
	const L1 = `${ P1 } > .x__label`;
	const L2 = `${ P2 } > .x__label`;
	const node = { name: 'x/picker', draftSlots: { [ L1 ]: { tpl: 'Root/4#2' } } };
	run( m, node, { labelSelected: { slot: L1, slots: [ L1, L2 ], state: 'current' } } );
	assert.deepEqual( node.draftSlots, { [ L1 ]: { tpl: 'Root/4#0' }, [ L2 ]: { tpl: 'Root/4#2' } } );
} );

test( 'negative controls: two copies, a spread of looks, a template that binds no style, unpressable copies and a vocabulary with no current state pick nothing', () => {
	assert.equal( oddCopies( logicModel( [ PICKED, PLAIN ] ) ).size, 0, 'two copies tell no copy from another' );
	assert.equal( oddCopies( logicModel( [ PICKED, PLAIN, 'background: red;' ] ) ).size, 0, 'three looks' );
	assert.equal( oddCopies( logicModel( [ PICKED, PICKED, PLAIN, PLAIN ] ) ).size, 0, 'two and two' );
	assert.equal( oddCopies( logicModel( [ PICKED, PLAIN, PLAIN ], () => ( { snippet: '<button style="background:#fff" data-dc-tpl="3">x</button>' } ) ) ).size, 0, 'the style is the template\'s own' );
	assert.equal( oddCopies( logicModel( [ PICKED, PLAIN, PLAIN ], () => ( { tag: 'div', snippet: '<div style="background:{{ p.bg }}" data-dc-tpl="3"></div>' } ) ) ).size, 0, 'a card is not pressed' );
	const node = { name: 'x/picker', draftSlots: { [ P1 ]: { tpl: 'Root/3#0' } } };
	assert.deepEqual( run( logicModel( [ PICKED, PLAIN, PLAIN ] ), node, SETTINGS, [ VOCAB[ 2 ] ] ).changed, [], 'a vocabulary naming only the open state' );
	assert.deepEqual( node.draftSlots, { [ P1 ]: { tpl: 'Root/3#0' } } );
} );

test( 'MUST FAIL: a nav item the draft marks current by an item.current sc-if (the revealed underline sits in that copy only) is the current copy', () => {
	// The item template Root/3 reveals Root/5 (the underline) in the current item's copy only.
	const m = inventoryModel( { elements: [
		el( 'Root/1#0', null, 0, { tag: 'div' } ), el( 'Root/2#0', 'Root/1#0', 1, { tag: 'nav' } ),
		...[ 0, 1, 2 ].map( ( i ) => el( `Root/3#${ i }`, 'Root/2#0', 2 ) ),
		el( 'Root/5#0', 'Root/3#0', 3, { tag: 'span' } ),
	] } );
	const tpl = { 'Root/3#0': 'Home/3', 'Root/3#1': 'Home/3', 'Root/3#2': 'Home/3', 'Root/5#0': 'Home/5' };
	const keys = currentCopies( { m, groups: [ { itemKey: 'Home/3', markKey: 'Home/5' } ], templateOf: ( x ) => tpl[ x.key ] ?? null } );
	assert.deepEqual( [ ...keys ], [ 'Root/3#0' ] );
	const node = { name: 'x/picker', draftSlots: { [ P1 ]: { tpl: 'Root/3#0' } } };
	stateCopySlots( { nodes: [ { key: 'Root/2#0', node } ], m, finder, settings: () => SETTINGS, matchers: ariaStates( VOCAB ), currentKeys: keys } );
	assert.deepEqual( node.draftSlots, { [ P1 ]: { tpl: 'Root/3#1' }, [ P2 ]: { tpl: 'Root/3#0' } } );
	assert.deepEqual( node.draftSlotStates, { [ P2 ]: 'current' } );
	assert.equal( currentCopies( { m, groups: [ { itemKey: 'Home/3', markKey: null } ], templateOf: ( x ) => ( 'Root/5#0' === x.key ? null : tpl[ x.key ] ?? null ) } ).size, 0, 'a condition revealing no element marks no copy' );
} );

test( 'MUST FAIL: where both copies are already read, the slot the state setting was measured at takes the state read and the other stays at rest', () => {
	const node = { name: 'x/picker', draftSlots: { [ P1 ]: { tpl: 'Root/3#0' }, [ P2 ]: { tpl: 'Root/3#0' } } };
	const r = run( model( [ true, false ] ), node );
	assert.deepEqual( node.draftSlots, { [ P2 ]: { tpl: 'Root/3#1' }, [ P1 ]: { tpl: 'Root/3#0' } } );
	assert.deepEqual( node.draftSlotStates, { [ P1 ]: 'current' } );
	assert.deepEqual( Object.keys( node.draftSlots ), [ P2, P1 ], 'the resting read is listed first' );
	assert.deepEqual( r.notes, [] );
} );

test( 'a row whose other slot is read from another element keeps both reads at rest', () => {
	const node = { name: 'x/picker', draftSlots: { [ P1 ]: { tpl: 'Root/3#0' }, [ P2 ]: { tpl: 'Root/2#0' } } };
	run( model( [ true, false ] ), node );
	assert.equal( node.draftSlotStates, undefined );
} );

test( 'MUST FAIL: a state setting measured on a pseudo layer takes no read of its own; the state is read at the copy\'s slot', () => {
	const node = { name: 'x/picker', draftSlots: { [ P1 ]: { tpl: 'Root/3#0' }, [ P2 ]: { tpl: 'Root/3#0' } } };
	run( model( [ true, false ] ), node, { lineSelected: { slot: '.x__options::after', slots: [ '.x__options::after', P1, P2 ], state: 'current' }, ...SETTINGS } );
	assert.deepEqual( node.draftSlotStates, { [ P1 ]: 'current' } );
} );
