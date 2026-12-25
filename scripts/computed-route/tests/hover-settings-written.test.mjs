// R243 (Spec 48 FR-48-81): every state setting of the framework DB (block_attributes.css_state set) and every hover or lift switch
// (a boolean setting named for hover or lift) is written by some route code, or is listed with its reason in
// tests/fixtures/hover-settings-unwritten.json. A new setting nothing writes fails here until a writer reaches it or it is listed,
// and a listed setting some writer now reaches fails too, so the list never goes stale.
// Writers: the resolver (a state setting whose stored property is a real CSS property, lib/db.mjs::candidates), lib/fill-hover-cover.mjs
// (a hover switch and the shift settings of a `...HoverStill` switch's prefix), lib/fill-preset.mjs (the preset's `builtInHoverLift`),
// lib/fill-part-look.mjs (the down shift of a chosen element a part locator finds: `…SelectedOffsetY`).
// lib/fill-motion.mjs (a motion target's `<target>SlideMoves`, for a painted circle the draft's hover moves whole).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openDb, listedProperties } from '../lib/db.mjs';
import { isCssProperty } from '../lib/css-families.mjs';
import { hoverSwitches } from '../lib/fill-hover-cover.mjs';
import { lookRowsOf } from '../lib/fill-part-look.mjs';
import { slideMovesSettings } from '../lib/fill-motion.mjs';

const db = openDb();
const listed = Object.fromEntries( Object.entries( JSON.parse( fs.readFileSync( new URL( './fixtures/hover-settings-unwritten.json', import.meta.url ), 'utf8' ) ) ).filter( ( [ k ] ) => ! k.startsWith( '_' ) ) );

function unwritten() {
	const covered = new Set();
	const groups = Object.values( JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups );
	for ( const row of db.prepare( "SELECT block_slug, attr_name, css_property, css_element, css_state FROM block_attributes WHERE css_property = 'translate-y' AND css_state IS NOT NULL" ).all() ) {
		groups.some( ( g ) => lookRowsOf( [ { ...row } ], g ).length ) && covered.add( `${ row.block_slug }:${ row.attr_name }` );
	}
	for ( const { block_slug: block } of db.prepare( 'SELECT DISTINCT block_slug FROM block_attributes' ).all() ) {
		for ( const sw of hoverSwitches( db, block ).filter( ( s ) => s.owners.length ) ) {
			covered.add( `${ block }:${ sw.attr }` );
			'still' === sw.kind && [ 'X', 'Y' ].forEach( ( a ) => covered.add( `${ block }:${ sw.prefix }HoverOffset${ a }` ) );
		}
		slideMovesSettings( db, block ).forEach( ( a ) => covered.add( `${ block }:${ a }` ) );
	}
	covered.add( 'sgs/button:builtInHoverLift' );
	const state = db.prepare( 'SELECT block_slug, attr_name, css_property FROM block_attributes WHERE css_state IS NOT NULL' ).all().filter( ( r ) => ! listedProperties( r.css_property ).some( isCssProperty ) );
	const switches = db.prepare( "SELECT block_slug, attr_name FROM block_attributes WHERE attr_type = 'boolean' AND css_state IS NULL AND ( attr_name LIKE '%Hover%' OR attr_name LIKE '%Lift%' )" ).all();
	return [ ...state, ...switches ].map( ( r ) => `${ r.block_slug }:${ r.attr_name }` ).filter( ( k ) => ! covered.has( k ) );
}

test( 'MUST FAIL: no hover or state setting is left unwritten without a reason in the allow-list', () => {
	const open = unwritten().filter( ( k ) => ! listed[ k ] );
	assert.deepEqual( open, [], 'write these, or list them with the reason in tests/fixtures/hover-settings-unwritten.json' );
} );

test( 'MUST FAIL: the allow-list holds no setting that is now written, no setting that is gone, and a reason for each', () => {
	const open = new Set( unwritten() );
	const exists = ( k ) => db.prepare( 'SELECT 1 FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( ...k.split( ':' ) );
	assert.deepEqual( Object.keys( listed ).filter( ( k ) => ! open.has( k ) && exists( k ) ), [], 'a listed setting a writer now reaches' );
	assert.deepEqual( Object.keys( listed ).filter( ( k ) => ! exists( k ) ), [], 'a listed setting the DB no longer holds' );
	assert.deepEqual( Object.entries( listed ).filter( ( [ , why ] ) => String( why ).length < 20 ).map( ( [ k ] ) => k ), [], 'every entry names why' );
} );

test( 'the hover switches the route writes are found by suffix and placed by their prefix', () => {
	const sw = ( b ) => Object.fromEntries( hoverSwitches( db, b ).map( ( s ) => [ s.attr, s.owners.length ] ) );
	assert.ok( sw( 'sgs/option-picker' ).pillHoverStill >= 5 );
	assert.ok( sw( 'sgs/form' ).submitShadowLiftOnHover >= 1 && sw( 'sgs/form' ).prevShadowLiftOnHover >= 1 && sw( 'sgs/form' ).nextShadowLiftOnHover >= 1 );
	assert.ok( sw( 'sgs/social-icons' ).childIconShadowLiftOnHover >= 1 );
	assert.ok( sw( 'sgs/buybox' ).pickerPillHoverStill >= 1 );
} );
