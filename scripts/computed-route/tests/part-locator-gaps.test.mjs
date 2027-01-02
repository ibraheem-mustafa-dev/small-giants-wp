// The gate for "a part with settings and no locator": every part the framework database gives settings (look rows) for, on the block of each
// surface in data/part-locators.json, has a draft locator, unless it is on the shrinking list data/part-locator-gaps.json. A new setting on
// a new part fails here until its locator is written (R125 / R135 / R159 / R167 group); a part on the list that now has a locator fails
// until it is removed from the list. Reads no draft and no site: buildLook runs on no readings, so the parts it reports unlocated are the
// ones lib/fill-part-look.mjs::lookRowsOf finds no locator for.
// Run: node tools/run-tests.mjs tests/part-locator-gaps.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { buildLook } from '../lib/fill-part-look.mjs';
import { expandGroups } from '../lib/part-locator-groups.mjs';
import { blockRows } from '../lib/part-look-run.mjs';

const read = ( file ) => JSON.parse( fs.readFileSync( new URL( `../data/${ file }`, import.meta.url ), 'utf8' ) );
const L = expandGroups( read( 'part-locators.json' ) );
const FILE = read( 'part-locator-gaps.json' );
// The first baseline's parts, and the parts added since, each with its reason (an entry with no reason is no entry).
const KNOWN = Object.fromEntries( [ ...new Set( [ ...Object.keys( FILE.gaps ), ...Object.keys( FILE.added || {} ) ] ) ].map( ( key ) => [ key, [ ...( FILE.gaps[ key ] || [] ), ...Object.entries( FILE.added?.[ key ] || {} ).filter( ( [ , why ] ) => String( why ).trim() ).map( ( [ part ] ) => part ) ] ] ) );

export function unlocatedParts() {
	const out = {};
	for ( const s of Object.values( L.surfaces ) ) {
		const key = `${ s.group } ${ s.block }`;
		// A surface that lists the settings it decides writes no looks, so its group need not locate the block's parts.
		if ( s.settings || key in out ) {
			continue;
		}
		const { rows, names } = blockRows( s.block );
		out[ key ] = buildLook( { block: s.block, rows, names, locators: L.groups[ s.group ], reads: {}, snapshot: null } ).noLocator.map( ( n ) => n.part ).sort();
	}
	return out;
}

const NOW = unlocatedParts();

test( 'no part with settings is missing a locator unless it is on the known list', () => {
	const fresh = Object.entries( NOW ).flatMap( ( [ key, parts ] ) => parts.filter( ( p ) => ! ( KNOWN[ key ] || [] ).includes( p ) ).map( ( p ) => `${ key }: ${ p }` ) );
	assert.deepEqual( fresh, [], 'these parts hold settings and have no locator in data/part-locators.json: write one' );
} );

test( 'every part on the known list still has no locator (the list only shrinks)', () => {
	const stale = Object.entries( KNOWN ).flatMap( ( [ key, parts ] ) => parts.filter( ( p ) => ! ( NOW[ key ] || [] ).includes( p ) ).map( ( p ) => `${ key }: ${ p }` ) );
	assert.deepEqual( stale, [], 'these parts now have a locator (or no settings): remove them from data/part-locator-gaps.json' );
} );

test( 'every part added to the list since the first baseline carries its reason', () => {
	const bare = Object.entries( FILE.added || {} ).flatMap( ( [ key, parts ] ) => Object.entries( parts ).filter( ( [ , why ] ) => ! String( why ).trim() ).map( ( [ part ] ) => `${ key }: ${ part }` ) );
	assert.deepEqual( bare, [], 'a part on the list needs the reason it has no locator' );
	assert.ok( Object.values( FILE.added || {} ).every( ( parts ) => Object.keys( parts ).length ) );
} );

test( 'control: a part given a locator leaves the list of unlocated parts, and a new unlocated part is reported', () => {
	const key = 'wc woocommerce/checkout';
	const { rows, names } = blockRows( 'woocommerce/checkout' );
	const spec = JSON.parse( JSON.stringify( L.groups.wc ) );
	delete spec.parts[ 'item-quantity-badge' ];
	const without = buildLook( { block: 'woocommerce/checkout', rows, names, locators: spec, reads: {}, snapshot: null } ).noLocator.map( ( n ) => n.part );
	assert.ok( without.includes( 'item-quantity-badge' ), 'a part with settings and no locator is reported' );
	assert.ok( ! NOW[ key ].includes( 'item-quantity-badge' ), 'the real locator file locates it' );
} );

test( 'MUST FAIL: every part a rule in data/part-look-modes.json reads has a draft locator: a rule under another name for the part never fires', () => {
	// `chip-single` and `chip-multiple` are proved by a press (lib/part-look-press.mjs), not by a locator.
	const known = new Set( [ 'chip-single', 'chip-multiple', ...Object.values( L.groups ).flatMap( ( g ) => [ ...Object.keys( g.parts || {} ), ...Object.keys( g.viewParts || {} ), ...Object.keys( g.anchors || {} ) ] ) ] );
	const named = ( value, key ) => {
		if ( value && 'object' === typeof value && ! Array.isArray( value ) ) {
			return Object.entries( value ).flatMap( ( [ k, v ] ) => named( v, k ) );
		}
		const list = [ value ].flat();
		return list.flatMap( ( v ) => ( 'string' === typeof v ? ( [ 'part', 'whenFound', 'whenAbsent', 'neighbours', 'whenPence' ].includes( key ) ? [ v.split( '>' )[ 0 ] ] : [] ) : v && 'object' === typeof v ? named( v ) : [] ) );
	};
	const lost = Object.entries( read( 'part-look-modes.json' ).blocks ).flatMap( ( [ block, rules ] ) => named( rules ).filter( ( part ) => ! known.has( part ) ).map( ( part ) => `${ block }: ${ part }` ) );
	assert.deepEqual( [ ...new Set( lost ) ], [], 'these rules read a part no locator finds' );
} );
