// Spec 48 FR-48-92, Spec 27 FR-27-PS1: a choice the shopper picks several options of is the product's pick group, its flags
// read from the draft's handler (lib/catalogue-picks.mjs, lib/catalogue-read.mjs). MUST FAIL before the pick group: the
// multi-choice was a `multi-choice` gap row and the product carried no `picks`. Negative controls: a capped add that refuses
// is `refuse`, a pack divided by anything but the number picked shares nothing, a handler that keeps one pick is no group.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { repoWith } from './fixtures/catalogue/repo.mjs';
import { readCatalogue } from '../lib/catalogue-read.mjs';
import { catalogueProblems } from '../lib/intake-catalogue-run.mjs';

const ROWS = [ { route: 'Shop.dc.html', slug: 'shop', postType: 'shop', collection: 'live' }, { route: 'Item.dc.html', slug: 'product', postType: 'product', collection: 'live', template: 'single-product' } ];
const TOGGLE = 'const togTop = t => { let a = S.tops.slice(); if (a.includes(t)) a = a.filter(x => x !== t); else a.push(t); this.setState({ tops: a }); };';

// The shared fixture with its toppings handler (and an extra render line) replaced.
const read = ( toggle, extra = '' ) => readCatalogue( { client: 'demo', rows: ROWS, repo: repoWith( 'shared', ( dir ) => {
	const file = path.join( dir, 'Item.dc.html' );
	const text = fs.readFileSync( file, 'utf8' );
	assert.ok( text.includes( TOGGLE ) );
	fs.writeFileSync( file, text.replace( TOGGLE, `${ toggle }\n    ${ extra }` ) );
} ) } ).catalogue;
const jar = ( cat ) => cat.products.find( ( p ) => 'jar' === p.draftId );
const rule = ( g ) => g && [ g.least, g.most, g.overflow, g.startWith, g.share ];

const SPLIT = 'const tl = S.tops.map(x => x); const each = tl.map((x, i) => Math.floor(S.pack / tl.length) + (i < S.pack % tl.length ? 1 : 0));';

test( 'a pick list whose handler keeps one pick, drops the oldest past two and splits the pack between the picks is a pick group: least 1, most 2, replace, equal', () => {
	const cat = read( 'const togTop = t => { let a = S.tops.slice(); if (a.includes(t)) { if (a.length > 1) a = a.filter(x => x !== t); } else { a.push(t); if (a.length > 2) a.shift(); } this.setState({ tops: a }); };', SPLIT );
	const [ tops ] = jar( cat ).picks;
	assert.deepEqual( rule( tops ), [ 1, 2, 'replace', 'Nuts', 'equal' ] );
	assert.deepEqual( [ tops.slug, tops.options.map( ( o ) => o.term ) ], [ 'top', [ 'Nuts', 'Seeds', 'Comb' ] ] );
	assert.equal( cat.gaps.some( ( g ) => 'multi-choice' === g.kind ), false );
	assert.deepEqual( catalogueProblems( cat ), [] );
} );

test( 'negative control: a pick refused at the most is refuse; a pack divided by a fixed number shares nothing', () => {
	const cat = read( 'const togTop = t => { let a = S.tops.slice(); if (a.includes(t)) a = a.filter(x => x !== t); else { if (a.length >= 2) return; a.push(t); } this.setState({ tops: a }); };', 'const half = Math.floor(S.pack / 2) + S.pack % 2;' );
	assert.deepEqual( rule( jar( cat ).picks[ 0 ] ), [ 1, 2, 'refuse', 'Nuts', 'none' ] );
} );

test( 'negative control: a handler that keeps one pick at a time is no pick group, and says so', () => {
	const cat = read( 'const togTop = t => { this.setState({ tops: [t] }); };' );
	assert.equal( jar( cat ).picks, undefined );
	assert.match( cat.gaps.find( ( g ) => 'multi-choice' === g.kind ).detail, /takes 1 pick at a time/ );
} );

test( "Mama's Build your Zookie flavours: the product page's handler and split give the finished site's group, starting with the draft's own first flavour", () => {
	const repo = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..' );
	const map = JSON.parse( fs.readFileSync( path.join( repo, 'sites', 'mamas-munches-redesign', 'build', 'page-map.json' ), 'utf8' ) );
	const cat = readCatalogue( { repo, client: 'mamas-munches-redesign', rows: map.rows || map } ).catalogue;
	const zookies = cat.products.find( ( p ) => 'zookies' === p.draftId );
	assert.deepEqual( zookies.picks.map( ( g ) => [ g.slug, g.options.length, ...rule( g ) ] ), [ [ 'flavour', 11, 1, 3, 'replace', 'Strawberry', 'equal' ] ] );
	assert.deepEqual( zookies.attributes.map( ( a ) => a.slug ), [ 'pack-size', 'base', 'chip' ] );
} );
