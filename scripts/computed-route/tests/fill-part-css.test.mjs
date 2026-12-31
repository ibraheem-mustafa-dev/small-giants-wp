// The looks of a part a block prints itself that no setting holds (lib/fill-part-css.mjs): Eye Care's signed-in order page drew its
// status badge, boxes and chat panel in the block's own colours, since the account block has no setting for them.
// Run: node --test tests/fill-part-css.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { unlessHidden, cssValue, iconRule, lineDrawn, needed, partCssWrites, partSelector, stated, textRound, tight } from '../lib/fill-part-css.mjs';
import fs from 'node:fs';
import { loadChromium } from '../lib/fill-read.mjs';
import { ICON_MARK, cssLooksOf, iconMarkOf, sharedParts } from '../lib/fill-part-look.mjs';
import { placedOn, settingShows } from '../lib/fill-part-css.mjs';
import { swatchChipsOf } from '../lib/site-build-shop-options.mjs';

const W = [ 1440, 768, 375 ];
const at = ( v ) => Object.fromEntries( W.map( ( w ) => [ w, v ] ) );
const STYLES = { color: 'rgb(20, 20, 20)', 'font-size': '16px', 'line-height': '24px', 'font-family': '"Outfit", sans-serif', 'font-weight': '400', 'letter-spacing': 'normal', 'text-transform': 'none', 'font-style': 'normal' };

const dbOf = ( { css = true } = {} ) => {
	const db = new DatabaseSync( ':memory:' );
	db.exec( 'CREATE TABLE block_attributes (block_slug TEXT, attr_name TEXT, css_element TEXT, css_property TEXT, css_state TEXT); CREATE TABLE setting_placements (block_slug TEXT, setting TEXT, part TEXT, props TEXT, state TEXT)' );
	const attr = db.prepare( 'INSERT INTO block_attributes (block_slug, attr_name, css_element) VALUES (?, ?, ?)' );
	const place = db.prepare( 'INSERT INTO setting_placements VALUES (?, ?, ?, ?, ?)' );
	css && attr.run( 'sgs/account', 'sgsCustomCss', null );
	for ( const [ name, part, cls, props, state = '' ] of [
		[ 'boxPadding', 'box', 'sgs-account__box', '["padding"]' ],
		[ 'boxColourHover', 'box', 'sgs-account__box', '["color"]', 'hover' ],
		[ 'rowBorderWidth', 'row', 'ROOT nav', '["border-width","border-style"]' ],
		[ 'twoA', 'two', 'sgs-account__a', '["color"]' ],
		[ 'twoB', 'two', 'sgs-account__b', '["color"]' ],
	] ) {
		attr.run( 'sgs/account', name, part );
		place.run( 'sgs/account', name, cls, props, state );
	}
	return db;
};
const SHEET = [ { selectors: [ '.sgs-account__pill' ], body: 'color: #fff; padding: 2px 4px; background: #000' }, { selectors: [ '.x .sgs-account__line' ], body: 'border-top: 1px solid red' }, { selectors: [ '.sgs-account__pillow' ], body: 'color: red' } ];
const run = ( looks, over = {} ) => {
	const flat = [ { name: 'sgs/container', attributes: {} }, { name: 'sgs/account', attributes: {} } ];
	const nodes = [ { index: 0, name: 'sgs/container', parent: null, targets: [ { id: '0:', slot: '' } ] }, { index: 1, name: 'sgs/account', parent: 0, targets: [] }, ...( over.more || [] ) ];
	const unmapped = over.unmapped ?? looks.map( ( l ) => ( { block: l.block, slot: l.part, property: l.property, reason: `part-look ${ l.surface }: a look the draft element carries and no setting of its part holds` } ) );
	const r = partCssWrites( { looks, nodes, flat, refOf: ( n ) => n.name, reads: { widths: Object.fromEntries( W.map( ( w ) => [ w, { '0:': { styles: STYLES } } ] ) ) }, db: over.db ?? dbOf(), ...( over.markup ? { markup: over.markup } : {} ), unmapped, cap: over.cap, sheet: over.sheets ?? ( () => over.sheet ?? SHEET ) } );
	return { ...r, css: r.gaps.map( ( g ) => g.css ).join( ' ' ), account: flat[ 1 ] };
};
const look = ( part, property, value, over = {} ) => ( { surface: 'in', block: 'sgs/account', part, selector: `.sgs-account__${ part }`, property, draft: 'object' === typeof value && 1440 in value ? value : at( value ), ...over } );

test( 'MUST FAIL: a part the theme draws outside the block is written through a selector that names the block\'s scope, and no other `&` is safe', () => {
	const on = ( selector ) => run( [ look( 'pill', 'color', '#111111', { beyond: true, selector } ) ] );
	assert.equal( on( ':root:has(&) .x .y' ).account.attributes.sgsCustomCss, ':root:has(&) .x .y { color: #111111; }' );
	assert.equal( on( '.x & .y' ).writes.length, 0 );

	const under = ( more ) => run( [ look( 'pill', 'padding-bottom', 'calc(14px + env(safe-area-inset-bottom, 0px))', { beyond: true, direct: true, selector: '.x', ...more } ) ] );
	assert.equal( under( { bottomEdge: true } ).account.attributes.sgsCustomCss, '& .x { padding-bottom: calc(14px + env(safe-area-inset-bottom, 0px)); }' );
	assert.equal( under( {} ).writes.length, 0, 'only a box on the screen\'s bottom edge is written one side of its padding' );
} );

test( 'a colour no setting holds is written on the part\'s own class, and its row is answered', () => {
	const r = run( [ look( 'pill', 'color', '#6F6152' ) ] );
	assert.match( r.css, /^& \.sgs-account__pill \{ color: #6F6152; \}$/i );
	assert.equal( r.unmapped.length, 0 );
	assert.equal( r.answered.length, 1 );
	assert.ok( r.writes.some( ( w ) => 'sgsCustomCss' === w.attr ) );
	assert.match( r.account.attributes.sgsCustomCss, /sgs-account__pill/ );
} );

test( 'a phone value that differs is written in the phone range only', () => {
	const r = run( [ look( 'pill', 'padding', { 1440: { top: 5, right: 9, bottom: 5, left: 9 }, 768: { top: 5, right: 9, bottom: 5, left: 9 }, 375: { top: 2, right: 2, bottom: 2, left: 2 } } ) ] );
	assert.match( r.css, /padding: 5px 9px 5px 9px; \} @media \(max-width: 767px\) \{ & \.sgs-account__pill \{ padding: 2px; \} \}$/ );
	assert.equal( r.css.match( /@media/g ).length, 1 );
} );

test( 'MUST FAIL: the box of an element two parts are read from is written on the part whose settings paint a box', () => {
	const line = look( 'a', 'border-style', 'dashed', { at: [ 'E1' ], shares: [ 'box' ] } );
	const width = ( l ) => ( { ...l, property: 'border-width', draft: at( { top: 2, right: 2, bottom: 2, left: 2 } ) } );
	const card = look( 'box', 'border-style', 'dashed', { at: [ 'E1' ], shares: [ 'a' ] } );
	const r = run( [ line, width( line ), card, width( card ) ] );
	assert.match( r.css, /sgs-account__box \{ border-style: dashed; border-width: 2px; \}/ );
	assert.doesNotMatch( r.css, /sgs-account__a\b/ );
	assert.equal( run( [ look( 'pill', 'color', '#6F6152', { at: [ 'E2' ], shares: [ 'two' ] } ) ] ).writes.length, 0, 'a setting of the other part on the element holds its colour' );
	assert.match( run( [ { ...line, shares: [] }, width( { ...line, shares: [] } ) ] ).css, /sgs-account__a/, 'a part alone on its element keeps its box' );
} );

test( 'a look a placed setting paints is left to the setting; a hover setting holds nothing at rest', () => {
	assert.equal( run( [ look( 'box', 'padding', { top: 5, right: 5, bottom: 5, left: 5 } ) ] ).writes.length, 0 );
	assert.notEqual( run( [ look( 'box', 'color', '#ff0000' ) ] ).writes.length, 0 );
	assert.deepEqual( [ ...placedOn( dbOf(), 'sgs/account', 'sgs-account__box' ) ], [ 'padding' ], 'only a resting setting paints at rest' );
} );

test( 'a setting of another part read from the same draft element holds the look; a part beyond every setting is written', () => {
	const pad = { top: 5, right: 5, bottom: 5, left: 5 };
	assert.equal( run( [ look( 'form', 'padding', pad, { shares: [ 'box' ] } ) ] ).writes.length, 0 );
	assert.notEqual( run( [ look( 'form', 'padding', pad ) ] ).writes.length, 0 );
	assert.notEqual( run( [ look( 'box', 'padding', pad, { beyond: true } ) ] ).writes.length, 0 );
} );

test( 'two parts read from one draft element write a look once', () => {
	const r = run( [ look( 'one', 'color', '#ff0000', { at: [ 'E1' ] } ), look( 'other', 'color', '#ff0000', { at: [ 'E1', 'E2' ] } ) ] );
	assert.equal( r.gaps.length, 1 );
	assert.equal( r.unmapped.length, 1 );
	assert.equal( r.unmapped[ 0 ].code, 'written-by-the-part-sharing-the-element' );
	const same = run( [ look( 'one', 'color', '#ff0000', { at: [ 'E1' ] } ), look( 'other', 'color', '#ff0000', { at: [ 'E1' ], selector: '.sgs-account__one' } ) ] );
	assert.equal( same.unmapped.length, 0, 'one selector for both parts: the rule paints both' );
} );

test( 'inherited text equal to the text round the block is not written, unless the stylesheet states another', () => {
	assert.equal( run( [ look( 'plain', 'color', '#141414' ), look( 'plain', 'font-size', 16 ), look( 'plain', 'line-height', 1.5 ), look( 'plain', 'font-family', 'Outfit' ) ] ).writes.length, 0 );
	assert.match( run( [ look( 'pill', 'color', '#141414' ) ] ).css, /color/ );
	assert.equal( run( [ look( 'pill', 'color', '#ffffff' ) ] ).writes.length, 0 );
} );

test( 'a border\'s style and colour are written only with a line the part draws', () => {
	const solid = [ look( 'row', 'border-style', 'solid' ), look( 'row', 'border-color', '#ff0000' ) ];
	assert.equal( run( solid.map( ( l ) => ( { ...l, part: 'bare', selector: '.sgs-account__bare' } ) ) ).writes.length, 0, 'no width anywhere: a style alone would draw a medium line' );
	assert.deepEqual( run( solid ).rules[ 0 ].declarations, [ 'border-color' ], 'the width setting paints the style, not the colour' );
	assert.deepEqual( run( [ look( 'bare', 'border-width', { top: 1, right: 1, bottom: 1, left: 1 } ), look( 'bare', 'border-style', 'solid' ) ] ).rules[ 0 ].declarations, [ 'border-width', 'border-style' ] );
	assert.match( run( [ look( 'line', 'border-style', 'none' ) ] ).css, /border-style: none/, 'the stylesheet draws a line the draft has not' );
	assert.equal( run( [ look( 'bare', 'border-style', 'none' ) ] ).writes.length, 0 );
} );

test( 'a clear ground is written where one was read, since only a part the live block grounds is read so', () => {
	assert.match( run( [ look( 'link', 'background-color', 'transparent' ) ] ).css, /background-color: transparent/ );
} );

test( 'layouts, margins, timings and looks the draft draws two ways stay unmapped', () => {
	const r = run( [ look( 'pill', 'grid-template-columns', '1fr 2fr' ), look( 'pill', 'margin', { top: 1, right: 1, bottom: 1, left: 1 } ), look( 'pill', 'transition-duration', '0.2s' ), look( 'pill', 'color', '#ff0000', { conflicts: [ 'x' ] } ) ] );
	assert.equal( r.writes.length, 0 );
	assert.equal( r.unmapped.length, 4 );
} );

test( 'no block of the kind, no Custom CSS setting, an unsafe value or a full page write nothing', () => {
	const l = [ look( 'pill', 'color', '#ff0000' ) ];
	assert.equal( run( [ { ...l[ 0 ], block: 'sgs/other' } ] ).writes.length, 0 );
	assert.equal( run( l, { db: dbOf( { css: false } ) } ).writes.length, 0 );
	assert.equal( run( [ look( 'pill', 'font-family', 'x; } body { color: red' ) ] ).writes.length, 0 );
	const full = run( l, { cap: 10 } );
	assert.equal( full.writes.length + full.gaps.length + full.rules.length, 0 );
	assert.match( full.notes[ 0 ], /cap/ );
	assert.equal( full.unmapped.length, 1 );
} );

test( 'the selector is the named one, else the one class the part\'s settings paint', () => {
	const db = dbOf();
	const of = ( part, named ) => partSelector( { db, block: 'sgs/account', part, named } );
	assert.equal( of( 'box' ), '.sgs-account__box' );
	assert.equal( of( 'two' ), null );
	assert.equal( of( 'row' ), null );
	assert.equal( of( 'x', '.sgs-account .a > b' ), '.a > b' );
	assert.equal( of( 'x', '.a, .b' ), null );
	assert.equal( of( 'x', '.a::before' ), null );
	assert.equal( of( 'x', '.sgs-account' ), null );
} );

test( 'the text round a block is its own root\'s, else the nearest read block above it', () => {
	const reads = { widths: Object.fromEntries( W.map( ( w ) => [ w, { a: { styles: { color: 'red' } }, b: { styles: { color: 'blue' } } } ] ) ) };
	const nodes = [ { index: 0, parent: null, targets: [ { id: 'a', slot: '' } ] }, { index: 1, parent: 0, targets: [ { id: 'gone', slot: '' } ] }, { index: 2, parent: 1, targets: [ { id: 'b', slot: '' } ] } ];
	assert.equal( textRound( { rec: nodes[ 1 ], nodes, reads } )[ 768 ].color, 'red' );
	assert.equal( textRound( { rec: nodes[ 2 ], nodes, reads } )[ 768 ].color, 'blue' );
	assert.deepEqual( textRound( { rec: { index: 9, parent: null, targets: [] }, nodes, reads } ), {} );
} );

test( 'typed values as CSS text, what a stylesheet states on a class, and the two small rules', () => {
	assert.equal( cssValue( 'line-height', 1.5 ), '1.5' );
	assert.equal( cssValue( 'font-size', 12.3456 ), '12.346px' );
	assert.equal( cssValue( 'border-radius', { topLeft: 4, topRight: 4, bottomRight: 0, bottomLeft: 0 } ), '4px 4px 0 0' );
	assert.equal( cssValue( 'box-shadow', { x: 0, y: 2, blur: 4, colour: '#000' } ), '0 2px 4px 0 #000' );
	assert.equal( cssValue( 'color', null ), null );
	assert.deepEqual( Object.keys( stated( SHEET, 'sgs-account__pill' ) ), [ 'color', 'padding', 'background' ] );
	assert.equal( needed( { property: 'box-shadow', values: at( 'none' ), own: {}, roots: {} } ), false );
	assert.equal( needed( { property: 'box-shadow', values: at( 'none' ), own: { 'box-shadow': '0 0 2px red' }, roots: {} } ), true );
	assert.equal( lineDrawn( { property: 'color', looks: [], part: 'a', widthHeld: false, own: {} } ), true );
	assert.equal( lineDrawn( { property: 'border-style', looks: [], part: 'a', widthHeld: false, own: { 'border-radius': '4px' } } ), false );
} );

test( 'MUST FAIL: a `normal` line height is written although the draft box round the part draws `normal` too: the live page inherits the theme\'s own', () => {
	const roots = { 1440: { 'line-height': 'normal', 'font-weight': '400' } };
	assert.equal( needed( { property: 'line-height', values: { 1440: 'normal' }, own: {}, roots } ), true );
	// A rule of the block's own stylesheet that says `normal` on the element holds it, and another inherited look matching the box stays inherited.
	assert.equal( needed( { property: 'line-height', values: { 1440: 'normal' }, own: { 'line-height': 'normal' }, roots } ), false );
	assert.equal( needed( { property: 'font-weight', values: { 1440: '400' }, own: {}, roots } ), false );
} );

test( 'a look names the draft elements it was read from and the parts that share one', () => {
	const i = ( named ) => ( { named, styles: {} } );
	const [ l, ...more ] = cssLooksOf( { block: 'sgs/account', build: { noSetting: [ { part: 'form', property: 'padding', draft: at( null ) }, { part: 'form', property: 'color', state: 'hover' } ] }, live: { form: '.f' }, reads: { form: { 1440: [ i( 'E1' ) ] }, cell: { 375: [ i( 'E1' ), i( 'E2' ) ] }, far: { 1440: [ i( 'E3' ) ] } } } );
	assert.equal( more.length, 0, 'a hover look is no resting one' );
	const save = { block: 'sgs/account', build: { noSetting: [ { part: 'save', property: 'color', draft: at( null ) } ] }, live: { save: '.s' }, reads: {} };
	assert.equal( cssLooksOf( save ).length, 1 );
	assert.equal( cssLooksOf( { ...save, beyond: { save: { selector: '.s', whole: true } } } ).length, 0, 'a part written whole has no second rule from its own rows' );
	assert.deepEqual( [ l.at, l.shares, l.selector ], [ [ 'E1' ], [ 'cell' ], '.f' ] );
} );

const LIVE = JSON.parse( fs.readFileSync( new URL( '../data/part-live-selectors.json', import.meta.url ), 'utf8' ) ).beyondSettings[ 'sgs/account' ];

test( 'MUST FAIL: a tick row listed only beyond the settings takes its tick\'s gap and margin on the selector listed there, and states its row height', () => {
	const i = { named: 'E1', tag: 'label', box: { w: 420, h: 48, x: 0, y: 0 }, styles: { 'tick:size': '18px', 'tick:gap': '12px', 'tick:margin': '4px 0px 0px', 'decl:min-height': '48px' } };
	const looks = cssLooksOf( { block: 'sgs/account', build: { noSetting: [] }, beyond: { registerOptIn: LIVE.registerOptIn }, reads: { registerOptIn: at( [ i ] ) } } );
	const of = ( property ) => looks.find( ( l ) => property === l.property && undefined !== l.selector );
	assert.ok( looks.some( ( l ) => 'min-height' === l.property && l.sized ), 'the row height is stated' );
	assert.deepEqual( [ '--sgs-checkbox-gap', 'margin', '--sgs-checkbox-size' ].map( ( p ) => of( p ).selector ), Array( 3 ).fill( LIVE.registerOptIn.selector ) );
	assert.equal( cssLooksOf( { block: 'sgs/account', build: { noSetting: [] }, reads: { other: at( [ i ] ) } } )[ 0 ].selector, null, 'a part with no selector anywhere lands nowhere' );
} );

test( 'MUST FAIL: the order page\'s totals box is written on its own selector, above the rule the boxes of plain words share', () => {
	const r = run( [ look( 'orderDetailBox', 'font-size', 16, { beyond: true, selector: LIVE.orderDetailBox } ), look( 'orderDetailTotalBox', 'font-size', 14, { beyond: true, selector: LIVE.orderDetailTotalBox } ), look( 'orderDetailTotalBox', 'color', '#5E584F', { beyond: true, selector: LIVE.orderDetailTotalBox } ) ], { sheet: [ { selectors: [ '.sgs-account__od-box' ], body: 'font-size: 14px' } ] } );
	assert.match( r.css, /& \.sgs-account__od-box \{ font-size: 16px; \}/ );
	assert.match( r.css, /& \.sgs-account__od-box:not\(\.sgs-account__od-box--text\) \{ font-size: 14px; color: #5E584F; \}/i );
} );

test( 'MUST FAIL: a part beyond the settings leaves a look to the setting of a part drawn as the same live element, so that setting\'s hover still shows', () => {
	const pad = { topLeft: 0, top: 20, right: 22, bottom: 20, left: 22 };
	const card = ( property, value, over = {} ) => look( 'card', property, value, { beyond: true, selector: '.sgs-account__box', shares: [ 'box' ], ...over } );
	assert.equal( run( [ card( 'padding', pad ) ] ).css, '', 'the box setting paints that very element' );
	assert.match( run( [ card( 'color', '#222222' ) ] ).css, /color: #222222/, 'a look no setting of the box holds' );
	assert.match( run( [ card( 'padding', pad, { selector: '.sgs-account__card' } ) ] ).css, /padding/, 'one draft element, two live elements' );
} );

test( 'MUST FAIL: a part beyond the settings is written after the parts the settings reach, and no class is named twice', () => {
	const r = run( [ look( 'pill', 'color', '#111111', { beyond: true, selector: '.x.is-on.is-on > a' } ), look( 'line', 'color', '#222222', { selector: '.x.is-link > a' } ) ] );
	assert.equal( r.account.attributes.sgsCustomCss, '& .x.is-link > a { color: #222222; } & .x.is-on > a { color: #111111; }' );
} );

test( 'MUST FAIL: rules sharing one query paint as a query per rule does, on an element several of them match', async () => {
	const { rulesText } = await import( '../lib/fill-part-css.mjs' );
	const browser = await ( await loadChromium() ).chromium.launch();
	try {
		const page = await browser.newPage();
		let seed = 7;
		const pick = ( l ) => l[ ( seed = ( seed * 1103515245 + 12345 ) % 2147483648 ) % l.length ];
		const VALUES = { display: [ 'grid', 'flex', 'block' ], 'grid-area': [ '1 / 2 / span 1 / span 1', '2 / 1 / span 1 / span 2', '3 / 1 / span 2 / span 1' ], 'grid-column': [ '1 / -1', '2 / 3' ], margin: [ '0', '4px', '8px 0 0 0' ], 'align-self': [ 'stretch', 'start', 'center' ], 'justify-self': [ 'stretch', 'start', 'end' ], gap: [ '0', '6px' ], padding: [ '1px', '2px' ] };
		const PROPS = [ 'display', 'grid-row-start', 'grid-row-end', 'grid-column-start', 'grid-column-end', 'margin-top', 'margin-left', 'align-self', 'justify-self', 'row-gap', 'padding-top' ];
		const areaEnd = ( v ) => ( 'span 1' === v ? 'auto' : v );
		const painted = async ( css ) => {
			await page.setContent( `<style>${ css.replaceAll( '& ', '#r ' ) }</style><div id="r"><i class="a b c"></i><i class="a b"></i><i class="b c"></i><i class="a c"></i></div>` );
			const out = [];
			for ( const width of [ 1440, 900, 375 ] ) {
				await page.setViewportSize( { width, height: 600 } );
				out.push( ( await page.evaluate( ( props ) => [ ...document.querySelectorAll( 'i' ) ].map( ( e ) => props.map( ( p ) => getComputedStyle( e ).getPropertyValue( p ) ) ), PROPS ) ).map( ( l ) => l.map( areaEnd ) ) );
			}
			return out;
		};
		let shorter = 0;
		for ( let n = 0; n < 30; n++ ) {
			const rules = [ [ 'a', 'grid-area' ], [ 'b', 'grid-column' ], [ 'c', 'grid-area' ], [ 'a.b', 'grid-column' ], [ 'c', 'grid-column' ] ].map( ( [ sel, skip ] ) => ( { sel: `.${ sel }`, props: Object.keys( VALUES ).filter( ( p ) => p !== skip && pick( [ 0, 1, 1 ] ) ).map( ( property ) => ( { property, values: pick( [ { 1440: 1, 768: 1, 375: 1 }, { 1440: 1 }, { 768: 1 }, { 375: 1 } ] ) } ) ).map( ( d ) => ( { property: d.property, values: Object.fromEntries( Object.keys( d.values ).map( ( w ) => [ w, pick( VALUES[ d.property ] ) ] ) ) } ) ) } ) );
			const alone = rules.map( ( { sel, props } ) => [ [ 1440, '' ], [ 768, '@media (min-width: 768px) and (max-width: 1023px)' ], [ 375, '@media (max-width: 767px)' ] ].map( ( [ w, q ] ) => {
				const rule = `& ${ sel } { ${ props.filter( ( d ) => d.values[ w ] && ( 1440 === w || d.values[ w ] !== d.values[ 1440 ] ) ).map( ( d ) => `${ d.property }: ${ d.values[ w ] }` ).join( '; ' ) } }`;
				return q ? `${ q } { ${ rule } }` : rule;
			} ).join( ' ' ) ).join( ' ' );
			const together = rulesText( rules );
			assert.deepEqual( await painted( together ), await painted( alone ), `${ together }\n--\n${ alone }` );
			shorter += together.length < alone.length ? 1 : 0;
		}
		assert.equal( shorter, 30 );
	} finally {
		await browser.close();
	}
} );

test( 'the tablet and phone values that agree share one query, and a placed part is written in its short form', async () => {
	const { rulesText } = await import( '../lib/fill-part-css.mjs' );
	const d = ( property, wide, tablet, phone ) => ( { property, values: { 1440: wide, 768: tablet, 375: phone } } );
	assert.equal( rulesText( [ { sel: '.a', props: [ d( 'gap', '4px', '2px', '2px' ) ] } ] ), '& .a { gap: 4px; } @media (max-width: 1023px) { & .a { gap: 2px; } }' );
	assert.equal( rulesText( [ { sel: '.a', props: [ d( 'grid-area', '1 / 3 / span 2 / span 1', '1 / 3 / span 2 / span 1', '1 / 3 / span 2 / span 1' ), d( 'align-self', 'center', 'center', 'center' ), d( 'justify-self', 'start', 'start', 'start' ) ] } ] ), '& .a { grid-area: 1 / 3 / span 2; place-self: center start; }' );
} );

const MARK = { side: 'before', w: 13, h: 13, svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="#000" stroke-width="2"></path></svg>' };

test( 'MUST FAIL: a drawing the draft carries beside a part\'s words is drawn before them as a masked box in the text colour', () => {
	const r = run( [ look( 'pill', ICON_MARK, MARK ) ] );
	assert.match( r.css, /^& \.sgs-account__pill::before \{ content: ""; display: inline-block; flex: none; width: 13px; height: 13px; background-color: currentColor; -webkit-mask: url\("data:image\/svg\+xml,%3Csvg%20xmlns%3D/ );
	assert.match( r.css, /M15%205l-7%207%207%207/ );
	assert.doesNotMatch( r.css, /[<>']/ );
	assert.equal( r.gaps.length, 1 );
	assert.match( r.account.attributes.sgsCustomCss, /::before/ );
	assert.match( run( [ look( 'pill', ICON_MARK, { ...MARK, side: 'after' } ) ] ).css, /::after \{/ );
} );

test( 'negative control: no drawing, or a class the block\'s own stylesheet already draws a mark on, writes nothing', () => {
	assert.equal( run( [ look( 'pill', ICON_MARK, at( null ) ) ] ).writes.length, 0 );
	assert.equal( run( [ look( 'pill', ICON_MARK, MARK ) ], { sheet: [ { selectors: [ '.sgs-account__pill::before' ], body: 'content: "x"' } ] } ).writes.length, 0 );
	assert.equal( iconRule( 'a b; c', MARK ), null );
	assert.equal( iconRule( '.x', { ...MARK, w: 0 } ), null );
} );

test( 'the drawing a part\'s instances all carry is read at 1440, and none when they differ or hold none', () => {
	const m = ( v ) => ( { styles: { 'icon:mark': v } } );
	const json = JSON.stringify( MARK );
	assert.deepEqual( iconMarkOf( { 1440: [ m( json ), m( json ) ] } ), MARK );
	assert.equal( iconMarkOf( { 1440: [ m( json ), m( '' ) ] } ), null );
	assert.equal( iconMarkOf( { 1440: [ m( '' ) ] } ), null );
	assert.equal( iconMarkOf( { 1440: [ m( '{bad' ) ] } ), null );
	assert.equal( iconMarkOf( { 1440: [ m( JSON.stringify( { ...MARK, side: 'over' } ) ) ] } ), null );
	const [ l ] = cssLooksOf( { block: 'sgs/account', build: { noSetting: [] }, live: { back: '.sgs-account__od-back' }, reads: { back: { 1440: [ m( json ) ] }, plain: { 1440: [ m( '' ) ] } } } );
	assert.deepEqual( [ l.property, l.selector, l.draft[ 375 ].side ], [ ICON_MARK, '.sgs-account__od-back', 'before' ] );
	assert.equal( cssLooksOf( { block: 'sgs/account', build: { noSetting: [] }, live: {}, reads: { back: { 1440: [ m( json ) ] } } } ).length, 0, 'a part with no live selector is not drawn' );
} );

const hover = ( part, property, value, over = {} ) => look( part, property, value, { state: 'hover', beyond: true, direct: true, ...over } );

test( 'MUST FAIL: hover looks share a rule where they are the same, for a pointer that can hover, and the parts that keep still come last', () => {
	const r = run( [
		hover( 'save', 'transform', 'translate(-3px, -3px)' ), hover( 'save', 'background-color', '#ffffff' ),
		hover( 'again', 'background-color', '#ffffff' ), hover( 'again', 'transform', 'translate(-3px, -3px)' ),
		hover( 'tab', 'transform', 'none', { still: true } ), hover( 'link', 'transform', 'none' ),
	] );
	assert.equal( r.account.attributes.sgsCustomCss, '@media (hover: hover) { & .sgs-account__save:hover, & .sgs-account__again:hover { transform: translate(-3px, -3px); background-color: #ffffff; } & .sgs-account__link:hover { transform: none; } & .sgs-account__tab:hover { transform: none; } }' );
	assert.equal( r.gaps.find( ( g ) => 'hover' === g.state ).control[ 0 ], 'a hover transform setting on sgs/account .sgs-account__save' );
} );

test( 'MUST FAIL: a pressed look comes after the hover it overrides, outside the query that leaves out a touch screen', () => {
	const press = ( part, property, value ) => hover( part, property, value, { state: 'active' } );
	const r = run( [ press( 'save', 'transform', 'translate(3px, 3px)' ), hover( 'save', 'transform', 'translate(-3px, -3px)' ), press( 'again', 'transform', 'translate(3px, 3px)' ), press( 'again', 'padding', 4 ) ] );
	assert.equal( r.account.attributes.sgsCustomCss, '@media (hover: hover) { & .sgs-account__save:hover { transform: translate(-3px, -3px); } } & .sgs-account__save:active, & .sgs-account__again:active { transform: translate(3px, 3px); }' );
	assert.equal( r.gaps.find( ( g ) => 'active' === g.state ).control[ 0 ], 'a pressed transform setting on sgs/account .sgs-account__save' );
	assert.equal( run( [ press( 'save', 'transform', 'none' ) ] ).account.attributes.sgsCustomCss, '& .sgs-account__save:active { transform: none; }' );
} );

test( 'a hover that differs by width has its own rule with the widths, and a look a hover cannot state is left out', () => {
	const r = run( [ hover( 'card', 'box-shadow', { 1440: 'none', 768: 'none', 375: '0 0 1px 0 red' } ), hover( 'card', 'padding', 4 ) ] );
	assert.match( r.account.attributes.sgsCustomCss, /^& \.sgs-account__card:hover \{ box-shadow: none; \} @media \(max-width: 767px\) \{ & \.sgs-account__card:hover \{ box-shadow: 0 0 1px 0 red; \} \}$/ );
} );

test( 'a part\'s resting look and its hover of the same property are both written, with the resting transition', () => {
	const r = run( [ look( 'pill', 'color', '#111111', { beyond: true } ), hover( 'pill', 'color', '#222222' ), look( 'pill', 'transition', { 1440: 'color 0.2s' }, { beyond: true, direct: true } ) ] );
	assert.match( r.account.attributes.sgsCustomCss, /color: #111111/ );
	assert.match( r.account.attributes.sgsCustomCss, /transition: color 0\.2s/ );
	assert.match( r.account.attributes.sgsCustomCss, /:hover \{ color: #222222; \}/ );
} );

test( 'MUST FAIL: rules past the cap are written without the spaces a browser does not need, and paint the same', () => {
	const looks = [ look( 'card', 'padding', { top: 5, right: 9, bottom: 5, left: 9 } ), look( 'card', 'letter-spacing', 0.5 ), hover( 'card', 'transform', 'translate(-2px, -2px)' ) ];
	const spaced = run( looks ).account.attributes.sgsCustomCss;
	const r = run( looks, { cap: spaced.length - 1 } ).account.attributes.sgsCustomCss;
	assert.equal( r, '& .sgs-account__card{padding:5px 9px;letter-spacing:.5px}@media (hover:hover){& .sgs-account__card:hover{transform:translate(-2px,-2px)}}' );
	assert.equal( tight( '& .a::before { content: "x; y 0.5 {"; width: calc(1px + 10.5px); grid-area: 1 / 2; grid-template-columns: 1fr auto 1fr auto; }' ), '& .a::before{content:"x; y 0.5 {";width:calc(1px + 10.5px);grid-area:1 / 2;grid-template-columns:1fr auto 1fr auto}' );
} );

test( 'MUST FAIL: the box of a shared element is written on the other part where the part with the box has no one look to write', () => {
	const ground = look( 'a', 'background-color', '#FFFAF0', { at: [ 'E1' ], shares: [ 'box' ] } );
	const none = look( 'box', 'background-color', at( null ), { at: [ 'E1' ], shares: [ 'a' ] } );
	assert.match( run( [ ground, none ] ).css, /sgs-account__a \{ background-color/ );
	assert.match( run( [ ground ] ).css, /sgs-account__a \{ background-color/, 'nor where it was not read' );
	assert.doesNotMatch( run( [ ground, look( 'box', 'background-color', '#FFFAF0', { at: [ 'E1' ], shares: [ 'a' ] } ) ] ).css, /sgs-account__a\b/ );
} );

test( 'MUST FAIL: a field named by the end of its name is written, and a look that cannot be safe CSS says so', () => {
	const named = look( 'postcode', 'text-transform', 'uppercase', { selector: '.sgs-account__addr-form input[name$="_postcode"]', beyond: true, direct: true } );
	assert.match( run( [ named ] ).css, /input\[name\$="_postcode"\] \{ text-transform: uppercase; \}/ );
	const r = run( [ { ...named, selector: '.a{} input' } ] );
	assert.ok( r.notes.some( ( n ) => n.includes( 'the text-transform of postcode' ) ) );
} );

test( 'MUST FAIL: a plain link keeps the room above and below its words, and a button, a paragraph or a link with no such room is left as it is', () => {
	const markup = () => '<a class="sgs-account__back" href="#"></a><p class="sgs-account__note"></p>';
	const of = ( part, pad, more = [] ) => run( [ look( part, 'padding', pad ), ...more ], { markup } ).css;
	const room = { top: 6, right: 0, bottom: 6, left: 0 };
	assert.match( of( 'back', room ), /sgs-account__back:where\(:not\(\[hidden\]\)\) \{ padding: 6px 0[^;]*; display: inline-block; \}/ );
	assert.doesNotMatch( of( 'note', room ), /display/, 'not a link' );
	assert.doesNotMatch( of( 'back', { top: 0, right: 8, bottom: 0, left: 8 } ), /display/, 'no room above or below' );
	assert.doesNotMatch( of( 'back', room, [ look( 'back', 'background-color', '#ffffff' ) ] ), /display/, 'a button is a box already' );
	const carried = run( [ look( 'back', 'padding', room, { inLine: true } ) ], { markup } ).css;
	assert.match( carried, /sgs-account__back \{ padding: 6px 0/ );
	assert.doesNotMatch( carried, /display/, 'its line already takes the room in its margin' );
} );

test( 'MUST FAIL: a rule that displays an element leaves one the block has put away hidden, and a rule that says nothing of display is as it was', () => {
	const shown = ( values ) => unlessHidden( '.edit', [ { property: 'padding', values: { 1440: '6px' } }, { property: 'display', values } ] );
	assert.equal( shown( { 1440: 'inline-block' } ), '.edit:where(:not([hidden]))' );
	assert.equal( shown( { 1440: 'none', 375: 'flex' } ), '.edit:where(:not([hidden]))', 'at one width only' );
	assert.equal( shown( { 1440: 'none' } ), '.edit', 'a part that is hidden anyway' );
	assert.equal( unlessHidden( '.edit', [ { property: 'color', values: { 1440: 'red' } } ] ), '.edit' );
} );

test( 'MUST FAIL: a look the block already paints is settled, never unmapped, and one that is not names why', () => {
	const equal = run( [ look( 'plain', 'color', '#141414' ) ] );
	assert.deepEqual( [ equal.unmapped.length, equal.answered.length ], [ 0, 1 ] );
	assert.match( equal.answered[ 0 ].settledDetail, /already paints/ );
	const why = ( l, over ) => run( [ l ], over ).unmapped[ 0 ]?.code;
	assert.equal( why( look( 'pill', 'margin-top', '4px' ) ), 'property-not-written' );
	assert.equal( why( look( 'pill', 'color', '#000000', { conflicts: [ 1 ] } ) ), 'draft-copies-differ' );
	assert.equal( why( look( 'pill', 'color', '#000000', { selector: '.a::before' } ) ), 'no-live-selector' );
	assert.equal( why( look( 'pill', 'color', '#000000' ), { db: dbOf( { css: false } ) } ), 'no-custom-css-setting' );
} );

test( 'MUST FAIL: a look a placed setting paints is settled only where the node holds the draft value in it', () => {
	const flatRun = ( saved ) => {
		const flat = [ { name: 'sgs/account', attributes: saved } ];
		const l = look( 'box', 'padding', { top: 5, right: 5, bottom: 5, left: 5 } );
		return partCssWrites( { looks: [ l ], nodes: [ { index: 0, name: 'sgs/account', parent: null, targets: [] } ], flat, refOf: () => 'r', reads: { widths: {} }, db: dbOf(), unmapped: [ { block: 'sgs/account', slot: 'box', property: 'padding', reason: 'part-look in: a look the draft element carries and no setting of its part holds' } ], sheet: () => [] } );
	};
	assert.equal( flatRun( { boxPadding: { desktop: { top: '5px', right: '5px', bottom: '5px', left: '5px' } } } ).unmapped.length, 0 );
	assert.equal( flatRun( {} ).unmapped[ 0 ].code, 'setting-left-empty: boxPadding' );
	assert.equal( flatRun( { boxPadding: { desktop: '9px' } } ).unmapped[ 0 ].code, 'setting-holds-another-value: boxPadding' );
} );

test( 'MUST FAIL: a setting left empty is settled where the shop read found it draws the draft, and stays a row where it does not', () => {
	const of = ( statuses ) => partCssWrites( { looks: [ look( 'box', 'padding', { top: 5, right: 5, bottom: 5, left: 5 } ) ], statuses, nodes: [ { index: 0, name: 'sgs/account', parent: null, targets: [] } ], flat: [ { name: 'sgs/account', attributes: {} } ], refOf: () => 'r', reads: { widths: {} }, db: dbOf(), unmapped: [ { block: 'sgs/account', slot: 'box', property: 'padding', reason: 'part-look in: a look the draft element carries and no setting of its part holds' } ], sheet: () => [] } );
	assert.equal( of( { 'sgs/account': { boxPadding: 'atDefault' } } ).unmapped.length, 0 );
	assert.equal( of( { 'sgs/account': { boxPadding: 'unpaired' } } ).unmapped[ 0 ].code, 'setting-left-empty: boxPadding' );
} );

test( 'a letter spacing saved in ems shows the same draft pixels', () => {
	assert.ok( settingShows( { property: 'letter-spacing', saved: 0.12, css: '1.56px', fontPx: 13 } ) );
	assert.ok( ! settingShows( { property: 'letter-spacing', saved: 0.12, css: '2.6px', fontPx: 13 } ) );
	assert.ok( ! settingShows( { property: 'padding', saved: 0.12, css: '1.56px', fontPx: 13 } ) );
} );

// One drawn total row has two part names (`total-row` and `totals-footer-item`): the divider setting filed under the first holds the
// line, so the second name writes no second one.
const dividerDb = () => {
	const db = new DatabaseSync( ':memory:' );
	db.exec( 'CREATE TABLE block_attributes (block_slug TEXT, attr_name TEXT, css_element TEXT, css_property TEXT, css_state TEXT); CREATE TABLE setting_placements (block_slug TEXT, setting TEXT, part TEXT, props TEXT, state TEXT)' );
	db.prepare( 'INSERT INTO block_attributes (block_slug, attr_name, css_element) VALUES (?, ?, ?)' ).run( 'sgs/account', 'sgsCustomCss', null );
	db.prepare( 'INSERT INTO block_attributes (block_slug, attr_name, css_element) VALUES (?, ?, ?)' ).run( 'sgs/account', 'totalDivider', 'total-row' );
	db.prepare( 'INSERT INTO setting_placements VALUES (?, ?, ?, ?, ?)' ).run( 'sgs/account', 'totalDivider', 'sgs-account__wrap', '["border-width","border-style","border-color"]', '' );
	return db;
};

test( 'MUST FAIL: a divider line setting that holds the draft\'s line is read as showing it, width, style and colour', () => {
	const saved = { desktop: { width: '2px', style: 'dashed', colour: '#3a2a22' } };
	assert.ok( settingShows( { property: 'border-width', saved, css: '2px 0 0' } ) );
	assert.ok( settingShows( { property: 'border-width', saved, css: '2px 0 0 0' } ) );
	assert.ok( settingShows( { property: 'border-style', saved, css: 'dashed' } ) );
	assert.ok( settingShows( { property: 'border-color', saved, css: '#3A2A22' } ) );
	assert.ok( ! settingShows( { property: 'border-width', saved, css: '1px 0 0' } ) );
	assert.ok( ! settingShows( { property: 'border-style', saved, css: 'solid' } ) );
	assert.ok( ! settingShows( { property: 'border-color', saved, css: '#000000' } ) );
} );

test( 'the line the total row\'s divider setting holds is not written again under the row\'s other name', () => {
	const item = { shares: [ 'total-row' ] };
	const r = run( [ look( 'item', 'border-style', 'dashed', item ), look( 'item', 'border-width', { top: 2, right: 0, bottom: 0, left: 0 }, item ) ], { db: dividerDb() } );
	assert.equal( r.css, '' );
} );

test( 'a border on every edge is not the one-edge line a divider setting holds', () => {
	const saved = { desktop: { width: '2px', style: 'dashed', colour: '#3a2a22' } };
	assert.ok( ! settingShows( { property: 'border-width', saved, css: '2px 2px 2px 2px' } ) );
	assert.ok( ! settingShows( { property: 'border-width', saved, css: '2px 0 2px' } ) );
} );

test( 'MUST FAIL: a hover movement the block\'s root motion holds is not written again on the part that is the same draft element', () => {
	const moves = look( 'pill', 'transform', 'translate(-2px, -2px)', { state: 'hover' } );
	const held = [ { node: 'sgs/account', slot: '.sgs-account__pill', property: 'transform', reason: 'root-held' } ];
	const through = ( { motion = { translateX: '-2px' }, devices, settled = held, row = moves } = {} ) => {
		const flat = [ { name: 'sgs/container', attributes: {} }, { name: 'sgs/account', attributes: { sgsMotion: { v: 1, elements: { root: { hover: { state: { values: motion, ...( devices ? { devices } : {} ) } } } } } } } ];
		const nodes = [ { index: 0, name: 'sgs/container', parent: null, targets: [ { id: '0:', slot: '' } ] }, { index: 1, name: 'sgs/account', parent: 0, targets: [] } ];
		return partCssWrites( { looks: [ row ], nodes, flat, refOf: ( n ) => n.name, reads: { widths: {} }, db: dbOf(), settled, unmapped: [], sheet: () => SHEET } ).gaps.map( ( g ) => g.css ).join( ' ' );
	};
	assert.equal( through(), '' );
	assert.equal( through( { motion: {}, devices: { Tablet: { translateY: '-2px' } } } ), '', 'held at a narrower device' );
	// The opposite cases: each writes the part's own rule.
	assert.match( through( { settled: [] } ), /sgs-account__pill:hover/, 'the part is another element than the root' );
	assert.match( through( { settled: [ { ...held[ 0 ], slot: '.sgs-account__box' } ] } ), /sgs-account__pill:hover/, 'another part is the root element' );
	assert.match( through( { motion: { paintDuration: '0.2s' } } ), /translate\(-2px, -2px\)/, 'the root hover times a colour and moves nothing' );
	assert.match( through( { row: look( 'pill', 'color', '#ff0000', { state: 'hover' } ) } ), /color: #ff0000/i, 'a colour is no movement' );
	assert.match( through( { row: look( 'pill', 'opacity', '0.5', { state: 'hover' } ) } ), /opacity: 0\.5/, 'the root holds a move, not an opacity' );
} );

test( 'a saved setting of a part read from the same draft element holds its property without a placement row', () => {
	const pad = { top: 24, right: 24, bottom: 24, left: 24 };
	const db = dbOf();
	db.prepare( "INSERT INTO block_attributes VALUES ('sgs/account', 'cardPadding', 'card', 'padding', NULL)" ).run();
	const under = ( px, shares ) => {
		const flat = [ { name: 'sgs/container', attributes: {} }, { name: 'sgs/account', attributes: px ? { cardPadding: { desktop: { top: px, right: px, bottom: px, left: px } } } : {} } ];
		const nodes = [ { index: 0, name: 'sgs/container', parent: null, targets: [ { id: '0:', slot: '' } ] }, { index: 1, name: 'sgs/account', parent: 0, targets: [] } ];
		const reads = { widths: Object.fromEntries( W.map( ( w ) => [ w, { '0:': { styles: STYLES } } ] ) ) };
		return partCssWrites( { looks: [ look( 'column', 'padding', pad, { shares } ) ], nodes, flat, refOf: ( n ) => n.name, reads, db, unmapped: [], sheet: () => SHEET } ).gaps.length;
	};
	assert.equal( under( '24px', [ 'card' ] ), 0 );
	assert.equal( under( '8px', [ 'card' ] ), 0, 'one box, one owner: the card draws it' );
	assert.notEqual( under( '', [ 'card' ] ), 0 );
	assert.notEqual( under( '24px', [] ), 0 );
} );

// A shadow is saved as its lengths, its colour in the setting beside it, on a setting no calibration has placed: the wrapper the
// draft draws with the same element (a checkout's side column and its summary card) takes no second shadow.
test( 'a shadow another part of the element saved with its colour beside it is not written again', () => {
	const db = dbOf();
	db.prepare( "INSERT INTO block_attributes (block_slug, attr_name, css_element, css_property) VALUES ('sgs/account', 'cardShadow', 'card', 'box-shadow')" ).run();
	const snapshot = { palette: [ { slug: 'ink', colour: { r: 58, g: 42, b: 34, a: 1 } } ] };
	const shadow = { x: 8, y: 8, blur: 0, spread: 0, colour: '#3A2A22' };
	const column = look( 'column', 'box-shadow', shadow, { at: [ 'E1' ], shares: [ 'card' ] } );
	const write = ( attributes ) => {
		const flat = [ { name: 'sgs/container', attributes: {} }, { name: 'sgs/account', attributes } ];
		const nodes = [ { index: 0, name: 'sgs/container', parent: null, targets: [ { id: '0:', slot: '' } ] }, { index: 1, name: 'sgs/account', parent: 0, targets: [] } ];
		return partCssWrites( { looks: [ column ], nodes, flat, refOf: ( n ) => n.name, reads: { widths: {} }, db, snapshot, unmapped: [], sheet: () => SHEET } ).writes.length;
	};
	assert.equal( write( { cardShadow: '8px 8px 0 0', cardShadowColour: 'ink' } ), 0, 'the card holds it' );
	assert.equal( write( { cardShadow: '4px 4px 0 0', cardShadowColour: 'ink' } ), 0, 'one box, one owner: a second shadow is not drawn over it' );
	assert.notEqual( write( {} ), 0, 'an empty setting holds nothing' );
	const shows = ( colour ) => settingShows( { property: 'box-shadow', saved: '8px 8px 0 0', colour, css: '8px 8px 0px 0px #3A2A22', snapshot } );
	assert.equal( shows( 'ink' ), true, 'a setting and the colour beside it show the draft\'s shadow' );
	assert.equal( shows( '#ff0000' ), false, 'another colour is another shadow' );
} );

// One draft box has one owner: a part read from a box another part or block draws gets none of that box.
const BOX = { padding: { top: 20, right: 20, bottom: 20, left: 20 }, 'border-width': { top: 2, right: 2, bottom: 2, left: 2 }, 'border-style': 'solid', 'border-color': '#3B2A20', 'border-radius': '12px', 'background-color': '#FCE8EC' };
const boxLooks = ( part, over ) => Object.entries( BOX ).map( ( [ property, value ] ) => look( part, property, value, over ) );
const owns = ( { part, cls, names } ) => {
	const db = dbOf();
	for ( const [ name, property ] of names ) {
		db.prepare( 'INSERT INTO block_attributes (block_slug, attr_name, css_element, css_property) VALUES (?, ?, ?, ?)' ).run( 'sgs/account', name, part, property );
		cls && db.prepare( 'INSERT INTO setting_placements VALUES (?, ?, ?, ?, ?)' ).run( 'sgs/account', name, cls, JSON.stringify( [ property ] ), '' );
	}
	return db;
};
const boxed = ( { looks, db, saved, parent = false, tpl = 'Root/71#0', sheet = SHEET } ) => {
	const flat = [ { name: parent ? 'sgs/account' : 'sgs/container', attributes: parent ? saved : {} }, { name: 'sgs/account', attributes: parent ? {} : saved } ];
	const root = ( index, t ) => ( { index, name: flat[ index ].name, parent: index ? 0 : null, targets: [ { id: `${ index }:`, slot: '', finder: { tpl: t } } ] } );
	const nodes = parent ? [ root( 0, tpl ), { ...root( 1, 'Root/99#0' ), name: 'sgs/inner' } ] : [ root( 0, 'Root/1#0' ), root( 1, tpl ) ];
	parent && ( flat[ 1 ].name = 'sgs/inner', db.prepare( 'INSERT INTO block_attributes (block_slug, attr_name) VALUES (?, ?)' ).run( 'sgs/inner', 'sgsCustomCss' ) );
	const r = partCssWrites( { looks, nodes, flat, refOf: ( n ) => n.name, reads: { widths: {} }, db, unmapped: [], sheet: () => sheet, markup: () => '' } );
	return r.gaps.map( ( g ) => g.css ).join( ' ' );
};

test( 'MUST FAIL: a box another part\'s setting already draws is not drawn again by the part that shares it, whatever value that setting holds', () => {
	const db = owns( { part: 'picker', names: [ [ 'pickerColour', 'border-color' ], [ 'pickerRadius', 'border-radius' ] ] } );
	const css = boxed( { looks: boxLooks( 'area', { at: [ 'Product/32#0' ], shares: [ 'picker' ] } ), db, saved: { pickerColour: { desktop: 'mm-cocoa' }, pickerRadius: '14' } } );
	assert.doesNotMatch( css, /border/ );
	assert.match( css, /padding: 20px/, 'the other part holds no padding' );
} );

test( 'MUST FAIL: the block that is the box keeps it: a part read from its root element gets none of it, in this block or inside it', () => {
	const names = [ [ 'panelPadding', 'padding' ], [ 'panelBorderWidth', 'border-width' ], [ 'panelBackground', 'background-color' ] ];
	const saved = { panelPadding: { desktop: { top: 16, right: 16, bottom: 16, left: 16 } }, panelBorderWidth: '1px', panelBackground: 'mm-pink' };
	const own = boxed( { looks: boxLooks( 'fields', { at: [ 'Checkout/71#0' ] } ), db: owns( { part: 'panel', cls: 'ROOT', names } ), saved } );
	assert.doesNotMatch( own, /padding|border-(width|style|color)|background/ );
	assert.match( own, /border-radius: 12px/, 'the root holds no corners' );
	const inner = boxed( { looks: boxLooks( 'fields', { block: 'sgs/inner', at: [ 'Checkout/71#0' ] } ), db: owns( { part: 'panel', cls: 'ROOT', names } ), saved, parent: true } );
	assert.doesNotMatch( inner, /padding|border-width|background/ );
} );

test( 'a part whose box no other holds keeps it, and a reset is still written', () => {
	const db = owns( { part: 'panel', cls: 'ROOT', names: [ [ 'panelBackground', 'background-color' ] ] } );
	const elsewhere = boxed( { looks: boxLooks( 'fields', { at: [ 'Checkout/80#0' ] } ), db, saved: { panelBackground: 'mm-pink' } } );
	assert.match( elsewhere, /background-color: #FCE8EC/i );
	const empty = boxed( { looks: boxLooks( 'fields', { at: [ 'Checkout/71#0' ] } ), db: owns( { part: 'panel', cls: 'ROOT', names: [ [ 'panelBackground', 'background-color' ] ] } ), saved: {} } );
	assert.match( empty, /background-color: #FCE8EC/i );
	const zero = { top: 0, right: 0, bottom: 0, left: 0 };
	const reset = boxed( { looks: [ look( 'fields', 'padding', zero, { at: [ 'Checkout/71#0' ], shares: [ 'picker' ] } ) ], db: owns( { part: 'picker', names: [ [ 'pickerPadding', 'padding' ] ] } ), saved: { pickerPadding: '8px' }, tpl: 'Root/2#0', sheet: [ { selectors: [ '.sgs-account__fields' ], body: 'padding: 6px' } ] } );
	assert.match( reset, /padding: 0/ );
} );

test( 'two parts read from one element the draft gives no address share it: one box, written once', () => {
	const inst = ( key ) => ( { 1440: [ { key, named: null } ] } );
	const where = sharedParts( { field: inst( 'main>textarea:1' ), fields: inst( 'main>textarea:1' ), other: inst( 'main>div:2' ) } );
	assert.deepEqual( where( 'fields' ).sameBox, [ 'field' ] );
	assert.deepEqual( where( 'fields' ).shares, [] );
	assert.deepEqual( where( 'other' ).sameBox, [] );
} );

// A pill inside the account's row is drawn by another block, whose own sheet spaces and fades its words; its picked rule restores them.
const PICKER = [
	{ selectors: [ '.sgs-picker__sub' ], body: 'letter-spacing: 0.02em; opacity: 0.72' },
	{ selectors: [ '.sgs-picker__input:checked ~ .sgs-picker__sub' ], body: 'opacity: 1' },
];
const sub = ( property, value ) => look( 'sub', property, value, { selector: '.sgs-account__row .sgs-picker__sub' } );
const sheets = ( picker ) => ( b ) => ( 'sgs/picker' === b ? picker : [] );

test( 'a part another block draws is judged by that block\'s sheet: its spacing and its fade are written back to the draft\'s', () => {
	const r = run( [ sub( 'letter-spacing', '0' ), sub( 'opacity', '1' ) ], { sheets: sheets( PICKER ) } );
	assert.match( r.css, /\.sgs-picker__sub \{ letter-spacing: 0; opacity: 1; \}/ );
} );

test( 'a picked or pointed-at rule is not what the block paints at rest', () => {
	const picked = [ { selectors: [ '.sgs-picker__option--selected .sgs-picker__sub' ], body: 'letter-spacing: 0.02em; opacity: 0.5' }, { selectors: [ '.sgs-picker__sub:hover' ], body: 'opacity: 0.6' } ];
	assert.equal( run( [ sub( 'letter-spacing', '0' ), sub( 'opacity', '1' ) ], { sheets: sheets( picked ) } ).css, '' );
} );

test( 'opacity is written only over a fade: not where nothing fades the part, and never over a closed one', () => {
	assert.equal( run( [ sub( 'opacity', '1' ) ], { sheets: sheets( [] ) } ).css, '' );
	assert.equal( run( [ sub( 'opacity', '1' ) ], { sheets: sheets( [ { selectors: [ '.sgs-picker__sub' ], body: 'opacity: 0' } ] ) } ).css, '' );
	assert.equal( run( [ sub( 'opacity', '0.72' ) ], { sheets: sheets( PICKER ) } ).css, '', 'the draft fades it as much' );
} );

test( 'MUST FAIL: a node drawn as another thing than its block\'s other nodes takes none of their looks', () => {
	const flat = [ { name: 'sgs/account', attributes: {} }, { name: 'sgs/account', attributes: {} } ];
	const nodes = [ 0, 1 ].map( ( index ) => ( { index, name: 'sgs/account', parent: null, targets: [] } ) );
	const r = partCssWrites( { apart: new Set( [ flat[ 1 ] ] ), looks: [ look( 'pill', 'color', '#6F6152', { state: 'hover' } ) ], nodes, flat, refOf: ( n ) => n.name, reads: { widths: {} }, db: dbOf(), unmapped: [], sheet: () => SHEET } );
	assert.match( flat[ 0 ].attributes.sgsCustomCss, /sgs-account__pill:hover/ );
	assert.equal( flat[ 1 ].attributes.sgsCustomCss, undefined );
	assert.equal( r.writes.length, r.writes.filter( ( w ) => 0 === w.index ).length );
} );

test( 'the swatch filter\'s chips are told apart from the word chips by the tree', () => {
	const chips = () => ( { name: 'woocommerce/product-filter-chips', attributes: {} } );
	const group = ( heading ) => [ { name: 'sgs/heading', attributes: { className: heading } }, { name: 'woocommerce/product-filter-attribute', innerBlocks: [ chips() ] } ];
	const tree = [ { name: 'woocommerce/product-filters', innerBlocks: [ ...group( 'sgs-shop-filters__group-heading' ), ...group( 'sgs-shop-filters__group-heading sgs-filter-swatches' ) ] } ];
	const found = swatchChipsOf( tree );
	assert.equal( found.length, 1 );
	assert.equal( found[ 0 ], tree[ 0 ].innerBlocks[ 3 ].innerBlocks[ 0 ] );
} );

test( 'MUST FAIL: a look is left to the block where it saves a setting of the family that paints it', () => {
	const flatLook = () => look( 'pill', 'color', '#111111', { beyond: true, yields: '^ordersPill[A-Za-z]*Text$' } );
	const flat = run( [ flatLook() ] );
	assert.match( flat.account.attributes.sgsCustomCss, /color: #111111/ );
	const node = { name: 'sgs/account', attributes: { ordersPillCompletedText: 'success' } };
	const r = partCssWrites( { looks: [ flatLook() ], nodes: [ { index: 0, name: 'sgs/account', parent: null, targets: [] } ], flat: [ node ], refOf: ( n ) => n.name, reads: { widths: Object.fromEntries( W.map( ( w ) => [ w, {} ] ) ) }, db: dbOf(), unmapped: [], sheet: () => SHEET } );
	assert.equal( r.writes.length, 0 );
	assert.equal( node.attributes.sgsCustomCss, undefined );
} );

test( 'MUST FAIL: a paint in the item\'s own colour is written on its selector, though a paint is no look written otherwise', () => {
	const paint = 'linear-gradient(135deg, var(--own), rgb(239, 234, 226))';
	const given = ( over ) => run( [ look( 'pill', 'background-image', paint, { beyond: true, direct: true, ...over } ) ] ).css;
	assert.match( given( { itemPaint: true } ), /& \.sgs-account__pill \{ background-image: linear-gradient\(135deg, var\(--own\), rgb\(239, 234, 226\)\); \}/ );
	assert.equal( given( {} ), '' );
} );
