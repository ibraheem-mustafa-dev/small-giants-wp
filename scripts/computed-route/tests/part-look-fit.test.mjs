// What a part's look is measured against before it is written (lib/part-look-fit.mjs) and the writers that use it.
// Run: node --test tests/part-look-fit.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { partCssWrites, settingShows } from '../lib/fill-part-css.mjs';
import { partLayouts } from '../lib/fill-part-layout.mjs';
import { ruleMeets } from '../lib/part-look-fit.mjs';
import { WIDTHS, buildLook, cssLooksOf, noSettingFor } from '../lib/fill-part-look.mjs';

const at = ( v ) => Object.fromEntries( WIDTHS.map( ( w ) => [ w, v ] ) );
const ROUND = { color: 'rgb(20, 20, 20)', 'font-size': '16px', 'line-height': '24px', 'font-family': 'Outfit', 'font-weight': '400', 'letter-spacing': 'normal', 'text-transform': 'none', 'font-style': 'normal', cursor: 'auto' };
// A block with a Custom CSS setting and `settings` ([ name, part, class, props, selector ]).
const dbOf = ( settings = [] ) => {
	const db = new DatabaseSync( ':memory:' );
	db.exec( 'CREATE TABLE block_attributes (block_slug TEXT, attr_name TEXT, css_element TEXT, css_property TEXT, css_state TEXT); CREATE TABLE setting_placements (block_slug TEXT, setting TEXT, part TEXT, props TEXT, state TEXT, selector TEXT)' );
	db.prepare( "INSERT INTO block_attributes (block_slug, attr_name) VALUES ('sgs/shop', 'sgsCustomCss')" ).run();
	for ( const [ name, part, cls, props, selector = null ] of settings ) {
		db.prepare( "INSERT INTO block_attributes (block_slug, attr_name, css_element) VALUES ('sgs/shop', ?, ?)" ).run( name, part );
		db.prepare( "INSERT INTO setting_placements VALUES ('sgs/shop', ?, ?, ?, '', ?)" ).run( name, cls, JSON.stringify( props ), selector );
	}
	return db;
};
const write = ( looks, { settings = [], sheet = [], markup = '', saved = {} } = {} ) => {
	const flat = [ { name: 'sgs/shop', attributes: { ...saved } } ];
	const nodes = [ { index: 0, name: 'sgs/shop', parent: null, targets: [ { id: '0:', slot: '' } ] } ];
	partCssWrites( { looks, nodes, flat, refOf: ( n ) => n.name, reads: { widths: at( { '0:': { styles: ROUND } } ) }, db: dbOf( settings ), unmapped: [], sheet: () => sheet, markup: () => markup } );
	return flat[ 0 ].attributes.sgsCustomCss ?? '';
};
const copy = ( key, styles, tag = 'div' ) => at( [ { key, tag, styles: { display: 'block', ...styles } } ] );
const looksOf = ( reads, live, block = 'sgs/shop' ) => cssLooksOf( { block, reads, live, build: { noSetting: Object.entries( reads ).flatMap( ( [ part, instances ] ) => noSettingFor( { block, part, partRows: [], instances, selector: null } ) ) } } );

test( 'a pointer the draft gives a part is written on it, once, and never on a control, where the block paints it or on a block that is not ours', () => {
	const live = { tick: '.sgs-shop__tick', words: '.sgs-shop__words', link: '.sgs-shop__link', field: '.sgs-shop__field', name: '.sgs-shop__name' };
	const reads = { card: copy( 'p>0', { cursor: 'auto' } ), tick: copy( 'p>0>1', { cursor: 'pointer' }, 'label' ), words: copy( 'p>0>1>0', { cursor: 'pointer' }, 'span' ), link: copy( 'p>0>2', { cursor: 'pointer' }, 'a' ), field: copy( 'p>0>3', { cursor: 'text' }, 'input' ), name: copy( 'p>0>4', { cursor: 'default' }, 'label' ) };
	const looks = looksOf( reads, live ).filter( ( l ) => 'cursor' === l.property );
	assert.deepEqual( looks.map( ( l ) => l.part ), [ 'tick' ], 'the words carry the box\'s pointer, a link and a field have their own, and a label has the browser\'s arrow' );
	assert.equal( write( looks ), '& .sgs-shop__tick { cursor: pointer; }' );
	assert.equal( write( looks, { sheet: [ { selectors: [ '.sgs-shop__tick' ], body: 'cursor: pointer' } ] } ), '' );
	assert.deepEqual( looksOf( reads, live, 'woocommerce/cart' ).filter( ( l ) => 'cursor' === l.property ), [] );
} );

test( 'a setting holds a part\'s look only where its recorded rule names the element the part names', () => {
	const MAIN = [ 'addShadow', 'add', 'sgs-shop__add', [ 'box-shadow' ], '.sgs-shop.wp-block-sgs-shop .sgs-shop__add' ];
	const shadow = 'rgba(0, 0, 0, 0.2) 0px 4px 10px 0px';
	const looks = ( selector ) => looksOf( { bar: copy( 'p>0', { 'box-shadow': shadow }, 'button' ) }, { bar: selector } ).filter( ( l ) => 'box-shadow' === l.property );
	const bar = '.sgs-shop__bar .sgs-shop__add';
	assert.match( write( looks( bar ), { settings: [ MAIN ] } ), /& \.sgs-shop__bar \.sgs-shop__add \{ box-shadow: / );
	assert.equal( write( looks( '.sgs-shop__add' ), { settings: [ MAIN ] } ), '', 'the main button is what the setting names' );
	const kept = ( place ) => [ [ 'emptyShadow', 'empty', 'sgs-shop__add', [ 'box-shadow' ], `.sgs-shop.wp-block-sgs-shop ${ place } .sgs-shop__add` ] ];
	assert.match( write( looks( bar ), { settings: kept( '.sgs-shop__empty' ) } ), /box-shadow: /, 'a rule kept to another place never paints it' );
	assert.equal( write( looks( bar ), { settings: kept( '.sgs-shop__bar' ) } ), '', 'a rule for this very place holds it' );
	assert.equal( ruleMeets( { block: 'sgs/shop', selector: bar, recorded: MAIN[ 4 ] } ), 'over' );
	assert.equal( ruleMeets( { block: 'sgs/shop', selector: bar, recorded: undefined } ), 'own' );
} );

const row = ( attr, property, part, extra = {} ) => ( { attr_name: attr, attr_type: 'object', css_property: property, css_element: part, css_state: null, css_tier: null, is_responsive: 1, tier_shape: 'tier_object', enum_values: null, default_value: null, ...extra } );
const build = ( rows, reads, extra = {} ) => buildLook( { block: 'sgs/shop', rows, names: [ ...rows.map( ( r ) => r.attr_name ), ...( extra.units || [] ) ], locators: { anchors: {}, parts: Object.fromEntries( Object.keys( reads ).map( ( p ) => [ p, { from: 'page', match: {} } ] ) ) }, reads, ...extra } );
const valueOf = ( out, attr ) => out.writes.find( ( w ) => w.attr === attr )?.value;
// A resolver whose block draws the draft's value for every setting in `equal` by default.
const equalFor = ( equal ) => ( { holds: ( r ) => equal.includes( r.attr_name ), paintsOwn: () => false, cal: { settings: {}, elements: {} }, placement: () => ( { slots: [ '' ] } ), log: [], resolve: () => ( { status: 'equal' } ) } );

test( 'a height is no padding on a control that holds a taller line than its own words and whose minimum height is written', () => {
	const BAR = { 'font-size': '16px', 'line-height': '24px', height: '60px', 'decl:height': '60px', 'padding-top': '0px', 'padding-bottom': '0px', 'padding-left': '18px', 'padding-right': '18px' };
	const reads = ( price ) => ( { bar: copy( 'p>0', BAR, 'button' ), price: copy( 'p>0>1', { 'font-size': price }, 'span' ) } );
	const top = ( price, live ) => valueOf( build( [ row( 'barPadding', 'padding', 'bar' ) ], reads( price ), { bodyLineHeight: 1.5, liveSelectors: live } ), 'barPadding' ).desktop.top;
	assert.equal( parseFloat( top( '20px', { bar: '.sgs-shop__bar' } ) || 0 ), 0, 'its minimum height keeps it as tall' );
	assert.equal( top( '20px', {} ), '15px', 'half of 60 less the price\'s 30px line' );
	assert.equal( top( '14px', { bar: '.sgs-shop__bar' } ), '18px', 'its own words are its tallest line' );
} );

test( 'a setting whose element shows the draft by default follows the measured setting of the part read from the same draft element', () => {
	const edges = { 'margin-top': '0px', 'margin-right': '0px', 'margin-bottom': '14px', 'margin-left': '0px' };
	const title = at( [ { key: 'p>0', named: 'title', tag: 'h2', styles: edges } ] );
	const rows = [ row( 'titleMargin', 'margin', 'title' ), row( 'wordsMargin', 'margin', 'words' ) ];
	// The page shows the draft at the words, and something else at the title.
	const resolver = { ...equalFor( [] ), holds: () => true, resolve: ( { calibration, draft } ) => {
		const [ attr ] = Object.keys( calibration.settings );
		return 'titleMargin' === attr ? { status: 'written', writes: [ { attr, value: { desktop: draft[ 1440 ] }, merge: false } ], how: 'measured' } : { status: 'equal' };
	} };
	const both = ( words, how = resolver ) => build( rows, { title, words }, { resolver: how } );
	const out = both( title );
	assert.ok( valueOf( out, 'titleMargin' ) );
	assert.deepEqual( valueOf( out, 'wordsMargin' ), valueOf( out, 'titleMargin' ) );
	assert.equal( out.settings.wordsMargin.code, 'twin' );
	assert.equal( out.writes.find( ( w ) => 'wordsMargin' === w.attr ).part, 'words', 'the write names the part it is for, not the one it was read on' );
	const words = ( more ) => at( [ { ...title[ 1440 ][ 0 ], named: 'words', ...more } ] );
	assert.equal( valueOf( both( words( { key: 'p>1' } ) ), 'wordsMargin' ), undefined, 'another draft element keeps the block\'s own' );
	assert.equal( valueOf( both( words( { named: 'title', styles: { ...edges, 'space:held': 'true' } } ) ), 'wordsMargin' ), undefined, 'a part that reads another value of the element keeps its own' );
	const unmeasured = both( title, equalFor( [ 'wordsMargin' ] ) );
	assert.ok( valueOf( unmeasured, 'titleMargin' ) );
	assert.equal( valueOf( unmeasured, 'wordsMargin' ), undefined, 'a value no live page was measured to need is not copied' );
} );

test( 'the margin a checkout gives the list under its stacked heading is taken off, the heading holding all the space the draft draws there', () => {
	const layouts = JSON.parse( fs.readFileSync( new URL( '../data/part-layouts.json', import.meta.url ), 'utf8' ) ).blocks[ 'woocommerce/checkout' ];
	const box = ( key, y, h ) => at( [ { key, tag: 'div', box: { x: 0, y, w: 300, h }, styles: {} } ] );
	const rules = ( y ) => partLayouts( { layouts, reads: { 'summary-title-text-deep': box( 'p>0', 0, 34 ), 'line-item': box( 'p>1', y, 56 ) } } ).rules;
	for ( const y of [ 48, 42, 34 ] ) {
		const [ rule, ...more ] = rules( y );
		assert.equal( rule.sel, '.wc-block-checkout__main .wc-block-components-order-summary' );
		assert.deepEqual( rule.css[ 1440 ], { 'margin-top': '0' } );
		assert.equal( more.length, 0 );
	}
	assert.deepEqual( partLayouts( { layouts, reads: { 'line-item': box( 'p>1', 0, 56 ) } } ).rules, [], 'a draft with no heading there says nothing' );
} );

test( 'an inherited property at its initial value is written where the box holding the part states another value', () => {
	const reads = ( spacing ) => ( { heading: copy( 'p>0', { 'font-size': '13px', 'letter-spacing': spacing } ), number: copy( 'p>0>0', { 'font-size': '13px', 'letter-spacing': 'normal' }, 'span' ) } );
	const rows = [ row( 'numberSpacing', 'letter-spacing', 'number', { attr_type: 'string', tier_shape: null, is_responsive: 0 } ) ];
	for ( const resolver of [ null, equalFor( [ 'numberSpacing' ] ) ] ) {
		assert.equal( valueOf( build( rows, reads( '2.6px' ), { resolver } ), 'numberSpacing' ), '0px' );
		assert.equal( build( rows, reads( 'normal' ), { resolver } ).writes.length, 0, 'a part that wears its box\'s look says nothing' );
	}
} );

test( 'a line the draft leaves to the font stays the word in Custom CSS and in a unit that holds it, and is a number elsewhere', () => {
	const words = copy( 'p>0', { 'font-size': '16px', 'line-height': 'normal', 'normal:ratio': '1.188' } );
	assert.equal( write( looksOf( { words }, { words: '.sgs-shop__words' } ).filter( ( l ) => 'line-height' === l.property ) ), '& .sgs-shop__words { line-height: normal; }' );
	const rows = [ row( 'wordsLine', 'line-height', 'words' ) ];
	const held = build( rows, { words }, { units: [ 'wordsLineUnit' ] } );
	assert.deepEqual( held.writes.map( ( w ) => [ w.attr, w.value ] ), [ [ 'wordsLineUnit', 'normal' ] ] );
	assert.equal( held.settings.wordsLine.status, 'written' );
	assert.deepEqual( valueOf( build( rows, { words } ), 'wordsLine' ), { desktop: 1.188 } );
	const stated = copy( 'p>0', { 'font-size': '16px', 'line-height': '24px' } );
	assert.deepEqual( valueOf( build( rows, { words: stated }, { units: [ 'wordsLineUnit' ] } ), 'wordsLine' ), { desktop: 1.5 }, 'a number the draft states stays one' );
} );

test( 'a saved line height and the draft\'s word are one value where the number is what the word measures in the element\'s font', () => {
	const words = copy( 'p>0', { 'font-size': '16px', 'line-height': 'normal', 'normal:ratio': '1.188' } );
	const sel = '.sgs-shop__bar .sgs-shop__words';
	const looks = looksOf( { words }, { words: sel } ).filter( ( l ) => 'line-height' === l.property );
	const settings = [ [ 'copyLine', 'copy', 'sgs-shop__words', [ 'line-height' ], '.sgs-shop .sgs-shop__words' ] ];
	const own = `& ${ sel } { line-height: normal; }`;
	assert.equal( write( looks, { settings, saved: { copyLine: { desktop: 1.188 } } } ), '', 'the number the word measures' );
	assert.equal( write( looks, { settings, saved: { copyLineUnit: 'normal' } } ), '', 'the word in the unit, with no number beside it' );
	assert.equal( write( looks, { settings, saved: { copyLine: { desktop: 1.5 } } } ), own, 'another number' );
	assert.equal( write( looks, { settings } ), own, 'nothing saved' );
	assert.ok( settingShows( { property: 'line-height', saved: undefined, unit: 'normal', css: '1.188', normal: 1.188 } ), 'the word against the number it measures' );
	assert.ok( ! settingShows( { property: 'line-height', saved: undefined, unit: 'normal', css: '1.4', normal: 1.188 } ) );
	assert.ok( ! settingShows( { property: 'line-height', saved: 1.2, css: 'normal' } ), 'a word nobody measured equals no number' );
	assert.ok( settingShows( { property: 'line-height', saved: undefined, unit: 'normal', css: 'normal' } ), 'the word is the word, measured or not' );
	assert.ok( ! settingShows( { property: 'font-size', saved: undefined, unit: 'normal', css: 'normal' } ) );
} );
