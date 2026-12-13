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

// ---- R076 follow-up (Parts first): a product page's gallery is the buy box's own part, so a placed element in it is no decoration layer ----
// Eye Care's product gallery frame (Root/344#0, relative) holds the "Photography to come" placeholder (Root/348#0) and the "Save" badge (Root/353#0), both
// absolutely placed. sgs/buybox draws that gallery itself (photo frame, photo-to-come state, thumbnails, saving badge, sticker), so the rule must not take them.
const PRODUCT_ROW = { slug: 'product', postType: 'product', template: 'single-product' };
const gallery = ( pageMap, key = 'Root/348#0', edit = null ) => {
	const inv = structuredClone( fixture( 'fix-R076', 'eye-product-gallery.inventory.json' ) );
	edit?.( inv );
	return rowAt( propose( inv, { client: 'eye', surface: 'product', pageMap } ), key );
};

test( 'R076 host: the control, with no page-map row naming the product page, the gallery placeholder is a decoration layer', () => {
	assert.equal( gallery( [] )?.rule, 'decorationLayer' );
} );

test( 'R076 host: a product page (page-map post type product) leaves its gallery placeholder to the buy box, not a decoration layer', () => {
	const row = gallery( [ PRODUCT_ROW ] );
	assert.notEqual( row?.rule, 'decorationLayer', `the placeholder took rule ${ row?.rule } (${ row?.block })` );
	assert.notEqual( row?.block, 'sgs/decorative-image' );
} );

test( 'R076 host negative: a page of another post type with the same stage still gets its layers', () => {
	assert.equal( gallery( [ { ...PRODUCT_ROW, postType: 'page' } ] )?.rule, 'decorationLayer' );
} );

test( 'R076 host negative: a product row of another page does not take the exclusion', () => {
	assert.equal( gallery( [ { ...PRODUCT_ROW, slug: 'shop' } ] )?.rule, 'decorationLayer' );
} );

test( 'R076 host negative: a cloned product row (it carries a draft id) is not the product page', () => {
	assert.equal( gallery( [ { ...PRODUCT_ROW, draftId: 'surfaces.json S-1' } ] )?.rule, 'decorationLayer' );
} );

test( 'R076 host: the exclusion is a decision: without rules.decorationLayer.worded.hostRows the product page takes the layer again', () => {
	const facts = loadFacts( { db, client: CLIENTS.eye, repo: REPO } );
	facts.decisions = structuredClone( facts.decisions );
	delete facts.decisions.rules.decorationLayer.worded.hostRows;
	const log = console.log;
	console.log = () => {};
	try {
		const r = proposeSkeleton( { inventory: fixture( 'fix-R076', 'eye-product-gallery.inventory.json' ), facts, surface: 'product', surfaceKind: 'page', db, factRecord: null, pageMap: [ PRODUCT_ROW ] } );
		assert.equal( rowAt( r, 'Root/348#0' )?.rule, 'decorationLayer' );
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
