// What Part-look reads for the buy box's spacing and picker settings (lib/part-look-modes.mjs, data/part-look-modes.json sgs/buybox):
// the space above and beneath a rule drawn as the price row's bottom border (from.sides), the tile look of a swatch with its name
// beneath it (from.arranged, one place only), the look of the options with no swatch (from.paint, border only), the column gap of a plain-block column (from.ownMargins), the second caption line a term-meta key cannot hold (a gap), the size-guide link's
// words, its product attribute from the catalogue (from.axisOf) and its address from the page map (from.opens). Tests marked MUST FAIL
// fail without the rule or the reader they name. Planted readings; no site, no draft.
// Run: SGS_NO_SITE=1 node --test tests/part-look-buybox-spacing.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { attributeAxes, evaluateModes } from '../lib/part-look-modes.mjs';

const DATA = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', 'data' );
const MODES = JSON.parse( fs.readFileSync( path.join( DATA, 'part-look-modes.json' ), 'utf8' ) ).blocks[ 'sgs/buybox' ].rules;
const ROWS = [ 'stockLineHairlineMargin', 'pickerSwatchStyle', 'pickerStyle', 'configColGap', 'pickerSubLabelSource', 'pickerLabelLinkText', 'pickerLabelLinkAxis', 'pickerLabelLinkUrl' ].map( ( attr_name ) => ( { attr_name } ) );
const AXES = [ { taxonomy: 'pa_size', label: 'Size' }, { taxonomy: 'pa_colour', label: 'Colour' } ];
const run = ( reads, extra = {} ) => evaluateModes( { block: 'sgs/buybox', rules: MODES, rows: ROWS, reads, axes: AXES, opens: [ { kind: 'modal', slug: 'modal-size-guide' }, { kind: 'flow', slug: 'a-flow', buyBox: true } ], ...extra } );
const written = ( r ) => Object.fromEntries( r.writes.map( ( w ) => [ w.attr, w.value ] ) );
const one = ( list ) => ( { 1440: list } );
const box = ( x, y, w, h ) => ( { x, y, w, h } );

// A price row drawn with its own bottom border and 22px of padding under its amount, a stock line 16px under it.
const EYE = { 'price-row-rule': one( [ { key: 'r', text: '', box: box( 846, 392, 542, 68 ), styles: { 'padding-bottom': '22px' } } ] ), stock: one( [ { key: 's', text: 'In stock', box: box( 846, 476, 542, 21 ), styles: { 'margin-top': '16px' } } ] ) };

test( 'MUST FAIL: a rule drawn as the price row\'s bottom border gets the row\'s bottom padding above it and the stock line\'s top margin beneath it', () => {
	const r = run( EYE );
	assert.deepEqual( written( r ).stockLineHairlineMargin, { top: '22px', bottom: '16px' } );
	assert.match( r.writes.find( ( w ) => 'stockLineHairlineMargin' === w.attr ).evidence, /top is price-row-rule padding-bottom 22px, bottom is stock margin-top 16px/ );
} );

test( 'MUST FAIL: a rule that is an element of its own is read by the look pairing, so the rule here writes nothing; no rule, nothing', () => {
	const own = run( { ...EYE, 'stock-hairline': one( [ { key: 'h', text: '', box: box( 846, 470, 542, 1 ), styles: {} } ] ) } );
	assert.equal( written( own ).stockLineHairlineMargin, undefined );
	assert.deepEqual( own.settings.stockLineHairlineMargin, { code: 'drawn' } );
	assert.equal( written( run( { stock: EYE.stock } ) ).stockLineHairlineMargin, undefined, 'no rule drawn' );
} );

test( 'a side the draft states no pixel length for is left out, none readable writes nothing, and copies that differ are a gap (negative controls)', () => {
	const noStock = run( { ...EYE, stock: one( [ { key: 's', text: 'In stock', box: box( 0, 0, 1, 1 ), styles: { 'margin-top': 'auto' } } ] ) } );
	assert.deepEqual( written( noStock ).stockLineHairlineMargin, { top: '22px' } );
	const none = run( { 'price-row-rule': one( [ { key: 'r', text: '', box: box( 0, 0, 1, 1 ), styles: {} } ] ) } );
	assert.equal( written( none ).stockLineHairlineMargin, undefined );
	const split = run( { ...EYE, stock: one( [ { key: 's', text: 'a', styles: { 'margin-top': '16px' } }, { key: 't', text: 'b', styles: { 'margin-top': '24px' } } ] ) } );
	assert.equal( written( split ).stockLineHairlineMargin, undefined );
	assert.ok( split.gaps.some( ( g ) => 'stockLineHairlineMargin' === g.setting && /bottom: stock margin-top \[16,24\]/.test( g.evidence ) ) );
} );

// A colour option: a swatch dot with its name beneath it (a tile), and the same two side by side (a pill with a dot).
const DOT = ( y, x = 10 ) => ( { key: 'd', text: '', box: box( x, y, 30, 30 ), styles: {} } );
const NAME = ( y, x = 10 ) => ( { key: 'n', text: 'Gold', box: box( x, y, 30, 14 ), styles: {} } );

test( 'MUST FAIL: a swatch with its name beneath it is the tile look of the swatch pickers', () => {
	const r = run( { 'pick-swatch': one( [ DOT( 10 ) ] ), 'picker-option': one( [ NAME( 50 ) ] ) } );
	assert.equal( written( r ).pickerSwatchStyle, 'tile' );
} );

test( 'a swatch beside its name, or an option with no swatch, writes no look (negative controls)', () => {
	const beside = run( { 'pick-swatch': one( [ DOT( 10 ) ] ), 'picker-option': one( [ NAME( 14, 50 ) ] ) } );
	assert.equal( written( beside ).pickerSwatchStyle, undefined );
	assert.deepEqual( beside.settings.pickerSwatchStyle, { code: 'notPlaced' } );
	assert.deepEqual( run( { 'picker-option': one( [ NAME( 50 ) ] ) } ).settings.pickerSwatchStyle, { code: 'notDrawn' } );
} );

// A size box: bordered with a white fill, the same with the border gone (a fill alone), and neither.
const BOX = ( styles ) => one( [ { key: 'b', text: 'S', box: box( 10, 10, 100, 50 ), styles } ] );
const BORDER = { 'border-top-width': '1px', 'border-top-style': 'solid', 'background-color': 'rgb(255, 255, 255)' };

test( 'MUST FAIL: size boxes drawn with a border are the outlined look, drawn bare the ghost look; a fill with no border writes nothing, no boxes none', () => {
	assert.equal( written( run( { 'picker-pill': BOX( BORDER ) } ) ).pickerStyle, 'outlined' );
	assert.equal( written( run( { 'picker-pill': BOX( { 'background-color': 'rgba(0, 0, 0, 0)' } ) } ) ).pickerStyle, 'ghost' );
	assert.equal( written( run( { 'picker-pill': BOX( { 'background-color': 'rgb(20, 20, 20)' } ) } ) ).pickerStyle, undefined, 'a fill alone is not told from outlined' );
	assert.deepEqual( run( { 'picker-pill': BOX( { 'background-color': 'rgb(20, 20, 20)' } ) } ).settings.pickerStyle, { code: 'unreadable' } );
	assert.deepEqual( run( {} ).settings.pickerStyle, { code: 'notDrawn' } );
} );

const COL = ( display ) => one( [ { key: 'c', text: 'column', box: box( 846, 392, 542, 600 ), styles: { display } } ] );

const GROUP_GAP = { written: new Set( [ 'pickerGroupGap' ] ) };

test( 'MUST FAIL: a column the draft draws as a plain block spaces its lines by their own margins, so the column gap is written as nothing once the pickers\' own margin is written; a flex or grid column writes nothing here', () => {
	assert.equal( written( run( { 'config-col': COL( 'block' ) }, GROUP_GAP ) ).configColGap, '0px' );
	assert.equal( written( run( { 'config-col': COL( 'flex' ) }, GROUP_GAP ) ).configColGap, undefined );
	assert.deepEqual( run( { 'config-col': COL( 'grid' ) }, GROUP_GAP ).settings.configColGap, { code: 'notBlock' } );
	assert.deepEqual( run( { 'config-col': one( [ { key: 'c', text: 'x', box: box( 0, 0, 10, 10 ), styles: {} } ] ) }, GROUP_GAP ).settings.configColGap, { code: 'notBlock' }, 'a display the read does not hold is not a block' );
	assert.deepEqual( run( {}, GROUP_GAP ).settings.configColGap, { code: 'notDrawn' } );
} );

test( 'MUST FAIL: the column gap stays the block\'s own where the pickers\' margin is not written (axes spaced differently), since nothing would space the pickers', () => {
	const r = run( { 'config-col': COL( 'block' ) } );
	assert.equal( written( r ).configColGap, undefined );
	assert.deepEqual( r.settings.configColGap, { code: 'notWritten' } );
	assert.equal( written( run( { 'config-col': COL( 'block' ) }, { written: new Set( [ 'cartActionsGap' ] ) } ) ).configColGap, undefined );
} );

test( 'MUST FAIL: a second caption line under each option switches the picker to read each product\'s own captions; none drawn, nothing written', () => {
	const r = run( { 'pick-sub-label': one( [ { key: 'x', text: '55□14 130' } ] ) } );
	assert.equal( written( r ).pickerSubLabelSource, 'product-meta' );
	assert.match( r.writes.find( ( w ) => 'pickerSubLabelSource' === w.attr ).evidence, /the draft draws pick-sub-label/ );
	assert.equal( written( r ).pickerSubLabelMetaKey, undefined, 'no term-meta key can say a caption that differs per product' );
	assert.equal( r.gaps.some( ( x ) => /^pickerSubLabel/.test( x.setting ) ), false );
	assert.equal( written( run( {} ) ).pickerSubLabelSource, undefined );
	assert.deepEqual( run( {} ).settings.pickerSubLabelSource, { code: 'notDrawn' } );
} );

// The Size row: a label row holding its label words and the size-guide link.
const ROW = { 'picker-label-row': one( [ { key: 'a>row', text: '' } ] ), 'picker-label-text': one( [ { key: 'a>row>l', text: 'Size' } ] ), 'picker-label-link': one( [ { key: 'a>row>k', text: 'Which size am I?' } ] ) };

test( 'MUST FAIL: the link\'s words, its attribute (named by its row\'s label, from the catalogue) and its address (the page map\'s one modal) are written', () => {
	const w = written( run( ROW ) );
	assert.equal( w.pickerLabelLinkText, 'Which size am I?' );
	assert.equal( w.pickerLabelLinkAxis, 'pa_size' );
	assert.equal( w.pickerLabelLinkUrl, '#modal-size-guide' );
} );

test( 'MUST FAIL: no attribute carrying the row\'s label, two of them, or a link in no labelled row is a gap, never a guess', () => {
	const none = run( ROW, { axes: [ { taxonomy: 'pa_colour', label: 'Colour' } ] } );
	assert.equal( written( none ).pickerLabelLinkAxis, undefined );
	assert.match( none.gaps.find( ( g ) => 'pickerLabelLinkAxis' === g.setting ).what, /no product attribute/ );
	const two = run( ROW, { axes: [ ...AXES, { taxonomy: 'pa_size_band', label: 'size' } ] } );
	assert.equal( written( two ).pickerLabelLinkAxis, undefined );
	assert.equal( written( run( ROW, { axes: [ ...AXES, { taxonomy: 'pa_size_band', label: 'Size band' } ] } ) ).pickerLabelLinkAxis, 'pa_size', 'a label that only contains the row\'s words is another attribute' );
	assert.match( two.gaps.find( ( g ) => 'pickerLabelLinkAxis' === g.setting ).what, /two or more/ );
	const loose = run( { ...ROW, 'picker-label-row': one( [ { key: 'other>row', text: '' } ] ) } );
	assert.equal( written( loose ).pickerLabelLinkAxis, undefined );
	assert.ok( loose.gaps.some( ( g ) => 'pickerLabelLinkAxis' === g.setting ) );
} );

test( 'MUST FAIL: a page whose map names two modals, or none, gives the link no address; no link drawn writes nothing', () => {
	const two = run( ROW, { opens: [ { kind: 'modal', slug: 'a' }, { kind: 'modal', slug: 'b' } ] } );
	assert.equal( written( two ).pickerLabelLinkUrl, undefined );
	assert.match( two.gaps.find( ( g ) => 'pickerLabelLinkUrl' === g.setting ).what, /2 modal surfaces/ );
	const none = run( ROW, { opens: null } );
	assert.equal( written( none ).pickerLabelLinkUrl, undefined );
	assert.match( none.gaps.find( ( g ) => 'pickerLabelLinkUrl' === g.setting ).what, /names no modal/ );
	const absent = run( {} );
	assert.deepEqual( [ absent.settings.pickerLabelLinkUrl, absent.settings.pickerLabelLinkAxis, absent.settings.pickerLabelLinkText ], [ { code: 'notDrawn' }, { code: 'notDrawn' }, { code: 'notDrawn' } ] );
} );

test( 'attributeAxes: one axis per product attribute slug, its taxonomy the shop\'s pa_ name', () => {
	const catalogue = { products: [ { attributes: [ { slug: 'size', label: 'Size' }, { slug: 'colour', label: 'Colour' } ] }, { attributes: [ { slug: 'size', label: 'Size' } ] }, {} ] };
	assert.deepEqual( attributeAxes( catalogue ), [ { taxonomy: 'pa_size', label: 'Size' }, { taxonomy: 'pa_colour', label: 'Colour' } ] );
	assert.deepEqual( attributeAxes( null ), [] );
} );
