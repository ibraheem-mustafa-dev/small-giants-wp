// The counter's number type (62px / 800 on the Indus about counters) is written to the number settings Fill now has: sgs/counter holds
// numberFontSize, numberFontWeight, numberFontStyle, numberLineHeight, numberLetterSpacing, numberFontFamily, numberTextTransform and
// numberTextDecoration on its number part (block.json::supports.sgs.elements.number), and has no native size or line height, so Fill
// never writes `style.typography` for a counter (Bean, 2026-12-21: one set of controls). The framework database must be reseeded from
// this checkout (sgs-update-v2.py) for the placements to exist.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const NUM = '.sgs-counter__number';
const LABEL = '.sgs-counter__label';
const W = [ 375, 768, 1440 ];
const element = ( slot ) => ( { slot, slots: [ slot ] } );
const cal = { settings: {
	numberFontSize: { ...element( NUM ), property: 'font-size' },
	numberFontWeight: { ...element( NUM ), property: 'font-weight' },
	numberLineHeight: { ...element( NUM ), property: 'line-height' },
	numberLetterSpacing: { ...element( NUM ), property: 'letter-spacing' },
	numberFontFamily: { ...element( NUM ), property: 'font-family' },
	numberFontStyle: { ...element( NUM ), property: 'font-style' },
	numberTextTransform: { ...element( NUM ), property: 'text-transform' },
	numberTextDecoration: { ...element( NUM ), property: 'text-decoration-line' },
	labelFontSize: { ...element( LABEL ), property: 'font-size' },
}, elements: Object.fromEntries( [ NUM, LABEL ].map( ( s ) => [ s, Object.fromEntries( W.map( ( w ) => [ w, { 'font-size': '16px', 'font-weight': '400', 'line-height': '24px', 'letter-spacing': 'normal', 'font-family': 'Inter', 'font-style': 'normal', 'text-transform': 'none', 'text-decoration-line': 'none' } ] ) ) ] ) ) };
const snap = ( styles ) => ( { styles, pseudo: {}, rect: { x: 0, y: 0, w: 100, h: 60 }, inFlow: true, words: '5000', href: null, layoutDisplay: 'block', layoutChildren: 0, el: '0.2' } );

function run( slot, styles ) {
	const sk = [ { name: 'sgs/counter', draftRef: 'c', draftSlots: { [ slot ]: 'n' }, attributes: {}, innerBlocks: [] } ];
	const tree = cleanTree( sk );
	addRefs( tree, 'ga' );
	const widths = Object.fromEntries( W.map( ( w ) => [ w, { '0:': snap( { display: 'block' } ), [ `0:${ slot }` ]: snap( { display: 'block', ...styles } ) } ] ) );
	const reads = { widths, declared: Object.fromEntries( W.map( ( w ) => [ w, {} ] ) ), sweep: {}, origin: 'http://127.0.0.1:1' };
	const out = fillTree( { tree, nodes: skeletonNodes( sk ), reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: () => cal, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return { attrs: tree[ 0 ].attributes, out };
}
const refused = ( out, prop ) => ( out.unmapped ?? [] ).filter( ( u ) => u.property === prop );

test( 'MUST FAIL on a database without the number settings: the draft number at 62px / 800 is written to numberFontSize and numberFontWeight', () => {
	const { attrs, out } = run( NUM, { 'font-size': '62px', 'font-weight': '800' } );
	assert.deepEqual( attrs.numberFontSize, { desktop: 62 } );
	assert.equal( attrs.numberFontWeight, '800' );
	assert.deepEqual( [ ...refused( out, 'font-size' ), ...refused( out, 'font-weight' ) ], [], 'neither is refused as unmapped' );
} );

test( 'the number line height, letter spacing and family are written to their own settings', () => {
	const { attrs } = run( NUM, { 'line-height': '68px', 'letter-spacing': '-1.24px', 'font-family': 'Fraunces' } );
	assert.ok( attrs.numberLineHeight, `line height written: ${ JSON.stringify( attrs ) }` );
	assert.ok( attrs.numberLetterSpacing, `letter spacing written: ${ JSON.stringify( attrs ) }` );
	assert.ok( attrs.numberFontFamily, `family written: ${ JSON.stringify( attrs ) }` );
} );

test( 'the number style, case and decoration are written to their own settings', () => {
	const { attrs } = run( NUM, { 'font-style': 'italic', 'text-transform': 'uppercase', 'text-decoration-line': 'underline' } );
	assert.equal( attrs.numberFontStyle, 'italic', `style written: ${ JSON.stringify( attrs ) }` );
	assert.equal( attrs.numberTextTransform, 'uppercase', `case written: ${ JSON.stringify( attrs ) }` );
	assert.equal( attrs.numberTextDecoration, 'underline', `decoration written: ${ JSON.stringify( attrs ) }` );
} );

test( 'MUST FAIL on a database that still has the native size: no number type is ever written to style.typography', () => {
	const { attrs } = run( NUM, { 'font-size': '62px', 'font-weight': '800', 'line-height': '68px' } );
	assert.equal( attrs.style?.typography, undefined, `no native typography written: ${ JSON.stringify( attrs ) }` );
	assert.equal( attrs.fontSize, undefined, 'no size slug attribute written' );
	const rows = db.prepare( "SELECT attr_name FROM block_attributes WHERE block_slug = 'sgs/counter' AND source = 'native' AND (css_property LIKE 'font%' OR css_property LIKE 'line%')" ).all();
	assert.deepEqual( rows, [], 'the framework database holds no native size or line height row for the counter' );
	const support = JSON.parse( db.prepare( "SELECT support_value FROM block_supports WHERE block_slug = 'sgs/counter' AND support_name = 'typography'" ).get().support_value );
	assert.equal( support.fontSize, undefined );
	assert.equal( support.lineHeight, undefined );
} );

test( 'negative control: the label type goes to the label setting, never to the number settings', () => {
	const { attrs } = run( LABEL, { 'font-size': '14.5px', 'font-weight': '500' } );
	assert.deepEqual( attrs.labelFontSize, { desktop: 14.5 } );
	assert.equal( attrs.numberFontSize, undefined );
	assert.equal( attrs.numberFontWeight, undefined );
} );

test( 'negative control: a number whose type matches the block default writes nothing', () => {
	const { attrs } = run( NUM, { 'font-size': '16px', 'font-weight': '400' } );
	assert.equal( attrs.numberFontSize, undefined );
	assert.equal( attrs.numberFontWeight, undefined );
} );
