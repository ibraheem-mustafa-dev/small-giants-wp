// R076: an absolutely placed worded box in a positioned stage is a decoration layer outside a hero too. Mama's Gifts "Dear Aisha" note (Root/29#0:
// right 0, bottom 0, width 56%, rotate 4deg) sits in a picture stage whose pictures are already decorationLayer; it got the generic wrapper container
// (confidence 0.75), so its absolute position was lost and it sat in flow.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, propose, rowAt, db, REPO, CLIENTS } from './fix-skeleton-helper.mjs';
import { loadFacts, decisionsProblems } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';

test( 'R076: the absolutely placed note Root/29#0 is a decoration layer (rule decorationLayer), as its sibling pictures are', () => {
	const r = propose( fixture( 'fix-R076', 'mamas-gifts-stage.inventory.json' ), { client: 'mamas', surface: 'gifts' } );
	assert.equal( rowAt( r, 'Root/30#0' )?.rule, 'decorationLayer', 'control: the picture layer in the same stage is a decoration layer' );
	assert.equal( rowAt( r, 'Root/29#0' )?.rule, 'decorationLayer', `expected the note to take rule decorationLayer, got rule ${ rowAt( r, 'Root/29#0' )?.rule } (${ rowAt( r, 'Root/29#0' )?.block }, confidence ${ rowAt( r, 'Root/29#0' )?.confidence })` );
} );

const NOTE = 'Root/29#0';
const ruleOf = ( edit, key = NOTE ) => {
	const inv = structuredClone( fixture( 'fix-R076', 'mamas-gifts-stage.inventory.json' ) );
	edit( inv.elements.find( ( x ) => x.key === key ), ( k ) => inv.elements.find( ( x ) => x.key === k ), inv );
	const row = rowAt( propose( inv, { client: 'mamas', surface: 'gifts' } ), key );
	assert.ok( row, `${ key } has a row, so the test reads it` );
	return row.rule;
};
const at = ( e, pos ) => ( e.position = { 375: pos, 768: pos, 1440: pos } );

test( 'R076: the polaroid frame holding a picture and words in the same stage is a layer too', () => {
	const r = propose( fixture( 'fix-R076', 'mamas-gifts-stage.inventory.json' ), { client: 'mamas', surface: 'gifts' } );
	assert.equal( rowAt( r, 'Root/26#0' )?.rule, 'decorationLayer' );
} );

test( 'R076 negative: a lone placed layer (a badge on a card) is no stage\'s layer', () => {
	assert.notEqual( ruleOf( ( e, by ) => at( by( 'Root/26#0' ), 'static' ) ), 'decorationLayer' );
} );

test( 'R076 negative: a layer that holds a link or a control is not a layer', () => {
	assert.notEqual( ruleOf( ( e, by ) => ( by( 'Root/33#0' ).tag = 'a' ) ), 'decorationLayer' );
	assert.notEqual( ruleOf( ( e, by ) => ( by( 'Root/33#0' ).tag = 'input' ) ), 'decorationLayer' );
} );

test( 'R076 negative: a stage that is a link, or not positioned, makes no layers', () => {
	assert.notEqual( ruleOf( ( e, by ) => ( by( 'Root/25#0' ).tag = 'a' ) ), 'decorationLayer' );
	assert.notEqual( ruleOf( ( e, by ) => at( by( 'Root/25#0' ), 'static' ) ), 'decorationLayer' );
} );

test( 'R076 negative: an element in the flow in a stage that holds two placed layers is no layer', () => {
	const key = 'Root/34#0';
	assert.notEqual( ruleOf( ( e, by, inv ) => { inv.elements.push( { ...structuredClone( by( NOTE ) ), key, parentKey: 'Root/25#0', attrs: {} } ); at( inv.elements.at( -1 ), 'static' ); }, key ), 'decorationLayer' );
} );

test( 'R076: the rule is a decision, so removing rules.decorationLayer.worded turns it off', () => {
	const facts = loadFacts( { db, client: CLIENTS.mamas, repo: REPO } );
	facts.decisions = structuredClone( facts.decisions );
	delete facts.decisions.rules.decorationLayer.worded;
	const log = console.log;
	console.log = () => {};
	try {
		const r = proposeSkeleton( { inventory: fixture( 'fix-R076', 'mamas-gifts-stage.inventory.json' ), facts, surface: 'gifts', surfaceKind: 'page', db, factRecord: null } );
		assert.equal( rowAt( r, NOTE )?.rule, null, 'without the decision the note is a plain container again' );
	} finally {
		console.log = log;
	}
} );

// ---- R076 on the real shape: Mama's Gifts note sits inside an sgs/hero, so the hero's collage path takes it ----
// Root/29#0 "Dear Aisha" and the polaroid frame Root/26#0 are the two absolutely placed layers of the stage Root/25#0, which sits inside the hero Root/9#0. Neither layer
// holds a picture the render shows as an image (the frame's picture is a background), so the hero's two-picture-layers test finds no collage and the note stayed a container.
const HERO = 'mamas-gifts-hero.inventory.json';
const heroRow = ( edit, key ) => {
	const inv = structuredClone( fixture( 'fix-R076', HERO ) );
	edit?.( inv, ( k ) => inv.elements.find( ( x ) => x.key === k ) );
	const r = propose( inv, { client: 'mamas', surface: 'gifts' } );
	return key ? rowAt( r, key ) : r;
};

test( 'R076 real shape: the note inside the Gifts hero is a collage layer holding its words, the stage a collage and the hero stays a hero', () => {
	const r = heroRow();
	assert.equal( rowAt( r, 'Root/9#0' )?.block, 'sgs/hero', 'control: the fixture holds the hero ancestors of the real page' );
	assert.equal( rowAt( r, 'Root/25#0' )?.rule, 'heroCollage' );
	for ( const key of [ 'Root/29#0', 'Root/26#0' ] ) {
		assert.equal( rowAt( r, key )?.rule, 'heroCollageLayer', `${ key } took rule ${ rowAt( r, key )?.rule } (${ rowAt( r, key )?.block })` );
		assert.equal( rowAt( r, key )?.block, 'sgs/decorative-image' );
	}
	assert.equal( rowAt( r, 'Root/31#0' )?.block, 'sgs/text', 'the words inside the layer are still classified as text' );
} );

test( 'R076 real shape negative: a stage with one placed layer is no collage', () => {
	assert.notEqual( heroRow( ( inv, by ) => ( by( 'Root/26#0' ).position = { 375: 'static', 768: 'static', 1440: 'static' } ), 'Root/29#0' )?.rule, 'heroCollageLayer' );
} );

test( 'R076 real shape negative: a layer holding a link or control is not a collage layer', () => {
	assert.notEqual( heroRow( ( inv, by ) => ( by( 'Root/33#0' ).tag = 'a' ), 'Root/29#0' )?.rule, 'heroCollageLayer' );
	assert.notEqual( heroRow( ( inv, by ) => ( by( 'Root/33#0' ).tag = 'input' ), 'Root/29#0' )?.rule, 'heroCollageLayer' );
} );

test( 'R076 real shape negative: a stage that is a link, or not positioned, is no collage', () => {
	assert.notEqual( heroRow( ( inv, by ) => ( by( 'Root/25#0' ).tag = 'a' ), 'Root/29#0' )?.rule, 'heroCollageLayer' );
	assert.notEqual( heroRow( ( inv, by ) => ( by( 'Root/25#0' ).position = { 375: 'static', 768: 'static', 1440: 'static' } ), 'Root/29#0' )?.rule, 'heroCollageLayer' );
} );

test( 'R076 real shape negative: a picture sitting in the stage outside a layer is the hero\'s own media, so the stage is no collage', () => {
	const r = heroRow( ( inv, by ) => {
		const img = { ...structuredClone( by( 'Root/30#0' ) ), key: 'Root/99#0', parentKey: 'Root/25#0', tag: 'img', attrs: { alt: 'a tray', srcBasename: 'tray.jpg' }, allText: '', words: '' };
		img.position = { 375: 'static', 768: 'static', 1440: 'static' };
		inv.elements.push( img );
	} );
	assert.notEqual( rowAt( r, 'Root/29#0' )?.rule, 'heroCollageLayer' );
} );

test( 'R076 real shape negative: a stage with one picture frame and a note is the hero\'s split media case, not a collage', () => {
	const r = heroRow( ( inv, by ) => {
		inv.elements.push( { ...structuredClone( by( 'Root/30#0' ) ), key: 'Root/98#0', parentKey: 'Root/26#0', tag: 'img', attrs: { alt: 'a tray', srcBasename: 'tray.jpg' }, allText: '', words: '', position: { 375: 'static', 768: 'static', 1440: 'static' } } );
	} );
	assert.notEqual( rowAt( r, 'Root/29#0' )?.rule, 'heroCollageLayer' );
} );

test( 'R076 real shape: the worded collage is one decision, so removing rules.decorationLayer.worded takes the note back to a container', () => {
	const facts = loadFacts( { db, client: CLIENTS.mamas, repo: REPO } );
	facts.decisions = structuredClone( facts.decisions );
	delete facts.decisions.rules.decorationLayer.worded;
	const log = console.log;
	console.log = () => {};
	try {
		const r = proposeSkeleton( { inventory: fixture( 'fix-R076', HERO ), facts, surface: 'gifts', surfaceKind: 'page', db, factRecord: null } );
		assert.notEqual( rowAt( r, 'Root/29#0' )?.rule, 'heroCollageLayer' );
	} finally {
		console.log = log;
	}
} );

// ---- Parts first: a product page's gallery is the buy box's own part, so its placed elements are no decoration or collage layer ----
// Eye Care's product gallery frame (Root/344#0, relative, inside the hero-like Root/342#0) holds the "Photography to come" placeholder (Root/348#0) and the "Save" badge
// (Root/353#0), both absolutely placed. sgs/buybox draws that gallery itself (photo frame, photo-to-come state, thumbnails, saving badge, sticker), so no rule takes them.
const PRODUCT_ROW = { slug: 'product', postType: 'product', template: 'single-product' };
const gallery = ( pageMap, key = 'Root/348#0', surface = 'product' ) => rowAt( propose( structuredClone( fixture( 'fix-R076', 'eye-product-gallery.inventory.json' ) ), { client: 'eye', surface, pageMap } ), key );
const isLayer = ( row ) => [ 'decorationLayer', 'heroCollageLayer' ].includes( row?.rule );

test( 'R076 host: the control, with no page-map row naming the product page, the real gallery placeholder and badge become layers', () => {
	assert.ok( isLayer( gallery( [] ) ), `the placeholder took rule ${ gallery( [] )?.rule }` );
	assert.ok( isLayer( gallery( [], 'Root/353#0' ) ) );
} );

test( 'R076 host: a product page (page-map post type product) leaves its gallery to the buy box, under the site run\'s name and intake\'s page- name', () => {
	for ( const surface of [ 'product', 'page-product' ] ) {
		for ( const key of [ 'Root/348#0', 'Root/353#0', 'Root/344#0' ] ) {
			const row = gallery( [ PRODUCT_ROW ], key, surface );
			assert.ok( ! isLayer( row ) && 'heroCollage' !== row?.rule, `${ surface } ${ key } took rule ${ row?.rule } (${ row?.block })` );
		}
		assert.notEqual( gallery( [ PRODUCT_ROW ], 'Root/342#0', surface )?.block, 'sgs/hero', `${ surface }: the gallery's wrapper is no hero because of a collage` );
	}
} );

test( 'R076 host negative: a page of another post type, another slug or a cloned row does not take the exclusion', () => {
	assert.ok( isLayer( gallery( [ { ...PRODUCT_ROW, postType: 'page' } ] ) ) );
	assert.ok( isLayer( gallery( [ { ...PRODUCT_ROW, slug: 'shop' } ] ) ) );
	assert.ok( isLayer( gallery( [ { ...PRODUCT_ROW, draftId: 'surfaces.json S-1' } ] ) ) );
	assert.ok( isLayer( gallery( [ PRODUCT_ROW ], 'Root/348#0', 'page-shop' ) ), 'a surface named for another page' );
	assert.ok( isLayer( gallery( [ PRODUCT_ROW ], 'Root/348#0', 'product-flow' ) ), 'a surface that merely starts with the page\'s name' );
} );

test( 'R076 host: the exclusion is a decision: without rules.decorationLayer.worded.hostRows the product page takes the layers again', () => {
	const facts = loadFacts( { db, client: CLIENTS.eye, repo: REPO } );
	facts.decisions = structuredClone( facts.decisions );
	delete facts.decisions.rules.decorationLayer.worded.hostRows;
	const log = console.log;
	console.log = () => {};
	try {
		const r = proposeSkeleton( { inventory: fixture( 'fix-R076', 'eye-product-gallery.inventory.json' ), facts, surface: 'product', surfaceKind: 'page', db, factRecord: null, pageMap: [ PRODUCT_ROW ] } );
		assert.ok( isLayer( rowAt( r, 'Root/348#0' ) ) );
	} finally {
		console.log = log;
	}
} );

test( 'R076 host: the shipped hostRows names a block and settings the framework database has, and a wrong one is refused', () => {
	const f = loadFacts( { db, client: CLIENTS.eye, repo: REPO } );
	assert.deepEqual( decisionsProblems( f ).filter( ( p ) => /hostRows/.test( p ) ), [] );
	const bad = structuredClone( f.decisions );
	bad.rules.decorationLayer.worded.hostRows.settings = [ 'galleryNoSuchSetting' ];
	assert.ok( decisionsProblems( { ...f, decisions: bad } ).some( ( p ) => /hostRows names galleryNoSuchSetting/.test( p ) ) );
	const noBlock = structuredClone( f.decisions );
	noBlock.rules.decorationLayer.worded.hostRows.block = 'sgs/no-such-block';
	assert.ok( decisionsProblems( { ...f, decisions: noBlock } ).some( ( p ) => /names sgs\/no-such-block, which is not in the framework database/.test( p ) ) );
} );
