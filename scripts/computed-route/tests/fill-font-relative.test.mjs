// A calibrated default stated in the element's font size (a button's icon drawn `width: 1em`) is no baseline on a node whose
// text is another size (lib/fill-font-relative.mjs, lib/equal-context.mjs kind `font-size`). MUST FAIL: the draft's 15px icon
// judged equal to the 15px recorded at 15px text, then Fill's 16px text painting it 16px.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fontBasis, restoresDefault } from '../lib/fill-font-relative.mjs';
import { baselineFn } from '../lib/fill-resolve-state.mjs';
import { contextDiffs } from '../lib/equal-context.mjs';
import { apply } from '../lib/fill-resolve-element.mjs';
import { stepRungWrites } from '../lib/fill-step-rungs.mjs';
import { openDb } from '../lib/db.mjs';

const DB = openDb();

const ICON = '.sgs-button__icon > svg';
const WIDTHS = [ 375, 768, 1440 ];
const at = ( paint ) => Object.fromEntries( WIDTHS.map( ( w ) => [ w, { _parentDisplay: 'flex', _position: 'static', ...paint } ] ) );
const cal = ( svg = '15px', part = {} ) => ( { block: 'sgs/button', elements: { '': at( { _fs: '15px', width: 'auto', 'padding-top': '12px' } ), [ ICON ]: at( { width: svg, ...part } ) }, settings: {}, discovered: {} } );
const basis = ( block, c, slot, value, rules ) => fontBasis( { block, cal: c, slot, prop: 'width', width: 1440, value, rules } );
const rules = ( selector, body ) => [ { selectors: [ selector ], body } ];

test( 'fontBasis: a length the block\'s stylesheet states in the font size, at the size it was recorded at', () => {
	assert.equal( basis( 'sgs/button', cal(), ICON, '15px' ), 15, 'the button\'s own stylesheet states 1em' );
	// Any block and part, not a rule for buttons.
	assert.equal( basis( 'sgs/other', cal( '30px' ), ICON, '30px', rules( '.sgs-button__icon svg', 'width: 2em;' ) ), 15 );
	assert.equal( basis( 'sgs/other', cal( '20px' ), ICON, '20px', rules( '.sgs-button__icon svg', 'width: calc(1em + 5px);' ) ), 15 );
} );

test( 'fontBasis: a px default, an em rule another rule overrides, and a part the rule does not reach are not in the font size', () => {
	assert.equal( basis( 'sgs/other', cal(), ICON, '15px', rules( '.sgs-button__icon svg', 'width: 15px;' ) ), undefined );
	assert.equal( basis( 'sgs/other', cal( '22px' ), ICON, '22px', rules( '.sgs-button__icon svg', 'width: 1em;' ) ), undefined );
	assert.equal( basis( 'sgs/other', cal(), ICON, '15px', rules( '.sgs-button__label', 'width: 1em;' ) ), undefined );
} );

// The icon's baseline on one button whose text reads `textPx` (the draft element's size, which Fill writes on the root).
function baseline( textPx, { shown = null, c = cal() } = {} ) {
	const rec = { index: 0, parent: null, name: 'sgs/button', targets: [ { id: '0:1', slot: ICON } ] };
	const read = { styles: { display: 'block' }, position: 'static', pseudo: {} };
	const st = {
		db: null, nodes: [ rec ], flat: [ { name: 'sgs/button', attributes: {} } ], calFor: () => c,
		reads: { widths: Object.fromEntries( WIDTHS.map( ( w ) => [ w, { '0:1': read } ] ) ), declared: {} },
		shown: new Map( shown ? [ [ '0|font-size', Object.fromEntries( WIDTHS.map( ( w ) => [ w, shown ] ) ) ] ] : [] ),
		cloneDisplay: new Map(), page: () => ( { own: () => false, value: () => undefined } ),
	};
	return baselineFn( st, rec, c, 'width', () => textPx )( ICON, 1440 );
}

test( 'MUST FAIL before the fix: the recorded icon width is no baseline on a button whose text is another size', () => {
	assert.equal( baseline( 16 ), undefined, 'the draft\'s text is 16px, so the icon is not 15px' );
	assert.equal( baseline( 15, { shown: '16px' } ), undefined, 'the clone\'s root text decides over the draft element\'s own' );
} );

test( 'a button at the recorded size, and a px default at any size, keep the recorded baseline', () => {
	assert.equal( baseline( 15 ), '15px' );
	assert.equal( baseline( 16, { shown: '15px' } ), '15px' );
	const px = cal( '18px' );
	assert.equal( baseline( 16, { c: px } ), '18px', 'the stylesheet states 1em, the record reads 18px: another rule drew it' );
} );

test( 'a setting the node holds paints instead of the default, so the font size is no difference of its own', () => {
	const measured = { fontPx: 15 };
	assert.deepEqual( contextDiffs( 'width', ICON, measured, { fontPx: 16 } ).map( ( d ) => d.kind ), [ 'font-size' ] );
	assert.deepEqual( contextDiffs( 'width', ICON, measured, { fontPx: 16, held: [ { attr: 'iconSize', value: '18px' } ] } ).map( ( d ) => d.kind ), [ 'held-setting' ] );
} );

test( 'restoresDefault: only a write showing the default the font size took, at every width it answers', () => {
	const taken = () => '15px';
	assert.equal( restoresDefault( { 375: '15px', 1440: '15px' }, [ '375', '1440' ], taken ), true );
	assert.equal( restoresDefault( { 375: '15px', 1440: '20px' }, [ '375', '1440' ], taken ), false );
	assert.equal( restoresDefault( { 1440: '15px' }, [ '1440' ], () => undefined ), false );
	assert.equal( restoresDefault( {}, [], taken ), false );
} );

test( 'MUST FAIL before the fix: a write that only restores the default gets no step-ladder rule between the tiers', () => {
	// The draft's icon is squeezed to 13.25px below 336px, a width no default was judged at.
	const sweep = Array.from( { length: 101 }, ( _, i ) => ( { width: 320 + i * 16, value: 320 + i * 16 < 336 ? '13.25px' : '15px' } ) );
	const ladder = ( write ) => {
		const flat = [ { name: 'sgs/button', attributes: {} } ];
		const nodes = [ { index: 0, name: 'sgs/button', children: [], targets: [ { id: '0:1', slot: ICON } ] } ];
		const tier = { '0:1': { styles: { width: '15px' }, rect: { w: 15, h: 15 } } };
		const reads = { sweep: { '0:1': { width: sweep } }, widths: { 375: tier, 768: tier, 1440: tier } };
		return stepRungWrites( { db: DB, nodes, flat, refOf: () => 'n0', reads, writes: [ { node: 'n0', slot: ICON, prop: 'width', attr: 'iconSize', how: 'tiers', after: { desktop: '15px' }, ...write } ], scope: 'about', entries: [], date: '2026-12-23' } ).writes.length;
	};
	assert.ok( ladder( {} ) > 0, 'a draft value written as usual keeps its rule' );
	assert.equal( ladder( { restores: true } ), 0 );
} );

test( 'apply records that a write restores a default', () => {
	const db = { prepare: () => ( { all: () => [], get: () => undefined } ) };
	const st = { db, flat: [ { name: 'sgs/button', attributes: {} } ], out: { writes: [], settled: [], unmapped: [] }, calFor: () => cal(), nodes: [ { index: 0, name: 'sgs/button' } ] };
	const res = { writes: [ { attr: 'iconSize', value: { desktop: '15px' } } ], included: { 1440: '15px' }, how: 'tiers', restores: true };
	apply( st, st.nodes[ 0 ], 'n0', { slot: ICON }, 'width', res, ICON );
	assert.equal( st.out.writes[ 0 ].restores, true );
} );
