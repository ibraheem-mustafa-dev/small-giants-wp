// A text property the draft states on a block's root reaches every part of the block that prints text, so a root's rule is left out
// only when each such part keeps the draft's value without it (lib/fill-text-home.mjs::textHome, ::textOpen). Mama's header top bar
// (sgs/trust-bar) is the real case: the draft's bar sets weight 700 and every message and dot inherits it; labelFontWeight paints
// the messages' label part, the dot between two messages (`__separator`) has no setting and its default paint is another weight.
// Before: the root answered "held by labelFontWeight" whenever any setting painted the property on a part below it, and a part
// holding only a glyph (a dot, an arrow, a star) was not counted as printing text, so the dots drew the block's default weight.
// Now the dot is an unheld part, the root's rule is not left out, and lib/fill-residual-css.mjs::residualCssWrites writes the
// root's `font-weight: 700` as Custom CSS even though the row arrived refused as `unpaired-part` (the setting sits on the label).
// A root read for its own text look carries the words of every element inside it (`words`, `textLines`), so `directText` says whether the
// words sit in the root itself (lib/fill-read-collect.mjs). Negative controls: every part held, a part that shows the draft's value by its default paint, a wrapper whose words the inner
// part prints, no part printing text, whitespace and zero-width marks. Mutation list: tests/fill-text-home-root-parts.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { textHome, textOpen, paintsGlyphs } from '../lib/fill-text-home.mjs';
import { residualCssWrites } from '../lib/fill-residual-css.mjs';
import { openDb } from '../lib/db.mjs';
import fs from 'node:fs';

const db = openDb();
const BADGE = '.sgs-trust-bar__badge:nth-of-type(1)';
const LABEL = `${ BADGE } > .sgs-trust-bar__badge-label`;
const DOT = `${ BADGE } > .sgs-trust-bar__separator`;
const TARGETS = [ { id: 'r', slot: '' }, { id: 'b', slot: BADGE }, { id: 'l', slot: LABEL }, { id: 'd', slot: DOT } ];
const rec = { name: 'sgs/trust-bar', index: 0, targets: TARGETS };
const WIDTHS = [ 375, 768, 1440 ];
const dflt = ( slot, v ) => ( { [ slot ]: Object.fromEntries( WIDTHS.map( ( w ) => [ w, { 'font-weight': v } ] ) ) } );
const cal = ( elements = {} ) => ( {
	settings: { labelFontWeight: { slot: LABEL, slots: [ LABEL ], property: 'font-weight', state: null, reaches: [ LABEL ] } },
	elements: { [ LABEL ]: dflt( LABEL, '600' )[ LABEL ], ...elements },
} );
const node = { attributes: { labelFontWeight: '700' } };
// The draft: the bar's words sit in the message span (the badge, whose words the label prints) and the dot span; both draw 700.
const draft = ( { dot = { words: '\u00B7', textLines: 1, styles: { 'font-weight': '700' } }, label = { words: 'Free delivery', textLines: 1, styles: { 'font-weight': '700' } } } = {} ) => ( {
	widths: Object.fromEntries( WIDTHS.map( ( w ) => [ w, { r: { words: '' }, b: { ...label, textLines: 1 }, l: label, d: dot } ] ) ),
} );
const ask = ( o = {} ) => textHome( { db, rec, node, reads: draft(), target: TARGETS[ 0 ], cal: cal(), prop: 'font-weight', ...o } );

test( 'MUST FAIL: a root whose message label holds the weight by a setting is still ruled while the dot beside it holds nothing', () => {
	assert.equal( ask(), null );
	assert.deepEqual( textOpen( { db, rec, node, reads: draft(), target: TARGETS[ 0 ], cal: cal(), prop: 'font-weight' } ).unheld.map( ( t ) => t.id ), [ 'd' ] );
} );

test( 'MUST FAIL: a glyph alone (a dot, an arrow, a star) is text a part prints', () => {
	for ( const glyph of [ '\u00B7', '\u2192', '\u2726', '+', '|' ] ) {
		assert.equal( paintsGlyphs( glyph ), true, glyph );
		assert.equal( ask( { reads: draft( { dot: { words: glyph, textLines: 1, styles: { 'font-weight': '700' } } } ) } ), null, `${ glyph } left to the root's rule` );
	}
} );

test( 'negative controls: the parts are all held by a setting or by a default paint equal to the draft, so the root keeps no rule of its own', () => {
	const dotSetting = { settings: { ...cal().settings, dotWeight: { slot: DOT, slots: [ DOT ], property: 'font-weight', state: null } }, elements: cal().elements };
	assert.equal( ask( { cal: dotSetting, node: { attributes: { ...node.attributes, dotWeight: '700' } } } ), 'labelFontWeight', 'a setting of the node paints the dot' );
	assert.equal( ask( { cal: dotSetting } ), null, 'a setting the node does not hold paints nothing' );
	assert.equal( ask( { cal: cal( dflt( DOT, '700' ) ) } ), 'labelFontWeight', 'the dot already draws 700 by default' );
	assert.equal( ask( { cal: cal( dflt( DOT, '600' ) ) } ), null, 'the dot draws 600 by default, the draft 700' );
	assert.equal( ask( { cal: cal( { [ DOT ]: { 375: { 'font-weight': '700' }, 768: { 'font-weight': '700' }, 1440: { 'font-weight': '600' } } } ) } ), null, 'one width differs' );
} );

test( 'negative controls: a wrapper whose words an inner part prints, a part with no words and marks that paint nothing are no text part', () => {
	const alone = { ...draft(), widths: Object.fromEntries( WIDTHS.map( ( w ) => [ w, { ...draft().widths[ w ], d: { words: '', textLines: 0 } } ] ) ) };
	assert.equal( ask( { reads: alone } ), 'labelFontWeight', 'the badge wraps the label (same words), the dot prints nothing' );
	for ( const mark of [ '', '   ', '\u200B', ' \u200B\u2060 ' ] ) {
		assert.equal( paintsGlyphs( mark ), false, JSON.stringify( mark ) );
	}
	assert.equal( ask( { reads: draft( { dot: { words: ' \u200B ', textLines: 1, styles: { 'font-weight': '700' } } } ) } ), 'labelFontWeight' );
	const none = { widths: Object.fromEntries( WIDTHS.map( ( w ) => [ w, { r: { words: '' } } ] ) ) };
	assert.equal( textOpen( { db, rec, node, reads: none, target: TARGETS[ 0 ], cal: cal(), prop: 'font-weight' } ).shown.length, 0 );
	assert.equal( ask( { reads: none } ), 'labelFontWeight', 'no part prints text, so the setting is the root\'s home as before' );
} );

test( 'MUST FAIL: a part beside another part with the same words (not inside it) is still a text part', () => {
	const beside = draft( { dot: { words: 'Free delivery', textLines: 1, styles: { 'font-weight': '700' } } } );
	assert.equal( ask( { reads: beside } ), null );
	assert.deepEqual( textOpen( { db, rec, node, reads: beside, target: TARGETS[ 0 ], cal: cal(), prop: 'font-weight' } ).shown.map( ( t ) => t.id ), [ 'l', 'd' ] );
} );

// A text span inside the label (a link's text span inside the link a setting paints) inherits the label's value: it needs no rule above.
const INNER = `${ LABEL } > .sgs-trust-bar__inner`;
const innerRec = { ...rec, targets: [ ...TARGETS, { id: 'x', slot: INNER } ] };
const innerReads = ( x ) => ( { widths: Object.fromEntries( WIDTHS.map( ( w ) => [ w, { ...draft().widths[ w ], x } ] ) ) } );
const askInner = ( x, extra = {} ) => textHome( { db, rec: innerRec, node, reads: innerReads( x ), target: TARGETS[ 0 ], cal: cal( dflt( DOT, '700' ) ), prop: 'font-weight', ...extra } );

test( 'MUST FAIL: a text part inside a part a setting paints, showing the same value, is held by that part', () => {
	assert.equal( askInner( { words: 'Free delivery', textLines: 1, styles: { 'font-weight': '700' } } ), 'labelFontWeight' );
} );

test( 'negative controls: an inner text part showing another value, no value read, or no overlap with the painted part is not held by it', () => {
	assert.equal( askInner( { words: 'Free delivery', textLines: 1, styles: { 'font-weight': '400' } } ), null, 'another value' );
	assert.equal( askInner( { words: 'Free delivery', textLines: 1 } ), null, 'no value read' );
	assert.equal( askInner( { words: 'Free delivery', textLines: 1, styles: { 'font-weight': '700' } }, { reads: { widths: Object.fromEntries( WIDTHS.map( ( w ) => [ w, { ...draft().widths[ w ], l: { missing: true }, x: { words: 'Free delivery', textLines: 1, styles: { 'font-weight': '700' } } } ] ) ) } } ), null, 'the painted part is never read beside it' );
	assert.equal( askInner( { words: 'Free delivery', textLines: 1, styles: { 'font-weight': '700' } }, { node: { attributes: {} } } ), null, 'the setting is not set on the node' );
} );

test( 'negative controls: no setting of the node on a part, a state, a pseudo-element and a property that does not inherit are no home', () => {
	assert.equal( ask( { node: { attributes: {} } } ), null, 'the root has no home without a set setting' );
	assert.equal( ask( { state: 'hover' } ), null );
	assert.equal( ask( { prop: 'padding-top' } ), null );
	assert.equal( textOpen( { db, rec, node, reads: draft(), target: { id: 'x', slot: `${ BADGE }::before` }, cal: cal(), prop: 'font-weight' } ), null );
} );

// The residual pass: the root's refused text row becomes the root's rule when an unheld part prints text.
const refusal = ( prop, value, kind = 'unpaired-part' ) => ( { node: 'n0', block: 'sgs/trust-bar', slot: '', state: null, property: prop, value, reason: `${ kind }: labelFontWeight paints the label part (calibrated at "${ LABEL }"), but ${ prop } ${ value } was read from "", an element the draft does not pair to that part` } );
function pass( { reads = draft(), cal: c = cal(), rows = [ refusal( 'font-weight', '700' ) ], attrs = node.attributes } = {} ) {
	const flat = [ { name: 'sgs/trust-bar', attributes: { ...attrs }, ref: 'n0' } ];
	const nodes = [ { index: 0, name: 'sgs/trust-bar', parent: null, node: flat[ 0 ], children: [], targets: TARGETS.map( ( t ) => ( { ...t, index: 0, finder: t.slot || 'root' } ) ) } ];
	const out = residualCssWrites( { nodes, flat, refOf: ( n ) => n.ref, reads, db, unmapped: rows, calFor: () => c, snapshot: { palette: [], spacing: [], fontSizes: [], fontFamilies: [] }, scope: 'fix', date: '2026-12-21' } );
	return { out, css: flat[ 0 ].attributes.sgsCustomCss };
}
const rootReads = ( weight, extra = {} ) => ( { widths: Object.fromEntries( WIDTHS.map( ( w ) => [ w, { ...draft().widths[ w ], r: { words: '', styles: { 'font-weight': weight } }, ...extra } ] ) ) } );

test( 'MUST FAIL: the root\'s weight, refused because labelFontWeight sits on the label, is written on the root while the dot has no setting', () => {
	const { out, css } = pass( { reads: rootReads( '700' ) } );
	assert.match( String( css ), /font-weight: 700/, `${ css }` );
	assert.equal( out.classes.residual, 1 );
	assert.equal( out.classes.route, 0 );
} );

test( 'MUST FAIL: a reach-only refusal of the root is the root\'s rule in the same way', () => {
	const { css } = pass( { reads: rootReads( '700' ), rows: [ refusal( 'font-weight', '700', 'reach-only' ) ] } );
	assert.match( String( css ), /font-weight: 700/ );
} );

test( 'negative controls: no root rule when every part is held, the row is a state, is read on a part, or the property does not inherit', () => {
	const held = pass( { reads: rootReads( '700' ), cal: cal( dflt( DOT, '700' ) ) } );
	assert.equal( held.css, undefined, 'the dot draws 700 by default' );
	assert.equal( held.out.classes.route, 1 );
	assert.equal( pass( { reads: rootReads( '700' ), rows: [ { ...refusal( 'font-weight', '700' ), state: 'hover' } ] } ).css, undefined );
	assert.equal( pass( { reads: rootReads( '700' ), rows: [ { ...refusal( 'font-weight', '700' ), slot: LABEL } ] } ).css, undefined );
	const onBadge = pass( { reads: rootReads( '700' ), rows: [ { ...refusal( 'font-weight', '700' ), slot: BADGE } ] } );
	assert.doesNotMatch( String( onBadge.css ), /^& \{/, 'a part\'s own refused row is not the root\'s rule: it goes to the fallback for that part' );
	assert.equal( pass( { reads: rootReads( '700' ), rows: [ refusal( 'padding-top', '4px', 'reach-only' ) ] } ).css, undefined );
	assert.equal( pass( { reads: rootReads( '700' ), rows: [ refusal( 'line-height', '15px', 'reach-only' ) ] } ).css, undefined, 'a line height is judged by its own guards' );
	assert.equal( pass( { reads: rootReads( '700' ), rows: [ refusal( 'letter-spacing', 'normal', 'reach-only' ), refusal( 'text-transform', 'none', 'reach-only' ), refusal( 'font-style', 'normal', 'reach-only' ) ] } ).css, undefined, 'a value that is the property\'s initial one states nothing' );
	assert.match( String( pass( { reads: rootReads( '700' ), rows: [ refusal( 'text-transform', 'uppercase' ) ] } ).css ), /text-transform: uppercase/, 'another value is the root\'s' );
	assert.equal( pass( { reads: rootReads( '700' ), rows: [ { ...refusal( 'font-weight', '700' ), reason: 'equal-judging: labelFontWeight paints font-weight on this part' } ] } ).css, undefined, 'only a refusal for where the setting sits' );
} );

test( 'over-breadth: a root rule that would reach text the draft styles otherwise is still refused (textLeak)', () => {
	// The dot draws 700 like the root; the badge's own message text draws 400 in the draft and no setting of the node paints it.
	const rd = { widths: Object.fromEntries( WIDTHS.map( ( w ) => [ w, { r: { words: '', styles: { 'font-weight': '700' } }, b: { words: 'Free delivery', textLines: 1, styles: { 'font-weight': '700' } }, l: { words: 'Free delivery', textLines: 1, styles: { 'font-weight': '700' } }, d: { words: '\u00B7', textLines: 1, styles: { 'font-weight': '700' } }, x: { words: 'Note', textLines: 1, styles: { 'font-weight': '400' } } } ] ) ) };
	const withNote = [ ...TARGETS, { id: 'x', slot: '.sgs-trust-bar__note' } ];
	const flat = [ { name: 'sgs/trust-bar', attributes: { ...node.attributes }, ref: 'n0' } ];
	const nodes = [ { index: 0, name: 'sgs/trust-bar', parent: null, node: flat[ 0 ], children: [], targets: withNote.map( ( t ) => ( { ...t, index: 0, finder: t.slot || 'root' } ) ) } ];
	const out = residualCssWrites( { nodes, flat, refOf: ( n ) => n.ref, reads: rd, db, unmapped: [ refusal( 'font-weight', '700' ) ], calFor: () => cal(), snapshot: { palette: [], spacing: [], fontSizes: [], fontFamilies: [] }, scope: 'fix', date: '2026-12-21' } );
	assert.equal( flat[ 0 ].attributes.sgsCustomCss, undefined );
	assert.match( out.refused.map( ( r ) => r.reason ).join( '|' ), /would reach \.sgs-trust-bar__note/ );
} );

// The bar is read for its own text look: its `words` and `textLines` cover every message and dot inside it. Only `directText` tells that
// none of the words sit in the bar itself, which is what makes the parts the ones that print them.
const rootRead = ( extra ) => ( { widths: Object.fromEntries( WIDTHS.map( ( w ) => [ w, { ...draft().widths[ w ], r: { words: 'Free delivery \u00B7 With you in 3 days', textLines: 1, ...extra } } ] ) ) } );

test( 'MUST FAIL: a root read for its own text look whose words sit in the parts is judged by its parts (directText false)', () => {
	assert.equal( textOpen( { db, rec, node, reads: rootRead( { directText: false } ), target: TARGETS[ 0 ], cal: cal(), prop: 'font-weight' } ).unheld.length, 1 );
	assert.equal( ask( { reads: rootRead( { directText: false } ), cal: cal( dflt( DOT, '700' ) ) } ), 'labelFontWeight' );
} );

test( 'negative controls: words directly in the root, and a read that records no directText (judged by its text lines as before), are the root\'s own', () => {
	assert.equal( textOpen( { db, rec, node, reads: rootRead( { directText: true } ), target: TARGETS[ 0 ], cal: cal(), prop: 'font-weight' } ), null );
	assert.equal( textOpen( { db, rec, node, reads: rootRead( {} ), target: TARGETS[ 0 ], cal: cal(), prop: 'font-weight' } ), null, 'textLines alone: the old judgement' );
	assert.equal( textOpen( { db, rec, node, reads: rootRead( { textLines: 0 } ), target: TARGETS[ 0 ], cal: cal(), prop: 'font-weight' } ).unheld.length, 1, 'no text lines, no words of its own' );
} );

test( 'the collector records directText beside textLines, for the element it reads for its own look', () => {
	const src = fs.readFileSync( new URL( '../lib/fill-read-collect.mjs', import.meta.url ), 'utf8' );
	assert.match( src, /snap\.directText = direct;/ );
	assert.match( src, /const direct = \[ \.\.\.el\.childNodes \]\.some\( \( c \) => \( 3 === c\.nodeType \|\| filledIn\( c \) \) && '' !== c\.textContent\.trim\(\) \);/ );
} );
