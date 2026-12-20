// A SETTING written on a part passes its value to the text parts inside it, as a Custom CSS rule on the part does
// (lib/fill-inherit-pin.mjs::settingPins). Mama's drawer menu: the row link's font family (`itemFontFamily`, "Young Serif") is written
// from the first row; the badge inside each row is Karla in the draft and has no setting for a font family, but Fill had judged it
// "equal" to the font the block's root shows before the link's setting existed, so the clone drew the badge in the link's font.
import test from 'node:test';
import assert from 'node:assert/strict';
import { settingPins } from '../lib/fill-inherit-pin.mjs';
import { residualCssWrites } from '../lib/fill-residual-css.mjs';
import { db, snapshot, W } from './fixtures/fix-pipeline-world.mjs';

const BLOCK = 'sgs/nav-drawer-menu';
const LINK = ( n ) => `.sgs-nav-drawer-menu__bar > .sgs-nav-drawer-menu__item:nth-of-type(${ n }) > .sgs-nav-drawer-menu__link`;
const BADGE = ( n ) => `${ LINK( n ) } > .sgs-nav-drawer-menu__badge`;
const ARROW = ( n ) => `${ LINK( n ) } > .sgs-nav-drawer-menu__trailing-icon`;
const HEADING = '"Young Serif", serif';
const BODY = 'Karla';
const GENERIC = '.sgs-nav-drawer-menu__bar > .sgs-nav-drawer-menu__item > .sgs-nav-drawer-menu__link';

// Two rows, each a link (font family written by a setting on the link) holding a badge and a typed arrow.
function world( { badge = BODY, arrowWords = '→', badgeWords = '3 for £5', writes = null } = {} ) {
	const flat = [ { name: BLOCK, attributes: { itemFontFamily: 'heading' }, ref: 'n0' } ];
	const slots = [ '', LINK( 1 ), BADGE( 1 ), ARROW( 1 ), LINK( 2 ), BADGE( 2 ) ];
	const targets = slots.map( ( slot ) => ( { id: `0:${ slot }`, index: 0, slot, finder: slot || 'root' } ) );
	const nodes = [ { index: 0, name: BLOCK, parent: null, node: flat[ 0 ], children: [], targets } ];
	const read = ( slot ) => {
		const link = slot.includes( '__link' ) && ! /badge|trailing/.test( slot );
		const words = /badge/.test( slot ) ? badgeWords : /trailing/.test( slot ) ? arrowWords : link ? 'Taster Trio' : '';
		return { rect: { x: 0, y: 0, w: 100, h: 20 }, words, styles: { 'font-family': /badge|trailing/.test( slot ) ? badge : HEADING }, layoutDisplay: 'flex' };
	};
	const at = Object.fromEntries( targets.map( ( t ) => [ t.id, read( t.slot ) ] ) );
	const cal = { settings: { itemFontFamily: { slots: [ GENERIC ], properties: [ 'font-family' ], property: 'font-family' } }, elements: {} };
	const wrote = writes ?? [ { index: 0, node: 'n0', slot: LINK( 1 ), prop: 'font-family', attr: 'itemFontFamily', how: 'single' } ];
	return { flat, nodes, reads: { widths: Object.fromEntries( W.map( ( w ) => [ w, at ] ) ), sweep: {} }, calFor: () => cal, writes: wrote, refOf: ( n ) => n.ref };
}
const pins = ( w ) => settingPins( { writes: w.writes, nodes: w.nodes, flat: w.flat, reads: w.reads, calFor: w.calFor } ).flatMap( ( x ) => x.pins );

test( 'MUST FAIL: a badge the draft sets in another font than the written link gets a pin, on every row', () => {
	const found = pins( world() );
	assert.deepEqual( found.map( ( p ) => p.target.slot ).filter( ( s ) => /badge/.test( s ) ).sort(), [ BADGE( 1 ), BADGE( 2 ) ] );
	assert.ok( found.every( ( p ) => 'font-family' === p.row.property && p.pin ) );
	assert.match( found[ 0 ].row.value, /Karla/ );
} );

test( 'a part drawn in the very font the link shows needs no pin', () => {
	assert.deepEqual( pins( world( { badge: HEADING } ) ), [] );
} );

test( 'a part that holds symbols only (an arrow typed in a circle) is no pin', () => {
	const found = pins( world( { arrowWords: '→' } ) );
	assert.ok( ! found.some( ( p ) => /trailing/.test( p.target.slot ) ), JSON.stringify( found.map( ( p ) => p.target.slot ) ) );
} );

test( 'a property that does not inherit, or a write not at rest, passes nothing on', () => {
	const w = world();
	assert.deepEqual( pins( { ...w, writes: [ { ...w.writes[ 0 ], prop: 'padding-left' } ] } ), [] );
	assert.deepEqual( pins( { ...w, writes: [ { ...w.writes[ 0 ], state: 'hover' } ] } ), [] );
	assert.deepEqual( pins( { ...w, writes: [ { ...w.writes[ 0 ], how: 'residual-css' } ] } ), [] );
	assert.deepEqual( pins( { ...w, writes: [ { ...w.writes[ 0 ], supersededBy: 7 } ] } ), [], 'a write another replaced (the words inside the link took its place) passes nothing on' );
	const first = { ...w.writes[ 0 ], widths: [ 375 ], after: 'one' };
	const later = { ...first, slot: 'later', after: 'other' };
	assert.deepEqual( pins( { ...w, writes: [ first, later ] } ), [], 'a later write of the same setting for the same width replaces this one' );
	assert.notDeepEqual( pins( { ...w, writes: [ first, { ...later, widths: [ 9999 ] } ] } ), [], 'a later write for another width leaves it standing' );
} );

test( 'a write on the block root passes nothing on (the root\'s own judging already covers its parts)', () => {
	const w = world();
	const root = { settings: { itemFontFamily: { slots: [ '' ], properties: [ 'font-family' ], property: 'font-family' } }, elements: {} };
	assert.deepEqual( pins( { ...w, calFor: () => root, writes: [ { ...w.writes[ 0 ], slot: '' } ] } ), [] );
} );

test( 'the residual pass writes the pin as a rule reaching every badge, with no unmapped row behind it', () => {
	const w = world();
	const out = residualCssWrites( { nodes: w.nodes, flat: w.flat, refOf: w.refOf, reads: w.reads, db, unmapped: [], writes: w.writes, calFor: w.calFor, snapshot, scope: 'fix', date: '2026-12-20' } );
	const css = w.flat[ 0 ].attributes.sgsCustomCss ?? '';
	// One rule on every badge: the draft draws both alike (lib/fill-loop-copy.mjs::alikeSlot), so it is the part's class, never a sample row's position.
	const every = ( slot ) => out.rules.some( ( r ) => r.part === slot || r.part === slot.replace( /:nth-of-type\(\d+\)/g, '' ) );
	assert.ok( every( BADGE( 1 ) ) && every( BADGE( 2 ) ), `rules: ${ JSON.stringify( out.rules.map( ( r ) => r.part ) ) } ${ JSON.stringify( out.refused ) }` );
	assert.match( css, /font-family: [^;]*(Karla|body)/ );
} );
