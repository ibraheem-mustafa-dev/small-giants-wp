// Spec 48 FR-48-92: a choice is named by what the draft shows for it (lib/catalogue-labels.mjs): the code's own label, else the heading
// above its options, its slug staying the short one the key gives. The export is the shared catalogue fixture, whose product page
// draws the grain, the toppings and the amounts with no heading until a test gives it one.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { repoWith } from './fixtures/catalogue/repo.mjs';
import { readCatalogue } from '../lib/catalogue-read.mjs';

const ROWS = [ { route: 'Shop.dc.html', slug: 'shop', postType: 'shop', collection: 'live' }, { route: 'Item.dc.html', slug: 'product', postType: 'product', collection: 'live', template: 'single-product' } ];
const GRAINS = '<sc-for list="{{ grains }}" as="o"><button onClick="{{ o.pick }}">{{ o.name }}</button></sc-for>';
const LOGIC = 'const S = this.state,';
const read = ( edits = [] ) => {
	const { catalogue, notes } = readCatalogue( { client: 'demo', rows: ROWS, repo: repoWith( 'shared', ( to ) => {
		const f = path.join( to, 'Item.dc.html' );
		let text = fs.readFileSync( f, 'utf8' );
		for ( const [ from, into ] of edits ) {
			assert.ok( text.includes( from ), `the fixture holds ${ from }` );
			text = text.replace( from, () => into );
		}
		fs.writeFileSync( f, text );
	} ) } );
	const jar = catalogue.products.find( ( p ) => 'jar' === p.draftId );
	return { jar, notes, grain: jar.attributes.find( ( a ) => 'grain' === a.key ), pack: jar.attributes.find( ( a ) => 'pack' === a.key ) };
};

test( 'MUST FAIL: a choice is named by the heading the draft shows above its options, less the step number, and keeps its short slug', () => {
	const { grain, jar, notes } = read( [ [ GRAINS, `<div><div><span>2 · Choose a grain</span><span>One only, please</span></div><div>${ GRAINS }</div></div>` ] ] );
	assert.deepEqual( [ grain.label, grain.slug ], [ 'Choose a grain', 'grain' ], 'the first text of the row above, not the hint beside it' );
	assert.deepEqual( jar.variations[ 0 ].options, { 'pack-size': '6', grain: 'Fine set' } );
	assert.ok( ! notes.some( ( n ) => /choice "grain"/.test( n ) ) );
} );

test( 'MUST FAIL: the code\'s own label for the choice wins over the heading', () => {
	const { grain } = read( [ [ GRAINS, `<p>Choose a grain</p>${ GRAINS }` ], [ LOGIC, `const groups = [ { key: 'grain', label: 'Grain size' }, { key: 'x', label: 'Other' } ];\n    ${ LOGIC }` ] ] );
	assert.deepEqual( [ grain.label, grain.slug ], [ 'Grain size', 'grain' ] );
} );

test( 'negative: a choice the draft names nowhere is named from its key, and a note says so', () => {
	const { grain, notes } = read();
	assert.equal( grain.label, 'Grain' );
	assert.deepEqual( notes.filter( ( n ) => /choice "grain"/.test( n ) ), [ 'choice "grain": neither the code nor the draft\'s template names it, so its attribute is named "Grain" from its key' ] );
} );

test( 'negative: words that are not this choice\'s heading never name it', () => {
	// Another picker's heading, words above a group of two pickers, a control's words, a bound line and a sentence.
	assert.equal( read( [ [ '<sc-for list="{{ packs }}"', '<p>How many</p><sc-for list="{{ packs }}"' ] ] ).grain.label, 'Grain' );
	const pair = ( head ) => [ [ '<sc-for list="{{ packs }}" as="o"><button onClick="{{ o.pick }}">{{ o.n }} {{ o.priceTxt }}</button></sc-for>', '' ], [ GRAINS, `${ head }<div>${ GRAINS }<sc-for list="{{ packs }}" as="o"><button onClick="{{ o.pick }}">{{ o.n }} {{ o.priceTxt }}</button></sc-for></div>` ] ];
	assert.equal( read( pair( '<h2>Build your jar</h2>' ) ).grain.label, 'Grain' );
	assert.equal( read( [ [ GRAINS, `<div><button>Which grain?</button></div>${ GRAINS }` ] ] ).grain.label, 'Grain' );
	assert.equal( read( [ [ GRAINS, `<p>{{ split }} in all</p>${ GRAINS }` ] ] ).grain.label, 'Grain' );
	assert.equal( read( [ [ GRAINS, `<p>Nothing sits on a shelf, so pick a grain and we will pour it</p>${ GRAINS }` ] ] ).grain.label, 'Grain' );
} );

test( 'a pack size keeps the framework\'s own name; a heading naming a Google axis gives the attribute that axis when its key names none', () => {
	assert.equal( read( [ [ '<sc-for list="{{ packs }}"', '<p>How many</p><sc-for list="{{ packs }}"' ] ] ).pack.label, 'Pack size' );
	assert.equal( read( [ [ GRAINS, `<p>Colour</p>${ GRAINS }` ] ] ).grain.variesBy, 'color' );
	assert.equal( read().grain.variesBy, null );
} );
