// Fix card R044: a card's padding and inner gap are written on the settings that paint them, not as custom CSS on the card (EC-040).
// Eye Care's brands panel is an sgs/card-grid whose cards are text-only links: `padding:20px 14px;display:flex;flex-direction:column;
// align-items:center;gap:6px` (the brand name, then its count). sgs/card-grid paints cardPadding on the card's inner body (the overlay part,
// 8px by default) and titleMarginBottom under the name; the draft's item has no such inner part, so Fill's residual pass writes
// `.sgs-card-grid__item { padding-top: 20px; ... column-gap: 6px; row-gap: 6px }` as Custom CSS on the grid and the body keeps its own padding
// on top of it (94px cards against the draft's 84px).
// Inputs: the draft's card styles (the saved inventory's snippet of Root/76, 77 and 78 in tests/fixtures/fix-R044/ is the source of the values below)
// and the sgs/card-grid record fixture of Eye Care's site look, through fillTree and the residual pass (lib/fill-residual-css.mjs::residualCssWrites).
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs, walk, refOf } from '../lib/tree.mjs';
import { residualCssWrites } from '../lib/fill-residual-css.mjs';
import { openDb } from '../lib/db.mjs';
import { loadCalibration } from '../lib/cache.mjs';
import { contentPartHomes } from '../lib/fill-part-pairing.mjs';
import { FIXTURE_RECORDS } from '../tools/record-fixtures.mjs';

const db = openDb();
const CAL = loadCalibration( FIXTURE_RECORDS, 'sgs/card-grid', 'eye-care-ward-end' );
const N = [ 1, 2, 3, 4, 5, 6 ];
const ITEM = ( i ) => `.sgs-card-grid__item:nth-of-type(${ i })`;
const TITLE = ( i ) => `${ ITEM( i ) } > .sgs-card-grid__image-wrap > .sgs-card-grid__overlay > .sgs-card-grid__title`;
const SUB = ( i ) => `${ ITEM( i ) } > .sgs-card-grid__image-wrap > .sgs-card-grid__overlay > .sgs-card-grid__subtitle`;
const BOX = { color: 'rgb(20, 20, 20)', 'font-size': '16px', 'line-height': '24px' };
const ITEM_STYLES = { ...BOX, display: 'flex', 'flex-direction': 'column', 'flex-wrap': 'nowrap', 'align-items': 'center', 'row-gap': '6px', 'column-gap': '6px', 'text-align': 'center', 'background-color': 'rgb(255, 255, 255)', 'padding-top': '20px', 'padding-right': '14px', 'padding-bottom': '20px', 'padding-left': '14px' };
const TITLE_STYLES = { ...BOX, display: 'inline', 'font-family': '"Playfair Display", serif', 'font-size': '14px', 'font-weight': '500', 'letter-spacing': '2.8px', 'text-transform': 'uppercase', 'line-height': '21px' };
const SUB_STYLES = { ...BOX, display: 'inline', 'font-size': '11.5px', color: 'rgb(119, 113, 106)', 'text-transform': 'none', 'letter-spacing': '0px', 'line-height': '17.25px' };

function run( { subY = 47, cal = CAL } = {} ) {
	const sk = [ { name: 'sgs/card-grid', draftRef: { tpl: 'Root/74#0' }, attributes: {}, innerBlocks: [], draftSlots: Object.fromEntries( N.flatMap( ( i ) => [ [ ITEM( i ), { tpl: `Root/76#${ i - 1 }` } ], [ TITLE( i ), { tpl: `Root/77#${ i - 1 }` } ], [ SUB( i ), { tpl: `Root/78#${ i - 1 }` } ] ] ) ) } ];
	const tree = cleanTree( sk );
	addRefs( tree, 'fx' );
	const nodes = skeletonNodes( sk );
	const flat = [];
	walk( tree, ( n, i ) => {
		flat[ i ] = n;
	} );
	// The card is 84px tall (20px padding, the name, the 6px gap, the count, 20px padding); the name and the count stack inside it.
	const el = ( styles, w, h, at = { x: 0, y: 0 }, layout = {} ) => ( { styles, pseudo: {}, rect: { x: at.x, y: at.y, w, h }, inFlow: true, words: '', href: null, ...layout } );
	const CARD = { layoutDisplay: 'flex', layoutChildren: 2, layoutLines: 1 };
	const widths = Object.fromEntries( [ 375, 768, 1024, 1440, 1920 ].map( ( w ) => [ w, { '0:': el( { display: 'grid', ...BOX }, 900, 300 ), ...Object.fromEntries( N.flatMap( ( i ) => [ [ `0:${ ITEM( i ) }`, el( ITEM_STYLES, 180, 84, { x: 0, y: 0 }, CARD ) ], [ `0:${ TITLE( i ) }`, el( TITLE_STYLES, 90, 21, { x: 45, y: 20 } ) ], [ `0:${ SUB( i ) }`, el( SUB_STYLES, 30, 17.25, { x: 75, y: subY } ) ] ] ) ) } ] ) );
	const reads = { widths, declared: {}, sweep: {}, origin: 'http://127.0.0.1:1' };
	const snapshot = { palette: [], spacing: [], fontSizes: [] };
	const out = fillTree( { tree, nodes, reads, db, snapshot, rawSnapshot: { settings: { custom: {} } }, calFor: () => cal } );
	Object.assign( out, out.settleHeld( out ) );
	residualCssWrites( { nodes, flat, refOf, reads, db, unmapped: out.unmapped, calFor: () => cal, snapshot, scope: 'fix', date: '2026-12-12' } );
	return flat[ 0 ].attributes;
}

test( 'the card\'s 20px 14px padding is cardPadding, not a padding rule in Custom CSS on the card', () => {
	const a = run();
	assert.doesNotMatch( a.sgsCustomCss ?? '', /padding-(top|right|bottom|left)/, `the card's padding is written as Custom CSS: ${ a.sgsCustomCss }` );
	assert.match( JSON.stringify( a.cardPadding ?? null ), /20px.*14px|14px.*20px/, `cardPadding is ${ JSON.stringify( a.cardPadding ) }` );
} );

test( 'the name-to-count gap of 6px is the title\'s bottom margin setting, not a gap rule in Custom CSS', () => {
	const a = run();
	assert.doesNotMatch( a.sgsCustomCss ?? '', /(column|row)-gap/, `the card's inner gap is written as Custom CSS: ${ a.sgsCustomCss }` );
	assert.equal( a.titleMarginBottom, '6px' );
} );

test( 'harness: the title and subtitle fonts of the draft are still written', () => {
	const a = run();
	assert.equal( a.titleTextTransform, 'uppercase' );
	assert.deepEqual( a.subtitleFontSize, { desktop: 11.5 } );
} );

// Negative controls: the rules answer only where the draft's card is the block's card and its content part at once.
test( 'negative control: a gap the render does not show between the name and the count is not written as the name\'s margin', () => {
	const a = run( { subY: 60 } );
	assert.notEqual( a.titleMarginBottom, '6px' );
} );

test( 'negative control: a part that does not hold every paired child of the card is not its content part', () => {
	const item = ITEM( 1 );
	const part = `${ item } > .sgs-card-grid__image-wrap > .sgs-card-grid__overlay`;
	const targets = [ { slot: item }, { slot: `${ part } > .sgs-card-grid__title` }, { slot: `${ item } > .sgs-card-grid__other` } ];
	assert.deepEqual( contentPartHomes( { cal: CAL, own: item, prop: 'padding-top', targets } ), [] );
	assert.deepEqual( contentPartHomes( { cal: CAL, own: item, prop: 'padding-top', targets: targets.slice( 0, 2 ) } ), [ part ] );
	assert.deepEqual( contentPartHomes( { cal: CAL, own: item, prop: 'margin-top', targets: targets.slice( 0, 2 ) } ), [] );
} );
