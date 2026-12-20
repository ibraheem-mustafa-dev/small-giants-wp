// The size of an element the block draws filling a box of its own is written on the box (lib/fill-part-pairing.mjs::filledPartHomes).
// Eye Care's phone bag button holds an 18px icon. sgs/cart sizes `.sgs-cart__icon` with iconSize and draws the svg at 100% of it, so an
// 18px rule on the svg alone left the 24px box round it and the button 4px wider than the draft's (48px against 44px).
// Inputs: the sgs/cart record fixture of Eye Care's site look, and small records of the shapes that must not match.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { filledPartHomes, statesSize, unpairedPart } from '../lib/fill-part-pairing.mjs';
import { alternateSlots } from '../lib/fill-resolve-state.mjs';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs, walk, refOf } from '../lib/tree.mjs';
import { residualCssWrites } from '../lib/fill-residual-css.mjs';
import { openDb } from '../lib/db.mjs';
import { loadCalibration } from '../lib/cache.mjs';
import { FIXTURE_RECORDS } from '../tools/record-fixtures.mjs';

const db = openDb();
const CART = loadCalibration( FIXTURE_RECORDS, 'sgs/cart', 'eye-care-ward-end' );
const ICON = '.sgs-cart__trigger > .sgs-cart__icon';
const SVG = `${ ICON } > svg`;
const W = [ 375, 768, 1440 ];

test( 'the basket icon\'s svg fills the box iconSize sizes, so its width and height are that box\'s', () => {
	for ( const prop of [ 'width', 'height' ] ) {
		assert.deepEqual( filledPartHomes( { cal: CART, own: SVG, prop } ), [ ICON ] );
		assert.deepEqual( alternateSlots( CART, prop, {}, [ '', SVG ], SVG ), [ ICON ] );
	}
} );

test( 'a setting painting the box is paired with the element that fills it', () => {
	assert.equal( unpairedPart( { db, block: 'sgs/cart', cal: CART, attr: 'iconSize', readSlot: SVG, prop: 'width', targets: [ { slot: '' }, { slot: SVG } ] } ), null );
} );

test( 'so is one whose part has other settings measured elsewhere: the burger\'s lines fill the icon burgerIconWidth sizes', () => {
	const client = fs.readdirSync( FIXTURE_RECORDS ).find( ( c ) => fs.existsSync( path.join( FIXTURE_RECORDS, c, 'nav-bar-menu.record.json.gz' ) ) );
	const cal = loadCalibration( FIXTURE_RECORDS, 'sgs/nav-bar-menu', client );
	const line = Object.keys( cal.elements ).find( ( p ) => /burger-bar:nth-of-type\(1\)$/.test( p ) );
	const targets = [ { slot: '' }, { slot: line } ];
	assert.match( filledPartHomes( { cal, own: line, prop: 'width', targets } )[ 0 ], /burger-icon$/ );
	assert.equal( unpairedPart( { db, block: 'sgs/nav-bar-menu', cal, attr: 'burgerIconWidth', readSlot: line, prop: 'width', targets } ), null );
} );

// A record of three nested parts; `sizes`: each part's painted width at every width; `sets`: the parts a setting sizes.
const PART = [ '.b__box', '.b__box > .b__in', '.b__box > .b__in > svg' ];
const record = ( sizes, sets, state = null ) => ( {
	elements: Object.fromEntries( PART.map( ( p, i ) => [ p, Object.fromEntries( W.map( ( w ) => [ w, { width: [].concat( sizes[ i ] )[ W.indexOf( w ) ] ?? [].concat( sizes[ i ] )[ 0 ] } ] ) ) ] ) ),
	settings: Object.fromEntries( sets.map( ( i, n ) => [ `size${ n }`, { slot: PART[ i ], slots: [ PART[ i ] ], property: 'width', properties: [ 'width' ], state } ] ) ),
} );
const home = ( cal, targets = [], prop = 'width' ) => filledPartHomes( { cal, own: PART[ 2 ], prop, targets } );

test( 'the nearest sized box is found through parts that fill theirs', () => {
	assert.deepEqual( home( record( [ '24px', '100%', '100%' ], [ 0 ] ) ), [ PART[ 0 ] ] );
	assert.deepEqual( home( record( [ '24px', '100%', '100%' ], [ 0, 1 ] ) ), [ PART[ 1 ] ] );
} );

test( 'MUST FAIL: a size that is not the box\'s stays the element\'s own', () => {
	assert.deepEqual( home( record( [ '24px', '100%', '16px' ], [ 0 ] ) ), [], 'the element has a size of its own' );
	assert.deepEqual( home( record( [ '24px', '100%', [ '100%', '100%', '16px' ] ], [ 0 ] ) ), [], 'at one width only' );
	assert.deepEqual( home( record( [ '24px', '20px', '100%' ], [ 0 ] ) ), [], 'the part between does not fill the sized box' );
	assert.deepEqual( home( record( [ '24px', '100%', '100%' ], [ 0, 2 ] ) ), [], 'a setting sizes the element itself' );
	assert.deepEqual( home( record( [ '24px', '100%', '100%' ], [ 0 ], 'hover' ) ), [], 'only a hover setting sizes the box' );
	assert.deepEqual( home( record( [ '24px', '100%', '100%' ], [] ) ), [], 'no setting sizes a box' );
	assert.deepEqual( home( record( [ '24px', '100%', '100%' ], [ 0 ] ), [ { slot: PART[ 0 ] } ] ), [], 'the draft has an element of its own for the box' );
	assert.deepEqual( home( record( [ '24px', '100%', '100%' ], [ 0 ] ), [], 'color' ), [], 'not a size' );
} );

// `box`: what the draft states on the icon's box, an element the route derives a target for (null: no such target).
function run( box = null ) {
	const sk = [ { name: 'sgs/cart', draftRef: { tpl: 'Root/46#0' }, attributes: { triggerStyle: 'pill', pillShowWord: { desktop: false }, pillShowIcon: { desktop: true } }, innerBlocks: [], draftSlots: { [ SVG ]: { tpl: 'Root/47#0' } } } ];
	const tree = cleanTree( sk );
	addRefs( tree, 'fx' );
	const nodes = skeletonNodes( sk );
	const flat = [];
	walk( tree, ( n, i ) => {
		flat[ i ] = n;
	} );
	const el = ( styles, w, h ) => ( { styles, pseudo: {}, rect: { x: 0, y: 0, w, h }, inFlow: true, words: '', href: null } );
	const widths = Object.fromEntries( [ 375, 768, 1024, 1440, 1920 ].map( ( w ) => [ w, { '0:': el( { display: 'flex' }, 44, 38 ), [ `0:${ SVG }` ]: el( { display: 'block', width: '18px', height: '18px' }, 18, 18 ) } ] ) );
	const declared = Object.fromEntries( W.map( ( w ) => [ w, { [ `0:${ SVG }` ]: { width: '18px', height: '18px' } } ] ) );
	if ( box ) {
		nodes[ 0 ].targets.push( { id: `0:${ ICON }`, slot: ICON, finder: { tpl: 'Root/46#1' }, derived: 'wrapper' } );
		Object.values( widths ).forEach( ( at ) => ( at[ `0:${ ICON }` ] = el( { display: 'flex', ...box }, 18, 18 ) ) );
		W.forEach( ( w ) => ( declared[ w ][ `0:${ ICON }` ] = box ) );
	}
	const reads = { widths, declared, sweep: {}, origin: 'http://127.0.0.1:1' };
	const snapshot = { palette: [], spacing: [], fontSizes: [] };
	const out = fillTree( { tree, nodes, reads, db, snapshot, rawSnapshot: { settings: { custom: {} } }, calFor: () => CART } );
	Object.assign( out, out.settleHeld( out ) );
	residualCssWrites( { nodes, flat, refOf, reads, db, unmapped: out.unmapped, calFor: () => CART, snapshot, scope: 'fix', date: '2026-12-20' } );
	return flat[ 0 ].attributes;
}

test( 'the draft\'s 18px icon is iconSize, with no size rule in Custom CSS on the svg', () => {
	const a = run();
	assert.equal( a.iconSize?.desktop, 18, `iconSize is ${ JSON.stringify( a.iconSize ) }` );
	assert.doesNotMatch( a.sgsCustomCss ?? '', /(width|height):/, a.sgsCustomCss );
} );

test( 'so it is when the route reads the unsized element round the icon as well', () => {
	const a = run( {} );
	assert.equal( a.iconSize?.desktop, 18, `iconSize is ${ JSON.stringify( a.iconSize ) }` );
	assert.doesNotMatch( a.sgsCustomCss ?? '', /(width|height):/, a.sgsCustomCss );
} );

test( 'MUST FAIL: a box the draft sizes itself keeps its own size, and the icon its own rule', () => {
	const a = run( { width: '30px', height: '30px' } );
	assert.equal( a.iconSize?.desktop, 30, `iconSize is ${ JSON.stringify( a.iconSize ) }` );
	assert.match( a.sgsCustomCss ?? '', /svg \{[^}]*width: 18px/, a.sgsCustomCss );
} );

test( 'a target states a size only where its own draft element declares one', () => {
	const targets = [ { id: 'a' }, { id: 'b' }, { id: 'c' } ];
	assert.deepEqual( statesSize( targets, 'width', { 375: { a: { width: '18px' }, b: { width: 'auto' } }, 1440: { c: { height: '4px' } } } ).map( ( t ) => t.id ), [ 'a' ] );
	assert.deepEqual( statesSize( targets, 'width', undefined ), [] );
} );

test( 'a menu button\'s lines give their box the widest one\'s size; a shorter line keeps its own', () => {
	const client = fs.readdirSync( FIXTURE_RECORDS ).find( ( c ) => fs.existsSync( path.join( FIXTURE_RECORDS, c, 'nav-bar-menu.record.json.gz' ) ) );
	const cal = loadCalibration( FIXTURE_RECORDS, 'sgs/nav-bar-menu', client );
	const lines = [ 1, 2, 3 ].map( ( n ) => Object.keys( cal.elements ).find( ( p ) => p.endsWith( `burger-bar:nth-of-type(${ n })` ) ) );
	const homes = ( px ) => {
		const targets = lines.map( ( slot, i ) => ( { slot, sizes: { 375: px[ i ], 768: px[ i ] } } ) );
		return lines.map( ( own ) => filledPartHomes( { cal, own, prop: 'width', targets } ).length );
	};
	assert.deepEqual( homes( [ 22, 22, 16 ] ), [ 1, 1, 0 ] );
	assert.deepEqual( homes( [ 14, 22, 22 ] ), [ 0, 1, 1 ], 'whichever comes first' );
	assert.deepEqual( homes( [ 22, 22, 22 ] ), [ 1, 1, 1 ] );
} );
