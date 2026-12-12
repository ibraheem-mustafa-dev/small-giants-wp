// The Indus article's "More from the blog" card, run through the real resolver (lib/fill-resolve-element.mjs::fillElement and
// ownerKeeps) on the real framework DB with a synthetic calibration: the card link states `border-radius: 22px` and its picture box
// (inside it, overflow hidden) shows `0px`; the picture box states `aspect-ratio: 3 / 2` inside a wrapper that shows `auto`.
// The post grid's radius setting holds 22px and its ratio setting holds 3 / 2, whichever element is read first (Indus register IN-136).
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const CARD = '.sgs-post-grid__inner > .sgs-post-grid__card:nth-of-type(1)';
const BOX = `${ CARD } > .sgs-post-grid__image-link`;
const IMG = `${ BOX } > .sgs-post-grid__image`;
const paint = ( styles ) => Object.fromEntries( THREE.map( ( w ) => [ w, { display: 'block', ...styles } ] ) );
const at = ( slots, property ) => ( { slot: slots[ 0 ], slots, property, state: null, forms: [], transform: null, reachedAt: THREE, effects: [], variants: [ 0 ] } );
const CAL = {
	block: 'sgs/post-grid',
	// The block's own look: a 12px card and a 16 / 9 picture, so a draft's 0px and `auto` differ from it and are written.
	elements: { '': paint( {} ), [ CARD ]: paint( { 'border-radius': '12px' } ), [ BOX ]: paint( { 'aspect-ratio': '16 / 9' } ), [ IMG ]: paint( { 'border-radius': '12px', 'aspect-ratio': '16 / 9' } ) },
	settings: { cardRadius: at( [ IMG, CARD ], 'border-radius' ), imageRatio: at( [ IMG, BOX ], 'aspect-ratio' ) },
	discovered: {},
};
const snap = ( styles ) => ( { styles: { display: 'block', ...styles }, pseudo: {}, rect: { x: 0, y: 0, w: 292, h: 210 }, inFlow: true, words: '', href: null, layoutChildren: 1 } );
// card: the radius the card link states; box and picture: the radius and the ratio each shows.
function run( { card = '22px', box = { r: '0px', ratio: 'auto' }, img = { r: '0px', ratio: '3 / 2' }, order = [ CARD, BOX, IMG ], radiusAt = [ IMG, CARD ] } = {} ) {
	const slots = Object.fromEntries( order.map( ( s, i ) => [ s, `draft-${ i }` ] ) );
	const skeleton = [ { name: 'sgs/post-grid', draftRef: 'grid', draftSlots: slots, attributes: {}, innerBlocks: [] } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'pg' );
	const read = { [ CARD ]: { 'border-radius': card }, [ BOX ]: { 'border-radius': box.r, 'aspect-ratio': box.ratio }, [ IMG ]: { 'border-radius': img.r, 'aspect-ratio': img.ratio } };
	const widths = Object.fromEntries( [ 375, 768, 1024, 1440, 1920 ].map( ( w ) => [ w, { '0:': snap( {} ), ...Object.fromEntries( Object.entries( read ).map( ( [ s, st ] ) => [ `0:${ s }`, snap( st ) ] ) ) } ] ) );
	const reads = { widths, declared: Object.fromEntries( Object.keys( widths ).map( ( w ) => [ w, {} ] ) ), sweep: {}, origin: 'http://127.0.0.1:1' };
	const out = fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: () => ( { ...CAL, settings: { ...CAL.settings, cardRadius: at( radiusAt, 'border-radius' ) } } ), ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return { attrs: tree[ 0 ].attributes, out };
}

for ( const order of [ [ CARD, BOX, IMG ], [ IMG, BOX, CARD ], [ BOX, CARD, IMG ] ] ) {
	test( `the card keeps its 22px radius and the picture its 3 / 2 ratio when the draft elements are given as ${ order.map( ( s ) => s.split( ' > ' ).length ).join( ', ' ) }`, () => {
		const { attrs } = run( { order } );
		assert.deepEqual( attrs.cardRadius, { desktop: '22px' }, `cardRadius is ${ JSON.stringify( attrs.cardRadius ) }` );
		assert.deepEqual( attrs.imageRatio, { desktop: '3 / 2' }, `imageRatio is ${ JSON.stringify( attrs.imageRatio ) }` );
	} );
}

test( 'controls: two stated values of one setting keep the old ranking (the first read stays), and a draft that shows no radius at all writes its 0px', () => {
	assert.deepEqual( run( { card: '0px', img: { r: '0px', ratio: '3 / 2' } } ).attrs.cardRadius, { desktop: '0px' }, 'a draft whose card and picture both show no radius is written as the 0px it is, not left to the block\'s 12px' );
	assert.deepEqual( run( { card: '22px', img: { r: '8px', ratio: '3 / 2' }, order: [ CARD, BOX, IMG ] } ).attrs.cardRadius, { desktop: '22px' }, 'the card was read first and stays' );
	assert.deepEqual( run( { card: '22px', img: { r: '8px', ratio: '3 / 2' }, order: [ IMG, BOX, CARD ] } ).attrs.cardRadius, { desktop: '8px' }, 'the picture was read first and stays' );
	assert.deepEqual( run( { box: { r: '0px', ratio: '16 / 9' }, img: { r: '0px', ratio: '3 / 2' }, order: [ BOX, IMG, CARD ] } ).attrs.imageRatio, { desktop: '3 / 2' }, 'two stated ratios keep the element the setting sits on, here the picture, read second' );
} );
