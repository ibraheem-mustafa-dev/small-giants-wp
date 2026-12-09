// A page's first section whose own children stand side by side, two of them worded, with no picture to split them by is a row of
// the page, not a hero (Spec 48 FR-48-6, rules.hero.pageRow). An about page's text beside its list of qualifications, a contact
// page's details beside its form and a shop's title beside its toolbar were each the hero, which has one content column: the
// clone stacked the two columns (MUST FAIL). Negative controls: words in one column, children under one another, a second child
// that is hidden, taken out of the flow or wordless, and a picture beside the words (the split hero) stay the hero.
// Mutation list: tests/skeleton-hero-page-row.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import { fileURLToPath } from 'url';
import { openDb } from '../lib/db.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const db = openDb();
const facts = loadFacts( { db, client: 'fixture-client', repo: REPO } );
const W = [ 375, 768, 1440 ];
const LEFT = { x: 80, y: 120, w: 600, h: 400 };
const RIGHT = { x: 740, y: 120, w: 600, h: 400 };

// main > first section > [ column > (h1, p), second > (its words) ], then a second section. second: { box, position, words, img }.
function heroOf( { box = RIGHT, position = 'static', words = true, img = false, backdrop = null } = {} ) {
	const els = [];
	const add = ( id, parent, tag, text = '', b = { x: 80, y: id * 30, w: 500, h: 24 }, style = '', pos = 'static' ) => {
		const depth = parent ? els.find( ( p ) => p.key === `Root/${ parent }#0` ).depth + 1 : 0;
		els.push( {
			key: `Root/${ id }#0`, parentKey: parent ? `Root/${ parent }#0` : null, depth, tag, template: 'Root', tpl: id, attrs: style ? { style } : {}, words: text, allText: text, membership: [], srcTag: tag, srcOwnText: text,
			snippet: `<${ tag } data-dc-tpl="${ id }">${ text }`, box: Object.fromEntries( W.map( ( w ) => [ w, b ] ) ), visible: Object.fromEntries( W.map( ( w ) => [ w, !! b.w ] ) ), position: Object.fromEntries( W.map( ( w ) => [ w, pos ] ) ),
		} );
	};
	add( 1, null, 'main', '', { x: 0, y: 0, w: 1440, h: 1200 } );
	add( 2, 1, 'section', '', { x: 80, y: 120, w: 1260, h: 400 }, 'display:grid;grid-template-columns:1fr 1fr;gap:60px' );
	add( 3, 2, 'div', '', LEFT );
	add( 4, 3, 'h1', 'Who we are' );
	add( 5, 3, 'p', 'An independent practice on the high street.' );
	if ( img ) {
		add( 6, 2, 'img', '', box );
	} else {
		add( 6, 2, 'div', '', box, '', position );
		// backdrop: { style, w }: a box in the second column painted by its style (a gallery's main image drawn as a background).
		backdrop && add( 9, 6, 'div', '', { ...box, w: backdrop.w ?? box.w }, backdrop.style );
		words && add( 7, 6, 'p', 'Registered since 1998.', box );
		words && add( 8, 6, 'p', 'Open six days a week.', box );
	}
	add( 90, 1, 'section', '', { x: 0, y: 600, w: 1440, h: 300 } );
	add( 91, 90, 'h2', 'Visit us', { x: 80, y: 640, w: 500, h: 30 } );
	add( 92, 90, 'p', 'We are beside the library.', { x: 80, y: 690, w: 500, h: 30 } );
	for ( const e of [ ...els ].reverse() ) {
		const parent = els.find( ( p ) => p.key === e.parentKey );
		parent && ( parent.allText = [ parent.allText, e.allText ].filter( Boolean ).join( ' ' ).trim() );
	}
	const r = proposeSkeleton( { inventory: { checks: {}, source: 'fixture', root: 'main', generated: 'fixture', elements: els }, facts, surface: 'fixture', surfaceKind: 'page', surfaceName: 'Fixture', db, calSettings: () => ( {} ) } );
	const all = ( list ) => list.flatMap( ( n ) => [ n, ...all( n.innerBlocks || [] ) ] );
	return { hero: all( r.skeleton ).find( ( n ) => 'sgs/hero' === n.name ) || null, row: r.proposal.rows.find( ( x ) => 'Root/2#0' === x.key ), nodes: all( r.skeleton ) };
}

test( 'MUST FAIL: a first section with words in two columns side by side is a container holding both, not a hero', () => {
	const { hero, row, nodes } = heroOf();
	assert.equal( hero, null );
	assert.equal( row.block, 'sgs/container' );
	const text = JSON.stringify( nodes );
	assert.ok( text.includes( 'Who we are' ) && text.includes( 'Registered since 1998.' ) );
} );

test( 'MUST FAIL: a title beside a shorter toolbar lower down the same row is a row of the page', () => {
	assert.equal( heroOf( { box: { x: 900, y: 480, w: 400, h: 40 } } ).hero, null );
} );

test( 'negative control: worded children under one another are the hero', () => {
	assert.ok( heroOf( { box: { x: 80, y: 520, w: 600, h: 200 } } ).hero );
	assert.ok( heroOf( { box: { x: 740, y: 520, w: 600, h: 200 } } ).hero, 'a child below and to the right is under the first, not beside it' );
} );

test( 'negative control: a second child laid over the first is the hero', () => {
	assert.ok( heroOf( { box: { x: 300, y: 200, w: 600, h: 200 } } ).hero );
} );

test( 'negative control: a second child that is not drawn, is out of the flow or holds no words does not make a row', () => {
	assert.ok( heroOf( { box: { x: 740, y: 120, w: 0, h: 400 } } ).hero, 'not drawn' );
	assert.ok( heroOf( { position: 'absolute' } ).hero, 'out of the flow' );
	assert.ok( heroOf( { words: false } ).hero, 'wordless' );
} );

// A product page's gallery draws its main image as a box's background image bound to the draft's data (Mama's product page): that
// is a picture filling a column, so the section is not a row of the page and the buy box later takes it as the owner's site
// builds it (its information blocks directly inside), where the row kept the information column as a container.
test( 'MUST FAIL: a column whose box paints a background image (bound or a url) is a picture to split by, not a row', () => {
	assert.ok( heroOf( { backdrop: { style: 'aspect-ratio:1 / 1;background-image:{{ mainImg }};background-size:cover' } } ).hero, 'bound image' );
	assert.ok( heroOf( { backdrop: { style: 'background:url(photo.jpg) center / cover' } } ).hero, 'url in the shorthand' );
} );

test( 'negative control: a background colour, a gradient or a thumbnail-sized background image leaves the row a row', () => {
	assert.equal( heroOf( { backdrop: { style: 'aspect-ratio:1 / 1;background:#F3F0EB' } } ).hero, null, 'colour' );
	assert.equal( heroOf( { backdrop: { style: 'background-image:linear-gradient(#fff,#000)' } } ).hero, null, 'gradient' );
	assert.equal( heroOf( { backdrop: { style: 'background-image:{{ thumb }}', w: 40 } } ).hero, null, 'thumbnail' );
} );

test( 'negative control: a picture beside the words is the split hero', () => {
	assert.equal( heroOf( { img: true } ).hero?.attributes.variant, 'split' );
} );
