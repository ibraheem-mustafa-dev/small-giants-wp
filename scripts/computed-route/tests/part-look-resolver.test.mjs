// R248 (Spec 48 FR-48-87): the shop and account looks are written through the main road's resolver where the setting record places the
// setting. A planted `sgs/account` address card part (padding drawn as one clamp() at every width, a transform and a transition on the
// element) is written as the main road writes the same values on a page block: the clamp is kept whole, the transform has its own setting
// or is a leftover, the transition is a leftover (no setting holds it), and nothing is dropped as "unsupported". Planted rows and reads,
// no browser; the framework database is read-only.
// Run: node tools/run-tests.mjs tests/part-look-resolver.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { READ_PROPS, buildLook } from '../lib/fill-part-look.mjs';
import { partResolver, resolveRow } from '../lib/part-look-resolve.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const BLOCK = 'sgs/account';
const PART = 'addressCard';
const rowsOf = () => db.prepare( 'SELECT * FROM block_attributes WHERE block_slug = ? AND css_element = ?' ).all( BLOCK, PART );
const BASE = Object.fromEntries( READ_PROPS.map( ( p ) => [ p, /-width$|^margin|^padding|radius$|-gap$/.test( p ) ? '0px' : '' ] ) );
Object.assign( BASE, { color: 'rgb(58, 42, 34)', 'background-color': 'rgba(0, 0, 0, 0)', 'font-size': '16px', 'font-weight': '400', 'font-style': 'normal', 'line-height': '24px', 'letter-spacing': 'normal', 'text-transform': 'none', 'text-decoration-line': 'none', 'text-align': 'start', 'box-shadow': 'none', display: 'inline-flex', 'border-top-style': 'none', 'border-right-style': 'none', 'border-bottom-style': 'none', 'border-left-style': 'none' } );
const PAD = { 1440: '24px', 768: '20px', 375: '12px' };
const instance = ( w, extra = {} ) => ( { key: 'k', tag: 'div', text: 'Home', styles: { ...BASE, 'padding-top': PAD[ w ], 'padding-right': PAD[ w ], 'padding-bottom': PAD[ w ], 'padding-left': PAD[ w ], 'decl:padding-top': 'clamp(12px, 2vw + 4px, 24px)', 'decl:padding-right': 'clamp(12px, 2vw + 4px, 24px)', 'decl:padding-bottom': 'clamp(12px, 2vw + 4px, 24px)', 'decl:padding-left': 'clamp(12px, 2vw + 4px, 24px)', transform: 'matrix(1, 0, 0, 1, 0, -2)', 'transition-duration': '0.3s', 'transition-timing-function': 'ease-in-out', ...extra } } );
const reads = ( extra ) => ( { [ PART ]: Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, [ instance( w, extra ) ] ] ) ) } );
const setting = ( property, extra = {} ) => ( { slot: '', slots: [ '' ], reaches: [ '' ], property, state: null, forms: [ 'clamp' ], transform: null, reachedAt: [ 375, 768, 1440 ], effects: [], variants: [ 0 ], ...extra } );
const cal = { elements: { '': {} }, settings: { addressCardPadding: setting( 'padding' ) } };
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const LOC = { anchors: {}, parts: { [ PART ]: { from: 'page', match: {} } } };
const run = ( withResolver ) => buildLook( { block: BLOCK, rows: rowsOf(), names: rowsOf().map( ( r ) => r.attr_name ), locators: LOC, reads: reads(), snapshot, ...( withResolver ? { resolver: partResolver( { block: BLOCK, cal, db, snapshot } ) } : {} ) } );
const write = ( out, attr ) => out.writes.find( ( w ) => w.attr === attr );

test( 'MUST FAIL: a padding the draft declares as one clamp() is written as that clamp through the resolver, not as the fixed px of one width', () => {
	const out = run( true );
	const w = write( out, 'addressCardPadding' );
	assert.notEqual( w, undefined, 'the padding setting is written' );
	assert.match( JSON.stringify( w.value ), /clamp\(12px, 2vw \+ 4px, 24px\)/, 'the declared clamp is the value' );
	assert.equal( w.resolved !== undefined, true, 'it is the resolver\'s write' );
} );

const all = ( v ) => ( { top: v, right: v, bottom: v, left: v } );
test( 'control: without a resolver the same padding is the fixed px of each device (the old converter)', () => {
	const out = run( false );
	assert.deepEqual( write( out, 'addressCardPadding' )?.value, { desktop: all( '24px' ), tablet: all( '20px' ), mobile: all( '12px' ) } );
} );

test( 'MUST FAIL: the transform and the transition the draft element carries are read, and a look no setting of the part holds is a no-setting row (the sweep\'s unmapped), not dropped', () => {
	const out = run( true );
	const props = out.noSetting.map( ( n ) => n.property );
	assert.ok( props.includes( 'transform' ), `transform is reported (got ${ props.join( ', ' ) })` );
	assert.ok( props.includes( 'transition-duration' ), 'the transition is reported' );
	assert.deepEqual( out.noSetting.find( ( n ) => 'transform' === n.property ).draft[ 1440 ], 'matrix(1, 0, 0, 1, 0, -2)' );
} );

test( 'control: an element that states no transform and no transition reports neither', () => {
	const out = buildLook( { block: BLOCK, rows: rowsOf(), names: rowsOf().map( ( r ) => r.attr_name ), locators: LOC, reads: reads( { transform: 'none', 'transition-duration': '0s', 'transition-timing-function': 'ease' } ), snapshot, resolver: partResolver( { block: BLOCK, cal, db, snapshot } ) } );
	const props = out.noSetting.map( ( n ) => n.property );
	assert.equal( props.includes( 'transform' ) || props.includes( 'transition-duration' ), false );
} );

const COCOA = 'rgb(58, 42, 34)';
const PALETTE = { palette: [ { slug: 'mm-cocoa', colour: { r: 58, g: 42, b: 34, a: 1 } }, { slug: 'mm-pink', colour: { r: 238, g: 128, b: 136, a: 1 } } ], spacing: [], fontSizes: [] };
const colourCal = { elements: { '': {} }, settings: { addressCardBackgroundColour: setting( 'background-color', { forms: [ 'hex' ] } ), addressCardBorderColour: setting( 'border-color', { forms: [ 'slug', 'hex' ] } ) } };
const COLOURS = { 'background-color': 'rgb(238, 128, 136)', ...Object.fromEntries( [ 'top', 'right', 'bottom', 'left' ].flatMap( ( s ) => [ [ `border-${ s }-color`, COCOA ], [ `border-${ s }-style`, 'solid' ], [ `border-${ s }-width`, '2px' ] ] ) ) };
const colourRun = () => buildLook( { block: BLOCK, rows: rowsOf(), names: rowsOf().map( ( r ) => r.attr_name ), locators: LOC, reads: reads( COLOURS ), snapshot: PALETTE, resolver: partResolver( { block: BLOCK, cal: colourCal, db, snapshot: PALETTE } ) } );

test( 'MUST FAIL: a colour the resolver writes is the palette slug the site names it by, and a border colour the draft draws the same on four sides is one value, not a shape gap from a hex-and-rgb mismatch', () => {
	const out = colourRun();
	assert.equal( write( out, 'addressCardBackgroundColour' )?.value, 'mm-pink' );
	assert.deepEqual( write( out, 'addressCardBorderColour' )?.value, { desktop: 'mm-cocoa' }, JSON.stringify( out.settings.addressCardBorderColour ) );
} );

const boxCal = { elements: { '': {} }, settings: { addressCardBorderWidth: setting( 'border-width', { forms: [ 'px' ], sides: [ 'flat', 'device' ] } ) } };
test( 'MUST FAIL: a border width of 2px on every side is written as all four sides, each longhand answer keeping the sides the others wrote', () => {
	const rows = [ { ...rowsOf()[ 0 ], attr_name: 'addressCardBorderWidth', css_property: 'border-width', attr_type: 'object', tier_shape: null, is_responsive: 0 } ];
	const out = buildLook( { block: BLOCK, rows, names: rows.map( ( r ) => r.attr_name ), locators: LOC, reads: reads( COLOURS ), snapshot: PALETTE, resolver: partResolver( { block: BLOCK, cal: boxCal, db, snapshot: PALETTE } ) } );
	const v = write( out, 'addressCardBorderWidth' )?.value;
	assert.ok( v, JSON.stringify( out.settings ) );
	assert.deepEqual( [ v.top, v.right, v.bottom, v.left ].map( ( x ) => x ?? v.desktop?.top ), [ '2px', '2px', '2px', '2px' ], JSON.stringify( v ) );
} );

test( 'MUST FAIL: the resolver is asked about the one setting the part\'s row names, so two settings painting one property are no ambiguity for it', () => {
	const asked = [];
	const resolver = { cal: { elements: {}, settings: { padA: setting( 'padding' ), padB: setting( 'padding' ) } }, snapshot: null, log: [], placement: () => ( { slots: [ '' ] } ), resolve: ( input ) => ( asked.push( Object.keys( input.calibration.settings ) ), { status: 'equal', writes: [] } ) };
	resolveRow( { resolver, row: { attr_name: 'padA', css_property: 'padding' }, family: 'length', plainAt: { 1440: 8, 768: 8, 375: 8 }, stylesAt: { 1440: {}, 768: {}, 375: {} } } );
	assert.deepEqual( [ ...new Set( asked.flat() ) ], [ 'padA' ] );
} );

test( 'MUST FAIL: a rule on one side alone (a header\'s bottom line) is that side\'s colour for the setting, the sides the element does not draw saying nothing', () => {
	const rule = { ...Object.fromEntries( [ 'top', 'right', 'bottom', 'left' ].flatMap( ( x ) => [ [ `border-${ x }-color`, 'rgb(58, 42, 34)' ], [ `border-${ x }-style`, 'none' ], [ `border-${ x }-width`, '0px' ] ] ) ), 'border-bottom-color': 'rgb(234, 219, 192)', 'border-bottom-style': 'solid', 'border-bottom-width': '1px' };
	const palette = { palette: [ { slug: 'mm-line', colour: { r: 234, g: 219, b: 192, a: 1 } } ], spacing: [], fontSizes: [] };
	const out = buildLook( { block: BLOCK, rows: rowsOf(), names: rowsOf().map( ( r ) => r.attr_name ), locators: LOC, reads: reads( rule ), snapshot: palette, resolver: partResolver( { block: BLOCK, cal: colourCal, db, snapshot: palette } ) } );
	assert.deepEqual( write( out, 'addressCardBorderColour' )?.value, { desktop: 'mm-line' }, JSON.stringify( out.settings.addressCardBorderColour ) );
} );

// MM-148: the thumbnail's border colour is the draft's text colour, which the block's undrawn border also shows (currentcolor), so it was
// judged "what the block draws by default" and never written, leaving the border the clone drew in another text colour.
const undrawn = Object.fromEntries( [ 'top', 'right', 'bottom', 'left' ].flatMap( ( x ) => [ [ `border-${ x }-color`, COCOA ], [ `border-${ x }-style`, 'none' ], [ `border-${ x }-width`, '0px' ] ] ) );
const drawnByDefault = Object.fromEntries( [ 'top', 'right', 'bottom', 'left' ].flatMap( ( x ) => [ [ `border-${ x }-color`, COCOA ], [ `border-${ x }-style`, 'solid' ], [ `border-${ x }-width`, '2px' ] ] ) );
const defaultCal = ( paint ) => ( { elements: { '': Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, { ...paint } ] ) ) }, settings: { addressCardBorderColour: setting( 'border-color', { forms: [ 'slug', 'hex' ] } ) } } );
const borderRun = ( cal ) => buildLook( { block: BLOCK, rows: rowsOf(), names: rowsOf().map( ( r ) => r.attr_name ), locators: LOC, reads: reads( COLOURS ), snapshot: PALETTE, resolver: partResolver( { block: BLOCK, cal, db, snapshot: PALETTE } ) } );

test( 'MUST FAIL: a draft border colour equal to the block\'s undrawn border colour (the text colour) is written, one equal to a border the block draws is not', () => {
	assert.deepEqual( write( borderRun( defaultCal( undrawn ) ), 'addressCardBorderColour' )?.value, { desktop: 'mm-cocoa' }, 'the block draws no border by default: the colour is written' );
	const held = borderRun( defaultCal( drawnByDefault ) );
	assert.equal( write( held, 'addressCardBorderColour' ), undefined, 'the block draws this very border by default: nothing to write' );
	assert.equal( held.settings.addressCardBorderColour.code, 'atDefault' );
} );

test( 'MUST FAIL: a card body padding that narrows on a phone keeps the phone value in its Tier partner, which the resolver names', () => {
	const rows = db.prepare( "SELECT * FROM block_attributes WHERE block_slug = 'sgs/product-card' AND attr_name = 'cardPadding'" ).all();
	const pad = { 1440: '16px', 768: '16px', 375: '12px' };
	const read = { body: Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, [ { key: 'k', tag: 'div', text: 'x', styles: { ...BASE, ...Object.fromEntries( [ 'top', 'right', 'bottom', 'left' ].map( ( s ) => [ `padding-${ s }`, pad[ w ] ] ) ) } } ] ] ) ) };
	const out = buildLook( { block: 'sgs/product-card', rows, names: [ 'cardPadding', 'cardPaddingTier' ], locators: { anchors: {}, parts: { body: { from: 'page', match: {} } } }, reads: read, snapshot, resolver: partResolver( { block: 'sgs/product-card', cal: { elements: { '': {} }, settings: { cardPadding: setting( 'padding', { slot: 'body', slots: [ 'body' ] } ) } }, db, snapshot } ) } );
	assert.deepEqual( write( out, 'cardPaddingTier' )?.value, { mobile: all( '12px' ) }, JSON.stringify( out.writes ) );
	assert.deepEqual( write( out, 'cardPadding' )?.value, all( '16px' ) );
} );

// Another plugin's block spaces itself differently from one release to the next, so the gap one release draws is no baseline: the draft's
// own is written even when it equals it. An SGS block's default is ours, so there the same value stays unwritten.
const gapAnswer = ( block, attr ) => {
	const at = Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, { 'column-gap': '48px' } ] ) );
	const resolver = partResolver( { block, cal: { elements: { '': at }, settings: { [ attr ]: setting( 'column-gap', { forms: [ 'length' ] } ) } }, db, snapshot } );
	const styles = Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, { ...BASE, 'column-gap': '48px' } ] ) );
	return resolveRow( { resolver, row: { attr_name: attr, css_property: 'column-gap', attr_type: 'object' }, family: 'length', plainAt: { 1440: 48, 768: 48, 375: 48 }, stylesAt: styles } );
};

test( 'MUST FAIL: a draft gap equal to the one the captured release of another plugin\'s block draws is still written', () => {
	assert.equal( gapAnswer( 'woocommerce/checkout', 'sgsColumnGap' ).status, 'written' );
} );

test( 'control: the same gap on an SGS block is what the block draws by default and is not written', () => {
	assert.equal( gapAnswer( 'sgs/account', 'gap' ).status, 'equal' );
} );
