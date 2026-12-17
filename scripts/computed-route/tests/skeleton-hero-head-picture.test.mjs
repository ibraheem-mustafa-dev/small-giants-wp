// A page's one content element (a post's `<article>`) holding a header with the h1 and its picture, then the body and sidebar side by
// side below it, is the page's wrapper, not a split hero: the picture inside the h1's own child is that child's, and the columns below
// it are the page's content, which the hero's single content column would stack in its left half (R259, Mama's blog post, Spec 48
// FR-48-6, rules.hero.pageWrapper.headPicture). MUST FAIL on the code before: the picture made the wrapper a split hero.
// An image in the post's body, stacked below the header, is the post's content too. Negative controls: a picture beside the h1's content
// (not inside its child, not below it) keeps a section with working columns a hero as before, and a section holding the h1 beside its
// picture with nothing below stays the split hero.
// Mutation list: tests/skeleton-hero-head-picture.mutations.json.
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

// main > first = <first tag> holding what `shape` gives, then a stacked section. shape 'head': first > [ header > (div > h1, p; img), body
// > (text column, sidebar) ] (the post); 'body': the same with an image in the text column; 'beside': first > [ div > h1, p; img beside
// it; body > (text column, sidebar) ]; 'split': first > [ div > h1, p; img ] with nothing below.
function propose( { shape = 'head', tag = 'article' } = {} ) {
	const els = [];
	const add = ( id, parent, t, text = '', b = { x: 80, y: id * 30, w: 500, h: 24 }, style = '' ) => {
		const depth = parent ? els.find( ( p ) => p.key === `Root/${ parent }#0` ).depth + 1 : 0;
		els.push( {
			key: `Root/${ id }#0`, parentKey: parent ? `Root/${ parent }#0` : null, depth, tag: t, template: 'Root', tpl: id, attrs: style ? { style } : {}, words: text, allText: text, membership: [], srcTag: t, srcOwnText: text,
			snippet: `<${ t } data-dc-tpl="${ id }">${ text }`, box: Object.fromEntries( W.map( ( w ) => [ w, b ] ) ), visible: Object.fromEntries( W.map( ( w ) => [ w, !! b.w ] ) ), position: Object.fromEntries( W.map( ( w ) => [ w, 'static' ] ) ),
		} );
	};
	add( 1, null, 'main', '', { x: 0, y: 0, w: 1440, h: 3000 } );
	add( 2, 1, tag, '', { x: 0, y: 120, w: 1440, h: 2000 } );
	if ( [ 'head', 'body' ].includes( shape ) ) {
		add( 3, 2, 'header', '', { x: 0, y: 120, w: 1440, h: 500 }, 'display:grid;grid-template-columns:1fr 1fr' );
		add( 4, 3, 'div', '', { x: 80, y: 120, w: 600, h: 400 } );
		add( 5, 4, 'h1', 'What is in a lactation cookie?' );
		add( 6, 4, 'p', 'Oats, brewer\'s yeast and flaxseed.' );
		add( 7, 3, 'img', '', { x: 740, y: 120, w: 600, h: 400 } );
		add( 8, 2, 'div', '', { x: 140, y: 640, w: 1160, h: 1400 } );
		add( 9, 8, 'div', '', { x: 188, y: 700, w: 720, h: 1300 } );
		add( 10, 9, 'p', 'The ingredients, one by one.', { x: 188, y: 700, w: 720, h: 60 } );
		'body' === shape && add( 13, 9, 'img', '', { x: 188, y: 780, w: 720, h: 400 } );
		add( 11, 8, 'aside', '', { x: 980, y: 700, w: 280, h: 600 } );
		add( 12, 11, 'p', 'About the author.', { x: 980, y: 700, w: 280, h: 60 } );
	} else if ( 'beside' === shape ) {
		add( 3, 2, 'div', '', { x: 80, y: 120, w: 600, h: 400 } );
		add( 4, 3, 'h1', 'Who we are' );
		add( 5, 3, 'p', 'An independent practice on the high street.' );
		add( 7, 2, 'img', '', { x: 740, y: 120, w: 600, h: 400 } );
		add( 8, 2, 'div', '', { x: 80, y: 540, w: 1260, h: 1400 } );
		add( 9, 8, 'div', '', { x: 80, y: 540, w: 800, h: 1300 } );
		add( 10, 9, 'p', 'Our story.', { x: 80, y: 540, w: 800, h: 60 } );
		add( 11, 8, 'aside', '', { x: 960, y: 540, w: 380, h: 600 } );
		add( 12, 11, 'p', 'Opening hours.', { x: 960, y: 540, w: 380, h: 60 } );
	} else {
		add( 3, 2, 'div', '', { x: 80, y: 120, w: 600, h: 400 } );
		add( 4, 3, 'h1', 'Who we are' );
		add( 5, 3, 'p', 'An independent practice on the high street.' );
		add( 7, 2, 'img', '', { x: 740, y: 120, w: 600, h: 400 } );
	}
	add( 90, 1, 'section', '', { x: 0, y: 2200, w: 1440, h: 300 } );
	add( 91, 90, 'p', 'Visit us.', { x: 80, y: 2240, w: 500, h: 30 } );
	for ( const e of [ ...els ].reverse() ) {
		const parent = els.find( ( p ) => p.key === e.parentKey );
		parent && ( parent.allText = [ parent.allText, e.allText ].filter( Boolean ).join( ' ' ).trim() );
	}
	const log = console.log;
	console.log = () => {};
	try {
		const r = proposeSkeleton( { inventory: { checks: {}, source: 'fixture', root: 'main', generated: 'fixture', elements: els }, facts, surface: 'fixture', surfaceKind: 'page', surfaceName: 'Fixture', db, calSettings: () => ( {} ) } );
		return { row: ( key ) => r.proposal.rows.find( ( x ) => key === x.key ), heroes: r.proposal.rows.filter( ( x ) => 'sgs/hero' === x.block ).map( ( x ) => x.key ) };
	} finally {
		console.log = log;
	}
}

test( 'MUST FAIL: an article holding a header with the h1 and its picture, then body and sidebar side by side, is a container, not a split hero', () => {
	const { row, heroes } = propose();
	assert.equal( row( 'Root/2#0' ).block, 'sgs/container', `the article was proposed as ${ row( 'Root/2#0' ).block }` );
	assert.ok( ! heroes.includes( 'Root/2#0' ) );
} );

test( 'MUST FAIL: the same shape under any element is a wrapper, not a hero (no tag carve-out)', () => {
	assert.ok( ! propose( { tag: 'section' } ).heroes.includes( 'Root/2#0' ) );
	assert.ok( ! propose( { tag: 'div' } ).heroes.includes( 'Root/2#0' ) );
} );

test( 'MUST FAIL: an image in the body below the header does not make the wrapper a split hero either', () => {
	assert.ok( ! propose( { shape: 'body' } ).heroes.includes( 'Root/2#0' ) );
} );

test( 'negative control: a picture beside the h1\'s content, with working columns below, keeps the section a hero', () => {
	assert.deepEqual( propose( { shape: 'beside' } ).heroes, [ 'Root/2#0' ] );
} );

test( 'negative control: the h1 beside its picture with nothing below is the split hero', () => {
	const { row, heroes } = propose( { shape: 'split' } );
	assert.deepEqual( heroes, [ 'Root/2#0' ] );
	assert.equal( row( 'Root/2#0' ).block, 'sgs/hero' );
} );
