// Fix R007: every slug the pipeline mints or writes is a fixed point of WordPress's own naming (`_wp_to_kebab_case`), so the
// variable `--wp--preset--color--<slug>` the blocks print is the one WordPress defines. Covers the port (lib/wp-slug.mjs) against
// WordPress's own output (theme-extractor/tests/wp-kebab-cases.json), the intake proposal (lib/intake-palette.mjs), the intake
// write (lib/intake-palette-run.mjs::writeIntoIntake) and Fill's colour write (lib/fill-token-ref.mjs::traceRefs). The Python half
// is plugins/sgs-blocks/scripts/theme-extractor/tests/test_wp_slug_stable_names.py.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { proposePalette, loadPaletteSlugs } from '../lib/intake-palette.mjs';
import { wpKebab, isWpStable, assertWpStable } from '../lib/wp-slug.mjs';
import { writeIntoIntake } from '../lib/intake-palette-run.mjs';
import { traceRefs } from '../lib/fill-token-ref.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const CASES = JSON.parse( fs.readFileSync( path.resolve( HERE, '../../../plugins/sgs-blocks/scripts/theme-extractor/tests/wp-kebab-cases.json' ), 'utf8' ) ).cases;
const CLIENTS = JSON.parse( fs.readFileSync( path.join( HERE, 'fixtures/wp-slug-client-palettes.json' ), 'utf8' ) );
const SLUGS = loadPaletteSlugs();

const use = ( hex, property, tag, count = 1, extra = {} ) => ( { hex, property, draftId: `d:${ tag }`, count, tag, ...extra } );
const BASE_TOKENS = [ { name: '--ink', type: 'colour', hex: '#141414' }, { name: '--paper', type: 'colour', hex: '#FAF8F5' } ];
const BASE_USAGE = [
	use( '#FAF8F5', 'background-color', 'body' ), use( '#141414', 'color', 'body', 1, { ground: '#FAF8F5' } ),
	use( '#141414', 'color', 'p', 9, { ground: '#FAF8F5', text: true, chars: 900 } ),
];
const customRows = ( rows ) => rows.filter( ( r ) => /^custom-/.test( r.role ?? '' ) );

test( 'the port reproduces WordPress\'s own output for every listed slug', () => {
	for ( const [ input, expected ] of CASES ) {
		assert.equal( wpKebab( input ), expected, `wpKebab(${ input })` );
		assert.equal( isWpStable( input ), input === expected, `isWpStable(${ input })` );
	}
} );

test( 'MUST FAIL (today): an unnamed colour whose token name has a letter beside a digit gets WordPress\'s own form of its slug, with its draft hex', () => {
	const tokens = [ ...BASE_TOKENS, { name: '--zeta-0a6e93', type: 'colour', hex: '#0A6E93' }, { name: '--zeta-5e6873', type: 'colour', hex: '#5E6873' }, { name: '--blue500', type: 'colour', hex: '#1D4ED8' }, { name: '--grey2', type: 'colour', hex: '#9AA0A6' } ];
	const usage = [ ...BASE_USAGE, use( '#0A6E93', 'fill', 'svg', 3 ), use( '#5E6873', 'fill', 'svg', 3 ), use( '#1D4ED8', 'fill', 'svg', 2 ), use( '#9AA0A6', 'fill', 'svg', 2 ) ];
	const rows = customRows( proposePalette( { tokens, usage, slugs: SLUGS } ).rows );
	const byToken = Object.fromEntries( rows.map( ( r ) => [ r.token, r ] ) );
	assert.equal( byToken[ '--zeta-0a6e93' ].role, 'custom-zeta-0-a-6-e-93' );
	assert.equal( byToken[ '--zeta-5e6873' ].role, 'custom-zeta-5-e-6873' );
	assert.equal( byToken[ '--blue500' ].role, 'custom-blue-500' );
	assert.equal( byToken[ '--grey2' ].role, 'custom-grey-2' );
	assert.equal( byToken[ '--zeta-0a6e93' ].hex.toUpperCase(), '#0A6E93', 'the slug still carries the draft\'s colour' );
	assert.deepEqual( rows.filter( ( r ) => ! isWpStable( r.role ) ).map( ( r ) => r.role ), [], 'no proposed slug is one WordPress rewrites' );
	assert.deepEqual( rows.flatMap( ( r ) => r.roles ).filter( ( s ) => ! isWpStable( s ) ), [] );
} );

test( 'control: a name with no letter/digit boundary keeps its plain slug', () => {
	const tokens = [ ...BASE_TOKENS, { name: '--mystery', type: 'colour', hex: '#7A3E9D' } ];
	const rows = proposePalette( { tokens, usage: [ ...BASE_USAGE, use( '#7A3E9D', 'fill', 'svg', 2 ) ], slugs: SLUGS } ).rows;
	assert.equal( rows.find( ( r ) => '--mystery' === r.token ).role, 'custom-mystery' );
} );

for ( const [ client, rec ] of Object.entries( CLIENTS ) ) {
	test( `other client (${ client }): its recorded custom colour slugs are unchanged by the stable naming`, () => {
		const tokens = [ ...BASE_TOKENS, ...rec.rows.map( ( r ) => ( { name: r.token, type: 'colour', hex: r.hex } ) ) ];
		const proposed = Object.fromEntries( customRows( proposePalette( { tokens, usage: [ ...BASE_USAGE, ...rec.usage ], slugs: SLUGS } ).rows ).map( ( r ) => [ r.token, r.role ] ) );
		assert.ok( Object.keys( proposed ).length >= 1, 'at least one custom row is proposed from the record' );
		for ( const [ token, role ] of Object.entries( proposed ) ) {
			const recorded = rec.rows.find( ( r ) => r.token === token )?.role;
			assert.equal( role, recorded, `${ token }: ${ role } vs the record's ${ recorded }` );
			assert.ok( isWpStable( recorded ), `${ recorded } is already a fixed point` );
		}
	} );
}

test( 'intake write: a proposal holding a slug WordPress renames is refused and nothing is written; a stable one is written', () => {
	const dir = fs.mkdtempSync( path.join( process.env.TEMP ?? os.tmpdir(), 'r007-' ) );
	const at = { intake: path.join( dir, 'intake.json' ), review: path.join( dir, 'review.md' ), facts: path.join( dir, 'facts.json' ) };
	const row = ( token, role ) => ( { rowId: `palette:${ token }`, token, hex: '#0A6E93', role, roles: [ role ] } );
	try {
		assert.throws( () => writeIntoIntake( at, { client: 'fx', takenOn: 'now', palette: { rows: [ row( '--a', 'custom-0a6e93' ) ] } } ), /custom-0a6e93 to custom-0-a-6-e-93/ );
		assert.equal( fs.existsSync( at.intake ), false, 'a refused proposal writes no intake.json' );
		writeIntoIntake( at, { client: 'fx', takenOn: 'now', palette: { rows: [ row( '--a', 'custom-0-a-6-e-93' ) ] } } );
		assert.equal( fs.existsSync( at.intake ), true );
	} finally {
		fs.rmSync( dir, { recursive: true, force: true } );
	}
} );

test( 'assertWpStable names each rewritten slug and passes stable and empty ones', () => {
	assert.doesNotThrow( () => assertWpStable( [ 'primary', null, undefined, 'custom-0-a-6-e-93' ], 'x' ) );
	assert.throws( () => assertWpStable( [ 'custom-5e6873', 'custom-dcebf1' ], 'x' ), /custom-5e6873 to custom-5-e-6873, custom-dcebf1 to custom-dcebf-1/ );
} );

// Fill: the colour a draft element states through a token is written as the snapshot's bare slug (FR-32-29); a slug WordPress renames is
// refused with a report row and the literal stays, a stable slug is written.

test( 'Fill: a token whose snapshot slug WordPress renames is refused, never written as a reference', () => {
	const t = traceRefs( { prop: 'color', draft: { 1440: 'rgb(10, 110, 147)' }, declaredAt: { 1440: 'var(--custom-0a6e93)' }, map: new Map( [ [ '--custom-0a6e93', '#0A6E93' ] ] ),
		raw: { settings: { color: { palette: [ { slug: 'custom-0a6e93', color: '#0A6E93', name: 'x' } ] } } } } );
	assert.deepEqual( t.widths, {}, 'no reference is written' );
	assert.equal( t.rows[ 0 ].status, 'refused' );
	assert.match( t.rows[ 0 ].reason, /custom-0-a-6-e-93/ );
} );

test( 'Fill control: a stable snapshot slug is still written as the reference', () => {
	const t = traceRefs( { prop: 'color', draft: { 1440: 'rgb(10, 110, 147)' }, declaredAt: { 1440: 'var(--custom-0-a-6-e-93)' }, map: new Map( [ [ '--custom-0-a-6-e-93', '#0A6E93' ] ] ),
		raw: { settings: { color: { palette: [ { slug: 'custom-0-a-6-e-93', color: '#0A6E93', name: 'x' } ] } } } } );
	assert.deepEqual( t.widths, { 1440: 'custom-0-a-6-e-93' } );
	assert.equal( t.rows[ 0 ].status, 'ref' );
} );

for ( const [ client, rec ] of Object.entries( CLIENTS ) ) {
	test( `Fill other client (${ client }): its recorded custom slugs are written as references, as before`, () => {
		const r = rec.rows[ 0 ];
		const slug = r.role;
		const t = traceRefs( { prop: 'color', draft: { 1440: r.hex }, declaredAt: { 1440: `var(${ r.token })` }, map: new Map( [ [ r.token, r.hex ] ] ),
			raw: { settings: { color: { palette: [ { slug: r.token.replace( /^--/, '' ), color: r.hex, name: 'x' } ] } } } } );
		assert.equal( t.rows[ 0 ].status, 'ref', `${ slug }: ${ t.rows[ 0 ].reason }` );
		assert.deepEqual( t.widths, { 1440: r.token.replace( /^--/, '' ) } );
	} );
}
