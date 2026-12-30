// Every client's divergence ledger (sites/<client>/build/qa/divergences.json) passes lib/ledger.mjs::validate, so a hand edit
// naming a rule the route does not know fails here instead of stopping Fill mid-run. Indus's ledger named "bean-ruling",
// "draft-placeholder" and "draft" (2026-11-02 to 11-08), which RULES never held, and Fill stopped on Home and the header
// (2026-11-19). Reads files only; contacts no site.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { clientLedger } from '../lib/apply-ledger.mjs';
import { validate } from '../lib/ledger.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const SITES = path.join( REPO, 'sites' );
const ledgers = fs.readdirSync( SITES ).map( ( c ) => path.join( SITES, c, 'build', 'qa', 'divergences.json' ) ).filter( ( f ) => fs.existsSync( f ) );

test( 'MUST FAIL: every client ledger names only rules the route knows and has every key an entry needs', () => {
	assert.ok( ledgers.length > 0 );
	for ( const f of ledgers ) {
		assert.doesNotThrow( () => validate( JSON.parse( fs.readFileSync( f, 'utf8' ) ) ), path.relative( REPO, f ) );
	}
} );

// Eye Care's drawer was named as another client's is, and Apply stopped on every page (29 December 2026).
test( 'MUST FAIL: every client ledger names only surfaces that client has', () => {
	for ( const f of ledgers ) {
		assert.doesNotThrow( () => clientLedger( path.resolve( f, '../..' ) ), path.relative( REPO, f ) );
	}
} );

test( 'negative control: a surface the client does not have is refused', () => {
	const build = fs.mkdtempSync( path.join( os.tmpdir(), 'sgs-ledger-' ) );
	fs.mkdirSync( path.join( build, 'qa' ) );
	fs.writeFileSync( path.join( build, 'surfaces.json' ), '{"home":{}}' );
	const put = ( name ) => fs.writeFileSync( path.join( build, 'qa', 'divergences.json' ), JSON.stringify( [ { id: 'D-1', scope: 'x', node: '*', surfaces: [ name ], state: '*', property: 'content "x"', expected: { rule: 'bean-choice' }, reason: 'x', decided: 'x' } ] ) );
	put( 'drawer' );
	assert.throws( () => clientLedger( build ), /names "drawer"/ );
	put( 'home' );
	assert.doesNotThrow( () => clientLedger( build ) );
	fs.rmSync( build, { recursive: true } );
} );

test( 'negative control: an entry naming an unknown rule is refused', () => {
	const entry = { id: 'D-1', scope: 'home', node: '*', state: '*', property: 'color', expected: { rule: 'bean-ruling' }, reason: 'x', decided: '2026-11-19 test' };
	assert.throws( () => validate( [ entry ] ), /unknown rule "bean-ruling"/ );
	assert.doesNotThrow( () => validate( [ { ...entry, expected: { rule: 'bean-choice' } } ] ) );
} );

test( 'MUST FAIL: an entry naming several properties in one string is refused; a comma inside quoted words is not', () => {
	const entry = { id: 'D-1', scope: 'home', node: '*', state: '*', property: 'margin-top, padding-top', expected: { rule: 'bean-choice' }, reason: 'x', decided: '2026-11-19 test' };
	assert.throws( () => validate( [ entry ] ), /D-1 names several properties/ );
	assert.doesNotThrow( () => validate( [ { ...entry, property: 'content "Gold, M"' }, { ...entry, id: 'D-2', property: 'margin-top' } ] ) );
} );
