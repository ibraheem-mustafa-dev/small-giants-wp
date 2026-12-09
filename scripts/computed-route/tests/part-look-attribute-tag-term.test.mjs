// Part-look names the term a product card's attribute tag stands for (EC-098): the tag's words are a term of one of the catalogue's
// attributes, and the card's attributeTagTaxonomy and attributeTagTerm take that attribute's taxonomy and the term's slug. Before, no
// rule chose them, so the card showed its tag switch on with no term and every product matched nothing: no tag printed. Planted reads
// and a planted catalogue; no site, no draft, no browser.
// Run: SGS_NO_SITE=1 node --test tests/part-look-attribute-tag-term.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { attributeTerms, evaluateModes } from '../lib/part-look-modes.mjs';

const DATA = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', 'data' );
const MODES = JSON.parse( fs.readFileSync( path.join( DATA, 'part-look-modes.json' ), 'utf8' ) ).blocks[ 'sgs/product-card' ].rules;
const ROWS = [ 'attributeTagTaxonomy', 'attributeTagTerm', 'showAttributeTag' ].map( ( attr_name ) => ( { attr_name } ) );
const CATALOGUE = { facets: [
	{ slug: 'style', terms: [ { name: 'Aviator' }, { name: 'Round' } ] },
	{ slug: 'polarised', terms: [ { name: 'Polarised' } ] },
] };
const reads = ( ...texts ) => ( { attributeTag: { 1440: texts.map( ( text ) => ( { text } ) ), 375: texts.map( ( text ) => ( { text } ) ) } } );
const run = ( r, catalogue = CATALOGUE ) => evaluateModes( { block: 'sgs/product-card', rules: MODES, rows: ROWS, reads: r, terms: attributeTerms( catalogue ) } );
const written = ( r ) => Object.fromEntries( r.writes.map( ( w ) => [ w.attr, w.value ] ) );

test( 'MUST FAIL: the tag\'s words that are one catalogue attribute term write that attribute and the term\'s slug', () => {
	const r = run( reads( 'Polarised', 'Polarised' ) );
	assert.equal( written( r ).attributeTagTaxonomy, 'pa_polarised' );
	assert.equal( written( r ).attributeTagTerm, 'polarised' );
	assert.match( r.writes.find( ( w ) => 'attributeTagTerm' === w.attr ).evidence, /pa_polarised\/polarised/ );
	// The words are matched without their case or the marks round them.
	assert.equal( written( run( reads( ' POLARISED ' ) ) ).attributeTagTerm, 'polarised' );
	// The slug is the term's name as WooCommerce slugs it.
	assert.equal( written( run( reads( 'Rose Gold' ), { facets: [ { slug: 'colour', terms: [ { name: 'Rose Gold' } ] } ] } ) ).attributeTagTerm, 'rose-gold' );
} );

test( 'negative controls: no term, two terms, different words or no tag drawn write neither setting', () => {
	const none = run( reads( 'New in' ) );
	assert.deepEqual( [ written( none ).attributeTagTaxonomy, written( none ).attributeTagTerm ], [ undefined, undefined ] );
	assert.ok( none.gaps.some( ( g ) => 'attributeTagTerm' === g.setting && /no catalogue attribute term/.test( g.what ) ) );
	const two = run( reads( 'Round' ), { facets: [ { slug: 'style', terms: [ { name: 'Round' } ] }, { slug: 'lens', terms: [ { name: 'round' } ] } ] } );
	assert.equal( written( two ).attributeTagTerm, undefined );
	assert.ok( two.gaps.some( ( g ) => /two or more catalogue terms/.test( g.what ) ) );
	assert.equal( written( run( reads( 'Polarised', 'Aviator' ) ) ).attributeTagTerm, undefined, 'copies saying different things name no one term' );
	assert.equal( run( {} ).settings.attributeTagTerm.code, 'notDrawn' );
	assert.equal( written( run( reads( 'Polarised' ), null ) ).attributeTagTerm, undefined, 'a client with no catalogue writes none' );
} );
