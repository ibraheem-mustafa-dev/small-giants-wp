// Fix card R034: a container's second gap axis goes to the leftover-CSS pass instead of being dropped. sgs/container has ONE `gap` setting for
// both axes. Mama's middle footer grid draws column-gap 20px and row-gap 32px at 375 (two columns, two rows): Fill wrote the column gap into
// `gap` and refused the row gap as "conflict: gap already holds column-gap ... (one setting, two gaps)", a row that stayed unmapped and never
// reached the Custom CSS pass, so the 12px was dropped (MM-032). The second axis is now a scoped `row-gap` rule over the widths where the setting's
// value differs from it. Run as fill.mjs runs it: lib/fill-resolve.mjs::fillTree, then lib/fill-residual-css.mjs::residualCssWrites on its
// unmapped rows (the pass that writes Custom CSS), with the real framework database and a synthetic calibration with separate column and row gaps.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { residualCssWrites } from '../lib/fill-residual-css.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const ALL = [ 375, 768, 1024, 1440, 1920 ];
const setting = ( slot ) => ( { slot, slots: [ slot ], property: 'gap', state: null, forms: [], transform: null, reachedAt: THREE, effects: [], tiers: [ [] ], variants: [ 0 ] } );
const calOf = ( gapSlot = '' ) => ( {
	block: 'sgs/container',
	elements: Object.fromEntries( [ '', gapSlot ].map( ( s ) => [ s, Object.fromEntries( THREE.map( ( w ) => [ w, { display: 'grid', 'row-gap': 'normal', 'column-gap': 'normal' } ] ) ) ] ) ),
	settings: { gap: setting( gapSlot ) },
	discovered: {},
} );
const snapshot = { palette: [], spacing: [], fontSizes: [], fontFamilies: [] };
// The draft grid: two columns and two rows at every width, a column gap `col` and a row gap `row` per width.
const snap = ( col, row, w ) => ( { styles: { display: 'grid', 'grid-template-columns': '150px 150px', 'grid-template-rows': '100px 100px', 'row-gap': row[ w ], 'column-gap': col[ w ] }, pseudo: {}, rect: { x: 0, y: 0, w: 300, h: 240 }, inFlow: true, words: '', href: null, layoutDisplay: 'grid', layoutChildren: 4, el: '0.2' } );
const at = ( a, b, c ) => ( { 375: a, 768: b, 1024: b, 1440: c, 1920: c } );

function run( { col, row, cal = calOf() } ) {
	const skeleton = [ { name: 'sgs/container', draftRef: 'grid', attributes: {}, innerBlocks: [] } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'ga' );
	const widths = Object.fromEntries( ALL.map( ( w ) => [ w, { '0:': snap( col, row, w ) } ] ) );
	const reads = { widths, declared: Object.fromEntries( ALL.map( ( w ) => [ w, {} ] ) ), sweep: {}, origin: 'http://127.0.0.1:1' };
	const out = fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: () => cal, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	const refOf = ( n ) => n.ref ?? n.attributes?.className ?? 'ga-0';
	const residual = residualCssWrites( { nodes, flat: [ tree[ 0 ] ], refOf, reads, db, unmapped: out.unmapped, calFor: () => cal, snapshot, scope: 'fix', date: '2026-12-12' } );
	return { attrs: tree[ 0 ].attributes, out, residual, css: String( tree[ 0 ].attributes.sgsCustomCss ?? '' ) };
}
const conflict = ( list ) => list.find( ( u ) => /one setting, two gaps/.test( u.reason ?? '' ) );
const gapAt = ( attrs, d ) => attrs.gap?.[ d ];

// ---- the rule ------------------------------------------------------------------------------------------------------------------------
test( 'the row gap the shared gap setting cannot hold at 375 (20px against 32px) is a scoped row-gap rule at 375, not an unmapped conflict', () => {
	const r = run( { col: at( '20px', '32px', '48px' ), row: at( '32px', '32px', '48px' ) } );
	assert.equal( conflict( r.residual.unmapped ), undefined, `the row gap stays an unmapped conflict row: ${ conflict( r.residual.unmapped )?.reason }` );
	assert.match( r.css, /row-gap:\s*32px/, `custom css: ${ r.css }` );
	assert.match( r.css, /max-width:\s*767/, `the rule is scoped to the phone range: ${ r.css }` );
	assert.doesNotMatch( r.css, /row-gap:\s*48px/, `no rule where the setting already holds the row gap: ${ r.css }` );
	assert.doesNotMatch( r.css, /column-gap/, `the column gap stays in the setting: ${ r.css }` );
} );

test( 'the shared setting keeps the column gap at every width', () => {
	const r = run( { col: at( '20px', '32px', '48px' ), row: at( '32px', '32px', '48px' ) } );
	assert.deepEqual( [ gapAt( r.attrs, 'mobile' ), gapAt( r.attrs, 'tablet' ), gapAt( r.attrs, 'desktop' ) ], [ '20px', '32px', '48px' ], `gap: ${ JSON.stringify( r.attrs.gap ) }` );
} );

test( 'a row gap that differs at the desktop width only is a rule over the desktop range only', () => {
	const r = run( { col: at( '16px', '16px', '40px' ), row: at( '16px', '16px', '24px' ) } );
	assert.match( r.css, /row-gap:\s*24px/, `custom css: ${ r.css }` );
	assert.doesNotMatch( r.css, /row-gap:\s*16px/, `custom css: ${ r.css }` );
	assert.match( r.css, /min-width/, `the rule is scoped to the wide range: ${ r.css }` );
} );

test( 'a row gap that differs at every width is one rule at every width', () => {
	const r = run( { col: at( '10px', '12px', '14px' ), row: at( '20px', '24px', '28px' ) } );
	for ( const v of [ '20px', '24px', '28px' ] ) {
		assert.match( r.css, new RegExp( `row-gap:\\s*${ v }` ), `custom css: ${ r.css }` );
	}
} );

test( 'the rule is written on the element the gap setting paints (its inner band), not the wrapper the draft element reads as', () => {
	const r = run( { col: at( '20px', '32px', '48px' ), row: at( '32px', '32px', '48px' ), cal: calOf( '.sgs-container__inner' ) } );
	assert.match( r.css, /\.sgs-container__inner\s*\{[^}]*row-gap:\s*32px/, `custom css: ${ r.css }` );
} );

// ---- controls: nothing is written where the two gaps agree, or the setting already holds the other -------------------------------------
test( 'control: equal row and column gaps at every width write one gap and no Custom CSS', () => {
	const r = run( { col: at( '20px', '32px', '48px' ), row: at( '20px', '32px', '48px' ) } );
	assert.doesNotMatch( r.css, /(row|column)-gap/, `custom css: ${ r.css }` );
	assert.deepEqual( [ gapAt( r.attrs, 'mobile' ), gapAt( r.attrs, 'desktop' ) ], [ '20px', '48px' ] );
} );

// ---- the three clients' real conflict rows (their Fill reports' unmapped "one setting, two gaps" rows) ---------------------------------
// Mama's product page container (cr-ref-product-23): column gap 10px at every width, row gap 10px, 0px, 10px at 375, 768 and 1440.
// Indus's why-independents-still-matter container (-28): column gap 40px, row gap 20px at every width.
// Eye Care's product container (cr-ref-product-93): column gap 18px, row gap 4px at every width.
const flat = ( v ) => at( v, v, v );
test( 'real (Mama\'s product container): the row gap is a rule only at 768, where it is 0px and the setting holds 10px', () => {
	const r = run( { col: flat( '10px' ), row: at( '10px', '0px', '10px' ) } );
	assert.match( r.css, /row-gap:\s*0px/, `custom css: ${ r.css }` );
	assert.doesNotMatch( r.css, /row-gap:\s*10px/, `custom css: ${ r.css }` );
	assert.equal( conflict( r.residual.unmapped ), undefined );
} );

test( 'real (Indus container): the row gap 20px is a rule at every width, the setting keeps the column gap 40px', () => {
	const r = run( { col: flat( '40px' ), row: flat( '20px' ) } );
	assert.match( r.css, /row-gap:\s*20px/, `custom css: ${ r.css }` );
	assert.deepEqual( r.attrs.gap, { desktop: '40px' }, `gap: ${ JSON.stringify( r.attrs.gap ) }` );
	assert.equal( conflict( r.residual.unmapped ), undefined );
} );

test( 'real (Eye Care container): the row gap 4px is a rule at every width, the setting keeps the column gap 18px', () => {
	const r = run( { col: flat( '18px' ), row: flat( '4px' ) } );
	assert.match( r.css, /row-gap:\s*4px/, `custom css: ${ r.css }` );
	assert.deepEqual( r.attrs.gap, { desktop: '18px' }, `gap: ${ JSON.stringify( r.attrs.gap ) }` );
	assert.equal( conflict( r.residual.unmapped ), undefined );
} );
