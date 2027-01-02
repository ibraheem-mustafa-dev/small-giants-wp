// The rulings for every site a writing step obeys (data/agreed-everywhere.json, `for: "writing"`).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { everySite, fillLedger } from '../lib/ledger.mjs';
import { clientLedger, ledgerMatch } from '../lib/apply-ledger.mjs';
import { unruledRows } from '../lib/fill-rulings.mjs';
import { agreed } from '../lib/after-clone-judge.mjs';
import { everywhere } from '../lib/after-clone-agreed.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
// The four tints one clone's Fill wrote as Custom CSS on the cards of a home page, as its report names them.
const TINTS = JSON.parse( fs.readFileSync( path.join( HERE, 'fixtures', 'product-photo-tint-rows.json' ), 'utf8' ) );
const tmp = () => fs.mkdtempSync( path.join( os.tmpdir(), 'every-site-' ) );
const ruled = ( rows ) => unruledRows( { rows, entries: fillLedger( path.join( tmp(), 'divergences.json' ), 'home' ).entries() } );

test( 'a colour filter on a product card\'s picture is left unwritten on a site with no ruling of its own', () => {
	const { rows, held } = ruled( TINTS );
	assert.equal( rows.length, 0 );
	assert.deepEqual( [ ...new Set( held.map( ( h ) => h.id ) ) ], [ 'product-photo-tint' ] );
} );

test( 'another property on the same picture, and a filter on another block\'s picture, are still written', () => {
	const other = { ...TINTS[ 0 ], property: 'border-radius', css: '& .sgs-media-el { border-radius: 4px; }' };
	const hero = { ...TINTS[ 0 ], block: 'sgs/hero', slot: '.sgs-hero__media .sgs-media-el' };
	assert.deepEqual( ruled( [ other, hero ] ).rows, [ other, hero ] );
} );

test( 'a draft nobody built: any filter on any card of any page is held, by the applier and the after-clone check too', () => {
	const row = { node: 'cr-ref-lookbook-3', block: 'sgs/product-card', slot: '.sgs-product-card__image', property: 'filter', state: null };
	assert.equal( ruled( [ row ] ).rows.length, 0 );
	const build = tmp();
	fs.mkdirSync( path.join( build, 'qa' ) );
	assert.equal( ledgerMatch( clientLedger( build ), { ref: row.node, surface: 'lookbook', block: 'sgs/product-card', prop: 'filter', part: 'image' } ), 'product-photo-tint' );
	const seen = { ref: row.node, what: 'filter', block: 'sgs-product-card', part: 'sgs-product-card__image', name: 'photo', kind: 'picture', draft: 'sepia(0.4)', clone: 'none' };
	assert.equal( agreed( everySite( 'writing' ), seen, { width: 1440, state: 'rest' } )?.id, 'product-photo-tint' );
} );

test( 'the after-clone check\'s own entries rule no write', () => {
	assert.ok( everywhere().length && everywhere().every( ( e ) => 'comparing' === e.for ) );
	assert.deepEqual( everySite( 'writing' ).map( ( e ) => e.id ), [ 'product-photo-tint' ] );
} );

test( 'an entry that does not say what it is for, and one for writing that no writing step can match, are refused', () => {
	const file = path.join( tmp(), 'list.json' );
	const said = { id: 't', for: 'writing', reason: 'r', node: '*', block: 'sgs/product-card', part: '*', state: '*', property: 'filter', expected: { rule: 'real-data' }, decided: '2027-01-02 a ruling' };
	const refused = ( entry, why ) => {
		fs.writeFileSync( file, JSON.stringify( [ entry ] ) );
		assert.throws( () => everySite( 'writing', file ), why );
	};
	refused( { ...said, for: undefined }, /say what each of these is for/ );
	refused( { ...said, property: 'stand-in photo tint' }, /no writing step can match t/ );
	refused( { ...said, block: undefined }, /no writing step can match t/ );
	refused( { ...said, surfaces: [ 'product' ] }, /no writing step can match t/ );
	fs.writeFileSync( file, JSON.stringify( [ said ] ) );
	assert.equal( everySite( 'writing', file ).length, 1 );
} );
