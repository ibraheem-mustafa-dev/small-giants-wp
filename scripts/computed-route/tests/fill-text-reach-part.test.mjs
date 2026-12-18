// A text style read on the draft element that is a footer link row (EC-283: `font-size: 14px`, `line-height: 21px` on the link, the
// block's root and its item-link at once) belongs to the part the block draws that link in: the item (`itemFontSize`, `itemLineHeight`),
// whose calibrated reach holds the link. The block also has a list heading and item descriptions the node has no words for. The
// record's setting order asked those first, so the 14px went to `headingFontSize` and the line height to `descriptionLineHeight`,
// which paint nothing the node draws (lib/fill-resolve-state.mjs::textPartFirst). Of the parts that reach the link, the outermost
// comes first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { textPartFirst } from '../lib/fill-resolve-state.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { loadCalibration } from '../lib/cache.mjs';
import { FIXTURE_RECORDS } from '../tools/record-fixtures.mjs';

const db = openDb();
const ALL = [ 375, 768, 1440 ];
const cal = loadCalibration( FIXTURE_RECORDS, 'sgs/icon-list', 'eye-care-ward-end' );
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
	assert.deepEqual( textPartFirst( c, 'font-size', slots, '', { head: 'Title' }, [ '.a > .item > .text > .link' ] ), [ '.a > .head', '.a > .item', '.a > .item > .text', '.a > .item > .text > .desc' ], 'the words part is still first' );
	assert.deepEqual( textPartFirst( c, 'padding-top', slots, '', {}, [ '.a > .item > .text > .link' ] ), slots );
	assert.deepEqual( textPartFirst( c, 'font-size', slots, '.x', {}, [ '.a > .item > .text > .link' ] ), slots );
} );
