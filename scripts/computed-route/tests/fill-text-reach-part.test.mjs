// A text style read on the draft element that is a footer link row (EC-283: `font-size: 14px`, `line-height: 21px` on the link, the
// block's root and its item-link at once) belongs to the part the block draws that link in: the item (`itemFontSize`, `itemLineHeight`),
// whose calibrated reach holds the link. The block also has a list heading and item descriptions the node has no words for. The
// record's setting order asked those first, so the 14px went to `headingFontSize` and the line height to `descriptionLineHeight`,
// which paint nothing the node draws (lib/fill-resolve-state.mjs::textPartFirst). Of the parts that reach the link, the outermost
// comes first.
// The root read that equals the clone's own value (the footer's 14px passed down from the parent) took the other way into the same
// parts: lib/fill-part-pairing.mjs::rootIsPart took the list heading, then the item description, for the part the root read at
// once (a words part inherits what the root reads) while a setting that paints the property reaches the link the draft styles.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { textPartFirst } from '../lib/fill-resolve-state.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { loadCalibration } from '../lib/cache.mjs';
import { rootIsPart } from '../lib/fill-part-pairing.mjs';
import { FIXTURE_RECORDS } from '../tools/record-fixtures.mjs';

const db = openDb();
const ALL = [ 375, 768, 1440 ];
const cal = loadCalibration( FIXTURE_RECORDS, 'sgs/icon-list', 'eye-care-ward-end' );
const calBox = loadCalibration( FIXTURE_RECORDS, 'sgs/container', 'eye-care-ward-end' );
const LINK = '.sgs-icon-list > .sgs-icon-list__item:nth-of-type(1) > .sgs-icon-list__text > .sgs-icon-list__item-link';
const snap = ( styles ) => ( { styles, pseudo: {}, rect: { x: 0, y: 0, w: 200, h: 21 }, inFlow: true, words: 'Sunglasses', href: '/shop/', layoutDisplay: 'block', layoutChildren: 0, el: '0.2' } );
const STYLES = { display: 'block', 'font-size': '14px', 'line-height': '21px' };

function run( { attributes = { markerType: 'none', items: [ { text: 'Sunglasses', url: '/shop/' } ] }, styles = STYLES } = {} ) {
	const skeleton = [ { name: 'sgs/icon-list', draftRef: 'link', draftSlots: { [ LINK ]: 'link' }, attributes, innerBlocks: [] } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'ga' );
	const widths = Object.fromEntries( ALL.map( ( w ) => [ w, { '0:': snap( styles ), [ `0:${ LINK }` ]: snap( styles ) } ] ) );
	const reads = { widths, declared: Object.fromEntries( ALL.map( ( w ) => [ w, {} ] ) ), sweep: {}, origin: 'http://127.0.0.1:1' };
	fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: () => cal, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return tree[ 0 ].attributes;
}

test( 'MUST FAIL: a link row\'s size and line height go to the item setting, not the heading or description the node does not draw', () => {
	const a = run();
	assert.equal( a.headingFontSize, undefined, 'the list heading the node has no words for' );
	assert.equal( a.descriptionLineHeight, undefined, 'the item descriptions the node has no words for' );
	assert.equal( a.descriptionFontSize, undefined );
	assert.ok( undefined !== a.itemFontSize || undefined !== a.textElFontSize, 'a part that reaches the link holds the size' );
	assert.deepEqual( a.itemFontSize, { desktop: 14 }, 'the outermost part that reaches the link: the item' );
	assert.equal( a.itemLineHeight, 1.5, 'and the line height, unit-less' );
} );

const slots = [ '.a > .item > .text > .desc', '.a > .head', '.a > .item > .text', '.a > .item' ];
const c = { text: { head: { path: '.a > .head' } }, settings: {
	descFontSize: { slots: [ '.a > .item > .text > .desc' ], reaches: [ '.a > .item > .text > .desc' ] },
	headFontSize: { slots: [ '.a > .head' ], reaches: [ '.a > .head' ] },
	itemFontSize: { slots: [ '.a > .item' ], reaches: [ '.a > .item', '.a > .item > .text', '.a > .item > .text > .link' ] },
	textFontSize: { slots: [ '.a > .item > .text' ], reaches: [ '.a > .item > .text', '.a > .item > .text > .link' ] },
} };

test( 'textPartFirst: the parts that reach a read element come first, the outermost of them first; the others keep their order', () => {
	assert.deepEqual( textPartFirst( c, 'font-size', slots, '', {}, [ '', '.a > .item > .text > .link' ] ), [ '.a > .item', '.a > .item > .text', '.a > .item > .text > .desc', '.a > .head' ] );
} );

test( 'textPartFirst controls: no read element, a part holding the node\'s words, a property that is not inherited, another element read', () => {
	assert.deepEqual( textPartFirst( c, 'font-size', slots, '', {}, [ '' ] ), slots, 'the root alone: nothing to reach' );
	assert.deepEqual( textPartFirst( c, 'font-size', slots, '', { head: 'Title' }, [ '' ] ), [ '.a > .head', ...slots.filter( ( x ) => '.a > .head' !== x ) ], 'the words part is first when no element below the root is read' );
	assert.deepEqual( textPartFirst( c, 'font-size', slots, '', { head: 'Title' }, [ '.a > .head' ] ), [ '.a > .item > .text > .desc', '.a > .item > .text', '.a > .item', '.a > .head' ], 'a part the draft draws as its own element (read at its own slot) goes last: its own read decides it' );
	assert.deepEqual( textPartFirst( c, 'font-size', slots, '', { head: 'Title' }, [ '.a > .item > .text > .link' ] ), [ '.a > .item', '.a > .item > .text', '.a > .head', '.a > .item > .text > .desc' ], 'a words part that reaches no read element comes after the part that does' );
	assert.deepEqual( textPartFirst( c, 'padding-top', slots, '', {}, [ '.a > .item > .text > .link' ] ), slots );
	assert.deepEqual( textPartFirst( c, 'font-size', slots, '.x', {}, [ '.a > .item > .text > .link' ] ), slots );
} );

// The link row inside a footer column that already shows 14px/21px: the root's read equals what the clone passes down, so the
// root is judged equal, and the old pairing offered the value to the heading and description parts the node does not draw.
function runInColumn( { link = true } = {} ) {
	const skeleton = [ { name: 'sgs/container', draftRef: 'col', attributes: {}, innerBlocks: [ { name: 'sgs/icon-list', draftRef: 'row', draftSlots: link ? { [ LINK ]: 'row' } : {}, attributes: { markerType: 'none', items: [ { text: 'Sunglasses', url: '/shop/' } ] }, innerBlocks: [] } ] } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'gb' );
	const widths = Object.fromEntries( ALL.map( ( w ) => [ w, { '0:': snap( STYLES ), '1:': snap( STYLES ), ...( link ? { [ `1:${ LINK }` ]: snap( STYLES ) } : {} ) } ] ) );
	const reads = { widths, declared: Object.fromEntries( ALL.map( ( w ) => [ w, {} ] ) ), sweep: {}, origin: 'http://127.0.0.1:1' };
	fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: ( b ) => ( 'sgs/icon-list' === b ? cal : calBox ), ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return tree[ 0 ].innerBlocks[ 0 ].attributes;
}

test( 'MUST FAIL: a link row equal to the size its column passes down writes nothing to the heading or description the node does not draw', () => {
	const a = runInColumn();
	for ( const attr of [ 'headingFontSize', 'headingFontFamily', 'headingFontWeight', 'descriptionLineHeight', 'descriptionFontSize' ] ) {
		assert.equal( a[ attr ], undefined, attr );
	}
} );

test( 'negative control: a root read with no link element below it keeps the words part pairing (the heading takes the size)', () => {
	assert.deepEqual( runInColumn( { link: false } ).headingFontSize, { desktop: 14 } );
} );

test( 'rootIsPart: the heading is the root\'s part for an inherited property unless a setting that paints it reaches a read element', () => {
	const input = { db, block: 'sgs/icon-list', cal, attr: 'headingFontSize', readSlot: '', prop: 'font-size', value: '14px', home: '.sgs-icon-list__heading' };
	assert.equal( rootIsPart( { ...input, targets: [ { slot: '' } ] } ), true, 'only the root is read' );
	assert.equal( rootIsPart( { ...input, targets: [ { slot: '' }, { slot: LINK } ] } ), false, 'the item setting reaches the link read' );
	assert.equal( rootIsPart( { ...input, attr: 'descriptionLineHeight', prop: 'line-height', value: '21px', home: LINK.replace( 'item-link', 'description' ), targets: [ { slot: '' }, { slot: LINK } ] } ), false, 'and the item line height reaches it too' );
} );

// An icon list that has words for its heading: the heading is a part the node draws. The link row's 14px still goes to the item.
const HEAD = '.sgs-icon-list__heading';
function runWithHeading( { drawn } ) {
	const skeleton = [ { name: 'sgs/icon-list', draftRef: 'list', draftSlots: { [ LINK ]: 'list', ...( drawn ? { [ HEAD ]: 'list' } : {} ) }, attributes: { heading: 'Shop', markerType: 'none', items: [ { text: 'Sunglasses', url: '/shop/' } ] }, innerBlocks: [] } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'gc' );
	const head = { display: 'block', 'font-size': '33px', 'line-height': '40px' };
	const widths = Object.fromEntries( ALL.map( ( w ) => [ w, { '0:': snap( STYLES ), [ `0:${ LINK }` ]: snap( STYLES ), ...( drawn ? { [ `0:${ HEAD }` ]: { ...snap( head ), words: 'Shop', el: '0.1' } } : {} ) } ] ) );
	const reads = { widths, declared: Object.fromEntries( ALL.map( ( w ) => [ w, {} ] ) ), sweep: {}, origin: 'http://127.0.0.1:1' };
	fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: () => cal, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return tree[ 0 ].attributes;
}

test( 'MUST FAIL: a heading the draft really draws (its own read element) keeps its own size, apart from the link row\'s item size', () => {
	const a = runWithHeading( { drawn: true } );
	assert.deepEqual( a.headingFontSize, { desktop: 33 }, 'the heading element read at 33px: the heading setting holds it' );
	assert.equal( a.descriptionFontSize, undefined, 'the heading\'s read is not offered to the description' );
	assert.equal( a.descriptionLineHeight, undefined );
} );

test( 'a heading the node has words for but the draft read no element for: the list heading takes no value from the link row', () => {
	const a = runWithHeading( { drawn: false } );
	assert.equal( a.headingFontSize, undefined, 'a link row\'s 14px is not the heading\'s size' );
	assert.deepEqual( a.itemFontSize, { desktop: 14 } );
} );
