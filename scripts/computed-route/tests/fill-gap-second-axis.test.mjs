// A grid's row gap and column gap that differ are written to the container's one `gap` setting as "<row> <column>" (Spec 32: the setting takes the
// two-value form; sgs_container_gap_value passes it through). sgs/container has ONE `gap` setting for both axes. Mama's middle footer grid draws
// column-gap 20px and row-gap 32px at 375 (two columns, two rows): Fill wrote the column gap into `gap` and refused the row gap as "conflict: gap
// already holds column-gap ... (one setting, two gaps)", so the 12px was dropped (MM-032). The setting is re-resolved from both axes: "32px 20px"
// at 375, one length where the axes agree. No Custom CSS is written for it. Run as fill.mjs runs it: lib/fill-resolve.mjs::fillTree and then
// lib/fill-residual-css.mjs::residualCssWrites on its unmapped rows (the pass that writes Custom CSS), with the real framework database and a
// synthetic calibration with separate column and row gaps.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { pairedGap } from '../lib/fill-resolve-state.mjs';
import { residualCssWrites } from '../lib/fill-residual-css.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const ALL = [ 375, 768, 1024, 1440, 1920 ];
const setting = ( slot ) => ( { slot, slots: [ slot ], property: 'gap', state: null, forms: [], transform: null, reachedAt: THREE, effects: [], tiers: [ [] ], variants: [ 0 ] } );
const calOf = ( gapSlot = '', block = 'sgs/container' ) => ( {
	block,
	elements: Object.fromEntries( [ '', gapSlot ].map( ( s ) => [ s, Object.fromEntries( THREE.map( ( w ) => [ w, { display: 'grid', 'row-gap': 'normal', 'column-gap': 'normal' } ] ) ) ] ) ),
	settings: { gap: setting( gapSlot ) },
	discovered: {},
} );
const snapshot = { palette: [], spacing: [], fontSizes: [], fontFamilies: [] };
// The draft grid: two columns and two rows at every width, a column gap `col` and a row gap `row` per width.
const snap = ( col, row, w ) => ( { styles: { display: 'grid', 'grid-template-columns': '150px 150px', 'grid-template-rows': '100px 100px', 'row-gap': row[ w ], 'column-gap': col[ w ] }, pseudo: {}, rect: { x: 0, y: 0, w: 300, h: 240 }, inFlow: true, words: '', href: null, layoutDisplay: 'grid', layoutChildren: 4, el: '0.2' } );
const at = ( a, b, c ) => ( { 375: a, 768: b, 1024: b, 1440: c, 1920: c } );

function run( { col, row, block = 'sgs/container', cal = calOf( '', block ), declared = {} } ) {
	const skeleton = [ { name: block, draftRef: 'grid', attributes: {}, innerBlocks: [] } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'ga' );
	const widths = Object.fromEntries( ALL.map( ( w ) => [ w, { '0:': snap( col, row, w ) } ] ) );
	const reads = { widths, declared: Object.fromEntries( ALL.map( ( w ) => [ w, { '0:': declared } ] ) ), sweep: {}, origin: 'http://127.0.0.1:1' };
	const out = fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: () => cal, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	const refOf = ( n ) => n.ref ?? n.attributes?.className ?? 'ga-0';
	const residual = residualCssWrites( { nodes, flat: [ tree[ 0 ] ], refOf, reads, db, unmapped: out.unmapped, calFor: () => cal, snapshot, scope: 'fix', date: '2026-12-12' } );
	return { attrs: tree[ 0 ].attributes, out, residual, css: String( tree[ 0 ].attributes.sgsCustomCss ?? '' ) };
}
const conflict = ( list ) => list.find( ( u ) => /one setting, two gaps/.test( u.reason ?? '' ) );
const gapAt = ( attrs, d ) => attrs.gap?.[ d ];
const flat = ( v ) => at( v, v, v );

// ---- the rule ------------------------------------------------------------------------------------------------------------------------
test( 'Mama\'s middle footer: a row gap of 32px and a column gap of 20px at 375 is the two-value gap "32px 20px" there, and the one length where the axes agree', () => {
	const r = run( { col: at( '20px', '32px', '48px' ), row: at( '32px', '32px', '48px' ) } );
	assert.deepEqual( [ gapAt( r.attrs, 'mobile' ), gapAt( r.attrs, 'tablet' ), gapAt( r.attrs, 'desktop' ) ], [ '32px 20px', '32px', '48px' ], `gap: ${ JSON.stringify( r.attrs.gap ) }` );
	assert.equal( conflict( r.residual.unmapped ), undefined, `an unmapped conflict row is left: ${ conflict( r.residual.unmapped )?.reason }` );
	assert.doesNotMatch( r.css, /gap/, `no Custom CSS is written for the second axis: ${ r.css }` );
} );

test( 'the order the axes are read in does not change the value: the first value is always the row', () => {
	const r = run( { col: at( '20px', '20px', '20px' ), row: at( '32px', '32px', '32px' ) } );
	assert.equal( gapAt( r.attrs, 'desktop' ), '32px 20px', `gap: ${ JSON.stringify( r.attrs.gap ) }` );
} );

test( 'a row gap that differs at the desktop width only is a two-value gap there and the one length elsewhere', () => {
	const r = run( { col: at( '16px', '16px', '40px' ), row: at( '16px', '16px', '24px' ) } );
	assert.deepEqual( [ gapAt( r.attrs, 'tablet' ), gapAt( r.attrs, 'desktop' ) ], [ '16px', '24px 40px' ], `gap: ${ JSON.stringify( r.attrs.gap ) }` );
	assert.doesNotMatch( r.css, /gap/ );
} );

test( 'a row gap that differs at every width is a two-value gap at every width', () => {
	const r = run( { col: at( '10px', '12px', '14px' ), row: at( '20px', '24px', '28px' ) } );
	assert.deepEqual( [ gapAt( r.attrs, 'mobile' ), gapAt( r.attrs, 'tablet' ), gapAt( r.attrs, 'desktop' ) ], [ '20px 10px', '24px 12px', '28px 14px' ], `gap: ${ JSON.stringify( r.attrs.gap ) }` );
} );

test( 'the setting is written on the element the gap setting paints (its inner band), not the wrapper the draft element reads as', () => {
	const r = run( { col: at( '20px', '32px', '48px' ), row: at( '32px', '32px', '48px' ), cal: calOf( '.sgs-container__inner' ) } );
	assert.equal( gapAt( r.attrs, 'mobile' ), '32px 20px' );
	assert.doesNotMatch( r.css, /gap/ );
} );

test( 'the pair is written where the code declares both gaps: the row gap\'s own declared length never stands for the pair (a footer\'s gap:48px 56px)', () => {
	const r = run( { col: flat( '56px' ), row: flat( '48px' ), cal: calOf( '.sgs-container__inner' ), declared: { 'row-gap': '48px', 'column-gap': '56px', gap: '48px 56px' } } );
	assert.equal( gapAt( r.attrs, 'desktop' ), '48px 56px', `gap: ${ JSON.stringify( r.attrs.gap ) }` );
	assert.equal( conflict( r.residual.unmapped ), undefined );
} );

// ---- controls: nothing changes where the two gaps agree, or cannot be paired --------------------------------------------------------------
test( 'control: equal row and column gaps at every width write one length and no Custom CSS', () => {
	const r = run( { col: at( '20px', '32px', '48px' ), row: at( '20px', '32px', '48px' ) } );
	assert.doesNotMatch( r.css, /gap/ );
	assert.deepEqual( [ gapAt( r.attrs, 'mobile' ), gapAt( r.attrs, 'desktop' ) ], [ '20px', '48px' ] );
} );

test( 'control: pairedGap pairs only a row gap with a column gap, and only where both are lengths', () => {
	assert.deepEqual( pairedGap( 'column-gap', { 375: '20px' }, 'row-gap', { 375: '32px' } ), { 375: '32px 20px' }, 'the row comes first whichever axis was read first' );
	assert.deepEqual( pairedGap( 'row-gap', { 375: '32px' }, 'column-gap', { 375: '20px' } ), { 375: '32px 20px' } );
	assert.deepEqual( pairedGap( 'row-gap', { 375: '32px', 768: '8px' }, 'column-gap', { 375: '32px' } ), { 375: '32px', 768: '8px' }, 'a width only one axis paints keeps that axis\' value' );
	assert.equal( pairedGap( 'row-gap', { 375: '32px' }, 'column-gap', { 375: 'calc(1px + 2vw)' } ), null, 'not a length' );
	assert.equal( pairedGap( 'row-gap', { 375: '32px' }, 'row-gap', { 375: '20px' } ), null, 'the same axis twice' );
	assert.equal( pairedGap( 'gap', { 375: '32px' }, 'column-gap', { 375: '20px' } ), null, 'the shorthand is no axis' );
} );

// ---- the clients' real rows (their Fill reports' "one setting, two gaps" rows), as the pairs the setting now holds ----------------------------
// Mama's product page container (cr-ref-product-23): column gap 10px at every width, row gap 10px, 0px, 10px at 375, 768 and 1440.
// Indus's why-independents-still-matter container (-28): column gap 40px, row gap 20px at every width.
// Eye Care's product container (cr-ref-product-93): column gap 18px, row gap 4px at every width.
test( 'Mama\'s product container: the row gap is 0px only at 768, so the setting is "0px 10px" there and the one length at the other widths', () => {
	const r = run( { col: flat( '10px' ), row: at( '10px', '0px', '10px' ) } );
	assert.deepEqual( [ gapAt( r.attrs, 'mobile' ), gapAt( r.attrs, 'tablet' ), gapAt( r.attrs, 'desktop' ) ], [ '10px', '0px 10px', '10px' ], `gap: ${ JSON.stringify( r.attrs.gap ) }` );
	assert.doesNotMatch( r.css, /gap/ );
} );

test( 'Indus container: a row gap of 20px and a column gap of 40px is "20px 40px" at every width', () => {
	const r = run( { col: flat( '40px' ), row: flat( '20px' ) } );
	assert.equal( gapAt( r.attrs, 'desktop' ), '20px 40px', `gap: ${ JSON.stringify( r.attrs.gap ) }` );
	assert.equal( conflict( r.residual.unmapped ), undefined );
	assert.doesNotMatch( r.css, /gap/ );
} );

test( 'Eye Care container: a row gap of 4px and a column gap of 18px is "4px 18px" at every width', () => {
	const r = run( { col: flat( '18px' ), row: flat( '4px' ) } );
	assert.equal( gapAt( r.attrs, 'desktop' ), '4px 18px', `gap: ${ JSON.stringify( r.attrs.gap ) }` );
	assert.equal( conflict( r.residual.unmapped ), undefined );
	assert.doesNotMatch( r.css, /gap/ );
} );

// ---- another block that stores the pair: sgs/icon-list -------------------------------------------------------------------------------------
// icon-list's `gap` is the shared gap control's per-device value (the block.json description: "a row column pair"), the same shape as the
// container's, so Fill pairs the row and column gap there through the same rule (lib/fill-resolve-element.mjs). Its calibration records the
// one `gap` setting (rowGap was folded into it, 848c53642).
test( 'sgs/icon-list: a 4px row gap beside a 24px column gap is the two-value gap "4px 24px", and the one length where the axes agree', () => {
	const r = run( { block: 'sgs/icon-list', col: at( '24px', '20px', '16px' ), row: at( '4px', '6px', '16px' ) } );
	assert.deepEqual( [ gapAt( r.attrs, 'mobile' ), gapAt( r.attrs, 'tablet' ), gapAt( r.attrs, 'desktop' ) ], [ '4px 24px', '6px 20px', '16px' ], `gap: ${ JSON.stringify( r.attrs.gap ) }` );
	assert.equal( conflict( r.residual.unmapped ), undefined );
	assert.doesNotMatch( r.css, /gap/, `no Custom CSS is written for the second axis: ${ r.css }` );
} );
