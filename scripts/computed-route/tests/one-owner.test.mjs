// One owner per property and part (lib/setting-holds.mjs): neither Custom CSS writer states what a setting the node saved already
// states on that part, the page arrangement leaves a held margin to its setting (lib/fill-part-layout.mjs::heldMargins), and no
// tracked client tree holds a rule that restates one. Contacts no site. Mutation list: tests/one-owner.mutations.json.
// Run: node --test tests/one-owner.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';
import { heldAtWidth, partOfPath, sameAsSaved, settingHolding } from '../lib/setting-holds.mjs';
import { residualCssWrites } from '../lib/fill-residual-css.mjs';
import { partCssWrites } from '../lib/fill-part-css.mjs';
import { heldMargins, partLayouts } from '../lib/fill-part-layout.mjs';
import { loadSnapshot } from '../lib/normalise.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '..', '..', '..' );
const db = openDb();
const W = [ 375, 768, 1440 ];
const perW = ( v ) => Object.fromEntries( W.map( ( w ) => [ w, v ] ) );
const snapshot = { palette: [ { slug: 'ink', colour: { r: 10, g: 20, b: 30, a: 1 } } ], spacing: [ { slug: '30', px: 8 } ], fontSizes: [], fontFamilies: [] };

// ---- The last style pass.

const residual = ( { block, part, prop, value, attributes } ) => {
	const flat = [ { name: block, attributes: { ...attributes }, ref: 'n0' } ];
	const nodes = [ { index: 0, name: block, parent: null, node: flat[ 0 ], children: [], targets: [ { id: '0:', index: 0, slot: '', finder: 'a' }, { id: `0:${ part }`, index: 0, slot: part, finder: 'b' } ] } ];
	const at = ( styles ) => ( { rect: { x: 0, y: 0, w: 20, h: 20 }, styles: { display: 'block', ...styles }, layoutDisplay: 'block' } );
	const reads = { widths: perW( { '0:': at( {} ), [ `0:${ part }` ]: at( { [ prop ]: value } ) } ), sweep: {} };
	const unmapped = [ { node: 'n0', block, slot: part, state: null, property: prop, value, reason: 'no-setting: none; equivalence: 1 spelling | 2 values | 3 inert: no | 4 effect: none | 5 judges: nothing written' } ];
	const r = residualCssWrites( { nodes, flat, refOf: ( n ) => n.ref, reads, db, unmapped, calFor: () => ( { settings: {}, elements: { '': perW( {} ), [ part ]: perW( {} ) } } ), snapshot, scope: 'home', date: '2026-12-23' } );
	return { css: flat[ 0 ].attributes.sgsCustomCss ?? '', r };
};

test( 'MUST FAIL: a picture\'s minimum height its setting holds is not stated again as a rule', () => {
	const { css, r } = residual( { block: 'sgs/media', part: '.sgs-media-el', prop: 'min-height', value: '240px', attributes: { minHeight: { desktop: '240px' } } } );
	assert.equal( css, '' );
	assert.match( r.answered[ 0 ].settledDetail, /minHeight holds it/ );
} );

test( 'MUST FAIL: a number setting holds the px value on a part deep in the block', () => {
	const part = '.sgs-icon__shape > .sgs-icon__dot';
	assert.equal( residual( { block: 'sgs/icon', part, prop: 'height', value: '7px', attributes: { signedInDotSize: { desktop: '7px' } } } ).css, '' );
} );

test( 'MUST FAIL: a setting a parent block holds for its items\' part, saved as a bare number, is its owner', () => {
	const part = '.sgs-container > .sgs-accordion-item__header > .sgs-accordion-item__icons > .sgs-accordion-item__icon-open';
	assert.equal( residual( { block: 'sgs/accordion', part, prop: 'height', value: '16.5px', attributes: { iconSize: { desktop: 16.5 } } } ).css, '' );
} );

test( 'a setting holding another value, or none, leaves the draft\'s value to the rule', () => {
	assert.match( residual( { block: 'sgs/media', part: '.sgs-media-el', prop: 'min-height', value: '240px', attributes: { minHeight: { desktop: '200px' } } } ).css, /min-height: 240px/ );
	assert.match( residual( { block: 'sgs/media', part: '.sgs-media-el', prop: 'min-height', value: '240px', attributes: {} } ).css, /min-height: 240px/ );
} );

// ---- The part looks.

const looks = ( attributes, value = 'rgb(10, 20, 30)' ) => {
	const flat = [ { name: 'sgs/account', attributes: { ...attributes } } ];
	const out = partCssWrites( { looks: [ { surface: 'my-account', block: 'sgs/account', part: 'menuCount', selector: '.sgs-account__menu-count', property: 'color', draft: perW( value ), state: 'rest', beyond: true, direct: true } ], nodes: [ { index: 0, name: 'sgs/account', parent: null, targets: [ { id: '0:', slot: '' } ] } ], flat, refOf: () => 'n', reads: { widths: perW( { '0:': { styles: {} } } ) }, db, snapshot, unmapped: [], sheet: () => [] } );
	return { css: flat[ 0 ].attributes.sgsCustomCss ?? '', out };
};

test( 'MUST FAIL: a look beyond the settings is not written on a class whose setting already holds it', () => {
	assert.equal( looks( { menuCountColour: 'ink' } ).css, '' );
} );

test( 'the look is written where the setting is empty or holds another colour', () => {
	assert.match( looks( {} ).css, /menu-count \{ color/ );
	assert.match( looks( { menuCountColour: 'ink' }, 'rgb(200, 0, 0)' ).css, /menu-count \{ color/ );
} );

// ---- The page arrangement.

const HEAD = JSON.parse( fs.readFileSync( path.join( HERE, '..', 'data', 'part-layouts.json' ), 'utf8' ) ).blocks[ 'sgs/account' ].filter( ( l ) => 'order-head' === l.id );
const box = ( key, x, y, w, h ) => perW( [ { key, box: { x, y, w, h }, styles: {} } ] );
// A title, 10px below it the date, and 20px below that a chip, all in one column.
const headReads = { orderPageDrawn: box( 'd', 0, 0, 600, 80 ), 'od-title': box( 'd>a', 0, 0, 200, 40 ), orderDetailPlacedLine: box( 'd>b', 0, 50, 200, 20 ), chip: box( 'd>c', 0, 90, 200, 30 ) };
const arranged = ( writes ) => {
	const rules = partLayouts( { layouts: HEAD, reads: headReads, known: [], held: heldMargins( { db, block: 'sgs/account', layouts: HEAD, writes } ) } ).rules;
	return Object.fromEntries( rules.map( ( r ) => [ r.sel, r.css[ 1440 ] ] ) );
};

test( 'MUST FAIL: the margin a setting holds stays the setting\'s: no reset over it, and no second space under it', () => {
	const css = arranged( [ { attr: 'orderDetailTitleMarginBottom', value: { desktop: '10px' } } ] );
	const title = css[ '.sgs-account__od-title' ];
	assert.equal( title.margin, undefined );
	assert.equal( title[ 'margin-bottom' ], undefined );
	assert.equal( title[ 'margin-top' ], '0', 'the sides no setting holds are still reset' );
	assert.equal( css[ '.sgs-account__od-placed' ].margin, '0', 'the 10px is the title\'s margin, not the date\'s' );
} );

test( 'with no margin setting written the arrangement states the space itself', () => {
	const css = arranged( [] );
	assert.equal( css[ '.sgs-account__od-title' ].margin, '0' );
	assert.equal( css[ '.sgs-account__od-placed' ].margin, '10px 0 0 0' );
} );

// ---- The reading of a setting, over cases of its own.

test( 'what a saved value says: tokens, units, tiers, paths and placements', () => {
	assert.ok( sameAsSaved( { prop: 'gap', saved: 'var(--wp--preset--spacing--30)', css: '8px', snapshot } ) );
	assert.ok( sameAsSaved( { prop: 'color', saved: 'ink', css: 'var(--wp--preset--color--ink)' } ) );
	assert.ok( ! sameAsSaved( { prop: 'font-size', saved: 2, unit: 'em', css: '2px' } ) );
	assert.ok( sameAsSaved( { prop: 'width', saved: '20', css: '20px' } ) );
	assert.ok( ! sameAsSaved( { prop: 'width', saved: 20, unit: '%', css: '20px' } ) );
	assert.equal( heldAtWidth( { desktop: { top: '4px' } }, 375, 'top' ), '4px' );
	assert.equal( partOfPath( '.sgs-x > .sgs-x__y' ), 'sgs-x__y' );
	assert.equal( partOfPath( '' ), 'ROOT' );
	assert.equal( partOfPath( '.sgs-x__y::before' ), null );
	assert.equal( partOfPath( '.sgs-x__y:nth-of-type(2)' ), null );
	assert.equal( partOfPath( '.sgs-x__y input' ), null );
	const tiered = { block: 'sgs/media', attributes: { minHeight: { desktop: '300px', mobile: '100%' } }, part: 'sgs-media-el', prop: 'min-height' };
	assert.equal( settingHolding( { db, ...tiered, values: { 375: '100%', 768: '300px', 1440: '300px' } } ), 'minHeight' );
	assert.equal( settingHolding( { db, ...tiered, values: { 375: '300px', 1440: '300px' } } ), null, 'one width the setting says otherwise' );
	assert.equal( settingHolding( { db: openDb( fixtureDb( { blocks: [], block_attributes: [] } ) ), ...tiered, values: { 1440: '300px' } } ), null, 'a database with no placement record holds nothing' );
} );

// ---- No tracked tree restates a setting.

const nodesOf = ( n, out = [] ) => {
	if ( Array.isArray( n ) ) {
		n.forEach( ( x ) => nodesOf( x, out ) );
	} else if ( n && 'object' === typeof n ) {
		'string' === typeof n.name && n.attributes && out.push( n );
		Object.values( n ).forEach( ( v ) => nodesOf( v, out ) );
	}
	return out;
};
const files = ( dir ) => ( fs.existsSync( dir ) ? fs.readdirSync( dir, { withFileTypes: true } ).flatMap( ( e ) => ( e.isDirectory() ? files( path.join( dir, e.name ) ) : ( e.name.endsWith( '.json' ) ? [ path.join( dir, e.name ) ] : [] ) ) ) : [] );
const TIER_WIDTH = ( media ) => ( ! media ? W : ( /max-width:\s*767/.test( media ) ? [ 375 ] : ( /min-width:\s*1024px\)\s*$/.test( media ) ? [ 1440 ] : ( /min-width:\s*768px\) and \(max-width:\s*1023/.test( media ) ? [ 768 ] : ( /min-width:\s*768px\)\s*$/.test( media ) ? [ 768, 1440 ] : [] ) ) ) ) );

// Every declaration a tree's Custom CSS states at whole tiers that a saved setting of the same node states too.
export function restated( tree, palette ) {
	const found = [];
	for ( const node of nodesOf( tree ) ) {
		let media = null;
		for ( const m of String( node.attributes.sgsCustomCss ?? '' ).matchAll( /(@media[^{]+)\{|([^{}]+)\{([^{}]*)\}|\}/g ) ) {
			if ( ! m[ 2 ] ) {
				media = m[ 1 ]?.trim() ?? null;
				continue;
			}
			const sel = m[ 2 ].trim();
			const part = sel.startsWith( '&' ) && ! sel.includes( ',' ) ? partOfPath( sel.slice( 1 ) ) : null;
			const widths = TIER_WIDTH( media );
			for ( const d of widths.length ? m[ 3 ].split( ';' ) : [] ) {
				const [ prop, ...rest ] = d.split( ':' );
				const value = rest.join( ':' ).trim();
				const attr = value && settingHolding( { db, block: node.name, attributes: node.attributes, part, prop: prop.trim(), values: Object.fromEntries( widths.map( ( w ) => [ w, value ] ) ), snapshot: palette } );
				attr && found.push( `${ node.name } ${ part } ${ prop.trim() }: ${ value } is ${ attr }` );
			}
		}
	}
	return found;
}

test( 'MUST FAIL: no tracked client tree states in Custom CSS what a setting of the same block states', () => {
	const found = fs.readdirSync( path.join( REPO, 'sites' ) ).flatMap( ( client ) => {
		const shot = path.join( REPO, 'sites', client, 'theme-snapshot.json' );
		const palette = fs.existsSync( shot ) ? loadSnapshot( shot ) : null;
		return files( path.join( REPO, 'sites', client, 'build', 'trees' ) ).flatMap( ( f ) => restated( JSON.parse( fs.readFileSync( f, 'utf8' ) ), palette ).map( ( x ) => `${ path.relative( REPO, f ) }: ${ x }` ) );
	} );
	assert.deepEqual( found, [] );
} );
