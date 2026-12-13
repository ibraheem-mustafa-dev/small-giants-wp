// R196 (IN-176): a timeline whose cards each set the picture beside the words takes the block's side card layout (contentLayout same-side, the words
// first when the draft puts them first: contentSide start). The draft's pinned heritage track (Indus Our Story, Root/444#0) draws five wide cards
// (about 900px), each a text column on the left and a photo on the right; the clone drew the photo above the text because nothing wrote the layout.
// Pure functions over the saved inventory slice (tests/fixtures/fix-R067) and the rule in data/skeleton-decisions.json `rules.listArrangement`.
// Mutation list: tests/skeleton-side-card.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decisionsProblems } from '../lib/skeleton-facts.mjs';
import { inventoryModel } from '../lib/skeleton-model.mjs';
import { pictureBesideWords, listArrangement } from '../lib/skeleton-arrangement.mjs';
import { facts, REPO } from './fixtures/skeleton-widgets/build.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const RULE = JSON.parse( fs.readFileSync( path.join( HERE, '..', 'data', 'skeleton-decisions.json' ), 'utf8' ) ).rules.listArrangement;
const m = inventoryModel( JSON.parse( fs.readFileSync( path.join( HERE, 'fixtures', 'fix-R067', 'indus-story-heritage.inventory.json' ), 'utf8' ) ) );
const pictureIn = ( x ) => /^(image-slot|img|picture)$/.test( x.tag ) || m.blockKids( x ).some( pictureIn );
const items = m.blockKids( m.byKey[ 'Root/444#0' ] );
const args = ( over = {} ) => ( { rule: RULE, block: 'sgs/timeline', items, box: m.box, parts: m.blockKids, pictureIn, ...over } );

test( 'MUST FAIL: the pinned heritage cards (text left, photo right, one row) take the side layout with the words first', () => {
	assert.equal( items.length, 5 );
	assert.deepEqual( listArrangement( args() ), { orientation: 'horizontal', contentLayout: 'same-side', contentSide: 'start' } );
} );

test( 'the rule names the side layout and the words-first side of the timeline', () => {
	assert.deepEqual( RULE.blocks[ 0 ].sideCard, { setting: 'contentLayout', value: 'same-side', textFirst: { setting: 'contentSide', value: 'start' } } );
	assert.deepEqual( decisionsProblems( facts( REPO ) ).filter( ( p ) => /listArrangement/.test( p ) ), [] );
} );

test( 'MUST FAIL: a sideCard naming a value the setting does not have is a decisions problem', () => {
	const bad = ( sideCard ) => {
		const f = facts( REPO );
		f.decisions.rules.listArrangement = { blocks: [ { block: 'sgs/timeline', setting: 'orientation', value: 'horizontal', sideCard } ] };
		return decisionsProblems( f ).filter( ( p ) => /listArrangement/.test( p ) );
	};
	assert.equal( bad( { setting: 'contentLayout', value: 'sideways' } ).length, 1 );
	assert.equal( bad( { setting: 'contentLayout', value: 'same-side', textFirst: { setting: 'contentSide', value: 'middle' } } ).length, 1 );
	assert.equal( bad( { setting: 'contentLayout', value: 'same-side', textFirst: { setting: 'contentSide', value: 'start' } } ).length, 0 );
} );

test( 'a picture first (left of the words) is the side layout with the block\'s own picture-first side (negative control: no contentSide written)', () => {
	const swapped = new Map( items.map( ( it ) => [ it, m.blockKids( it ) ] ) );
	const flip = ( it ) => swapped.get( it ).map( ( k ) => ( { ...k, box: { 1440: { ...m.box( k ), x: pictureIn( k ) ? 100 : 600 } } } ) );
	const r = listArrangement( args( { parts: ( x ) => ( swapped.has( x ) ? flip( x ) : m.blockKids( x ) ) } ) );
	assert.equal( r.contentLayout, 'same-side' );
	assert.equal( r.contentSide, undefined );
} );

test( 'negative controls: a picture above its words, a card with no picture, mixed cards and a rule without sideCard take no side layout', () => {
	const [ text, pic ] = m.blockKids( items[ 0 ] );
	const above = ( it ) => [ text, pic ].map( ( k, i ) => ( { ...k, box: { 1440: { x: 100, y: 100 + i * 500, w: 400, h: 300 } } } ) ).filter( () => it );
	assert.equal( pictureBesideWords( { items, parts: above, pictureIn, box: m.box } ), null, 'stacked picture and words' );
	assert.equal( pictureBesideWords( { items, parts: ( it ) => m.blockKids( it ).filter( ( k ) => ! pictureIn( k ) ), pictureIn, box: m.box } ), null, 'no picture in the cards' );
	const mixed = ( it ) => ( it === items[ 0 ] ? above( it ) : m.blockKids( it ) );
	assert.equal( pictureBesideWords( { items, parts: mixed, pictureIn, box: m.box } ), null, 'one card stacked' );
	assert.equal( pictureBesideWords( { items: items.slice( 0, 1 ), parts: m.blockKids, pictureIn, box: m.box } ), null, 'one card is no row of cards' );
	const noSide = { blocks: [ { ...RULE.blocks[ 0 ], sideCard: undefined } ] };
	assert.deepEqual( listArrangement( args( { rule: noSide } ) ), { orientation: 'horizontal' } );
	assert.deepEqual( listArrangement( args( { parts: null, pictureIn: null } ) ), { orientation: 'horizontal' }, 'no reader for the cards, no side layout' );
} );

// ---- through the skeleton writer: a client-decided timeline whose units each hold words and a picture ----
import { N, find } from './fixtures/skeleton-widgets/build.mjs';
import { runWidgets } from './fix-skeleton-helper.mjs';
const LOGIC = `class Component { renderVals() { return { ms: [ { year: '1962', title: 'A shop' }, { year: '1972', title: 'Formed' }, { year: '1975', title: 'Packing' } ] }; } }`;
const page = () => N( 'section', {}, [ N( 'div', { style: 'display:grid' }, [ N( 'article', { loop: { list: 'ms', as: 'm', copies: 3 }, row: true, box: [ 400, 200 ] }, [
	N( 'div', { words: ( c ) => [ '1962 A shop', '1972 Formed', '1975 Packing' ][ c ], text: 'm.title' } ), N( 'img', { attrs: { src: 'a.jpg', alt: '' } } ),
] ) ] ) ] );
const decided = { surfaces: { fixture: { 'Root/2#0': { block: 'sgs/timeline' } } } };
// Places each card's two children side by side (words at x, the picture at the other side) at every width.
const place = ( textX, picX ) => ( inv ) => inv.elements.filter( ( e ) => 'div' === e.tag && 'article' === inv.elements.find( ( p ) => p.key === e.parentKey )?.tag || 'img' === e.tag ).forEach( ( e ) => {
	const x = 'img' === e.tag ? picX : textX;
	const art = inv.elements.find( ( p ) => p.key === e.parentKey );
	for ( const w of [ 375, 768, 1440 ] ) {
		e.box[ w ] = { x: art.box[ w ].x + x, y: art.box[ w ].y, w: 180, h: 150 };
	}
} );
const timeline = ( r ) => find( r.skeleton, ( x ) => 'sgs/timeline' === x.name )[ 0 ];

test( 'MUST FAIL: a decided timeline whose cards put words left and picture right takes same-side with the words first; picture first takes same-side only; stacked cards keep the default', () => {
	const words = timeline( runWidgets( page(), LOGIC, { clientDecisions: decided, mutate: place( 0, 200 ) } ) ).attributes;
	assert.deepEqual( [ words.orientation, words.contentLayout, words.contentSide ], [ 'horizontal', 'same-side', 'start' ] );
	const pic = timeline( runWidgets( page(), LOGIC, { clientDecisions: decided, mutate: place( 200, 0 ) } ) ).attributes;
	assert.deepEqual( [ pic.orientation, pic.contentLayout, pic.contentSide ], [ 'horizontal', 'same-side', undefined ] );
	const stacked = timeline( runWidgets( page(), LOGIC, { clientDecisions: decided } ) ).attributes;
	assert.deepEqual( [ stacked.orientation, stacked.contentLayout ], [ 'horizontal', undefined ], 'the fixture\'s own boxes stack the words over the picture' );
	const own = timeline( runWidgets( page(), LOGIC, { clientDecisions: { surfaces: { fixture: { 'Root/2#0': { block: 'sgs/timeline', attributes: { contentLayout: 'alternating' } } } } }, mutate: place( 0, 200 ) } ) ).attributes;
	assert.equal( own.contentLayout, 'alternating', 'a decision\'s own value wins' );
} );

test( 'negative controls: cards that put the picture on different sides, and a card of two pictures with no words, take no side layout', () => {
	const flipFirst = ( it ) => m.blockKids( it ).map( ( k ) => ( it === items[ 0 ] ? { ...k, box: { 1440: { ...m.box( k ), x: pictureIn( k ) ? 100 : 700 } } } : k ) );
	assert.equal( pictureBesideWords( { items, parts: flipFirst, pictureIn, box: m.box } ), null, 'one card the other way round' );
	const twoPictures = ( it ) => [ 0, 1 ].map( ( i ) => ( { key: `${ it.key }/p${ i }`, tag: 'img', box: { 1440: { x: i * 300, y: 100, w: 200, h: 200 } } } ) );
	assert.equal( pictureBesideWords( { items, parts: twoPictures, pictureIn: ( x ) => 'img' === x.tag || pictureIn( x ), box: m.box } ), null );
} );
