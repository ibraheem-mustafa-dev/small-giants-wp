// Spec 48 FR-48-116: the product page's per-product texts (catalogue.json `texts`, lib/catalogue-texts.mjs) are written by the
// catalogue step as one product meta each on a product the route made, read back, and a fresh read plans nothing. The step's
// read and write PHP runs under php against the stand-in WooCommerce (tests/fixtures/catalogue/php-shop.mjs). Tests marked MUST FAIL
// fail on the catalogue step before the texts. Needs `php` on PATH.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { catalogueProblems } from '../lib/intake-catalogue-run.mjs';
import { run, seed, setup, shop } from './fixtures/catalogue/php-shop.mjs';

const TEXTS = { _sgs_pt_432_2: { element: 'Root/432#2', values: { jar: '58 mm', box: '52 mm' } } };
const withTexts = ( repo, catalogue, texts ) => {
	const next = { ...catalogue, texts };
	fs.writeFileSync( path.join( repo, 'sites', 'demo', 'build', 'catalogue.json' ), `${ JSON.stringify( next, null, 2 ) }\n` );
	return next;
};

test( 'the schema takes texts keyed by a product meta key and refuses a key outside that form', () => {
	const { catalogue } = setup();
	assert.deepEqual( catalogueProblems( { ...catalogue, texts: TEXTS } ), [] );
	assert.ok( catalogueProblems( { ...catalogue, texts: { 'price': TEXTS._sgs_pt_432_2 } } ).length > 0, 'a key that is no _sgs_pt_ meta is refused' );
} );

test( 'MUST FAIL: a product the route made takes its text as the meta, the plan names it, the read gives it back, and a fresh read plans 0', () => {
	const { repo, catalogue } = setup();
	withTexts( repo, catalogue, TEXTS );
	const s = shop( seed() );
	const dry = run( repo, s.runPhp, false );
	assert.match( dry.out.find( ( l ) => /^ {2}complete jar:/.test( l ) ) || '', /1 product page text \(_sgs_pt_432_2\)/, dry.out.join( '\n' ) );
	const done = run( repo, s.runPhp, true );
	assert.equal( done.code, 0, done.out.join( '\n' ) );
	assert.equal( s.state().posts[ 50 ].meta._sgs_pt_432_2, '58 mm', 'the jar holds its own text, not the box\'s' );
	assert.ok( done.out.some( ( l ) => /a fresh read plans 0/.test( l ) ), done.out.join( '\n' ) );
} );

test( 'a changed text is written again on a product the route made, and a product another hand made keeps its own', () => {
	const { repo, catalogue } = setup();
	withTexts( repo, catalogue, TEXTS );
	const own = shop( seed( { extra: { meta: { _sgs_draft_product: 'jar', _sgs_pt_432_2: '56 mm' } } } ) );
	run( repo, own.runPhp, true );
	assert.equal( own.state().posts[ 50 ].meta._sgs_pt_432_2, '58 mm' );
	const other = shop( seed( { sku: 'someone-elses-sku', extra: { meta: { _sgs_draft_product: 'jar', _sgs_pt_432_2: '56 mm' } } } ) );
	run( repo, other.runPhp, true );
	assert.equal( other.state().posts[ 50 ].meta._sgs_pt_432_2, '56 mm' );
} );

test( 'a catalogue with no texts writes none and plans none', () => {
	const { repo } = setup();
	const s = shop( seed() );
	const done = run( repo, s.runPhp, true );
	assert.equal( done.code, 0, done.out.join( '\n' ) );
	assert.ok( ! Object.keys( s.state().posts[ 50 ].meta ).some( ( k ) => k.startsWith( '_sgs_pt_' ) ) );
} );

const hash = ( v ) => crypto.createHash( 'sha256' ).update( v ).digest( 'hex' );
const wrote = ( value ) => JSON.stringify( { _sgs_pt_432_2: hash( value ) } );

test( 'MUST FAIL: a text a person changed since the step wrote it is left, listed and plans nothing', () => {
	const { repo, catalogue } = setup();
	withTexts( repo, catalogue, TEXTS );
	const s = shop( seed( { extra: { meta: { _sgs_draft_product: 'jar', _sgs_pt_432_2: '99 mm', _sgs_draft_texts: wrote( '56 mm' ) } } } ) );
	const done = run( repo, s.runPhp, true );
	assert.equal( done.code, 0, done.out.join( '\n' ) );
	assert.equal( s.state().posts[ 50 ].meta._sgs_pt_432_2, '99 mm' );
	assert.ok( done.out.some( ( l ) => /jar: product 50 page text _sgs_pt_432_2 was changed on the site/.test( l ) ), done.out.join( '\n' ) );
	assert.ok( done.out.some( ( l ) => /a fresh read plans 0/.test( l ) ), done.out.join( '\n' ) );
} );

test( 'MUST FAIL: a text the step wrote and nobody touched takes the draft\'s new one, and the step records what it now holds', () => {
	const { repo, catalogue } = setup();
	withTexts( repo, catalogue, TEXTS );
	const s = shop( seed( { extra: { meta: { _sgs_draft_product: 'jar', _sgs_pt_432_2: '56 mm', _sgs_draft_texts: wrote( '56 mm' ) } } } ) );
	run( repo, s.runPhp, true );
	assert.equal( s.state().posts[ 50 ].meta._sgs_pt_432_2, '58 mm' );
	assert.equal( s.state().posts[ 50 ].meta._sgs_draft_texts, wrote( '58 mm' ) );
} );

test( 'MUST FAIL: a text that already matches, with no record yet, is recorded by the next run', () => {
	const { repo, catalogue } = setup();
	withTexts( repo, catalogue, TEXTS );
	const s = shop( seed( { extra: { meta: { _sgs_draft_product: 'jar', _sgs_pt_432_2: '58 mm' } } } ) );
	const done = run( repo, s.runPhp, true );
	assert.equal( done.code, 0, done.out.join( '\n' ) );
	assert.equal( s.state().posts[ 50 ].meta._sgs_draft_texts, wrote( '58 mm' ) );
} );
