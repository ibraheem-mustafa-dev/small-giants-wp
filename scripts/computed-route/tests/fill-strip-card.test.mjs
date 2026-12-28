// A pinned timeline's swipe cards (lib/fill-strip-card.mjs): where the draft stacks a card's picture over a padded year and text
// block, the timeline's card takes the stacked layout and the paddings the draft's boxes show, and its strip takes no gutter of its own
// when the root already takes the track's padding. Pure functions over reads; no site is contacted. The boxes are the Indus Our Story
// strip's, read at 375 and 768. Mutation list: tests/fill-strip-card.mutations.json. Run: node --test tests/fill-strip-card.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripCardWrites, stripListWrites, stripSidesHeld, stripRule, tiersOf } from '../lib/fill-strip-card.mjs';
import os from 'node:os';
import { validate, addEntries, load } from '../lib/ledger.mjs';
import { judgeDivergence } from '../../parity/lib/divergences.mjs';
import { db, REPO, CLIENTS } from './fix-skeleton-helper.mjs';
import { loadFacts, decisionsProblems } from '../lib/skeleton-facts.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const RULE = stripRule();
const E = '.sgs-timeline__list > .sgs-timeline__entry:nth-of-type(1)';
const SLOT = { list: '.sgs-timeline__list', entry: E, media: `${ E } > .sgs-timeline__media-slot`, date: `${ E } > .sgs-timeline__date`, title: `${ E } > .sgs-timeline__content > .sgs-timeline__title`, description: `${ E } > .sgs-timeline__content > .sgs-timeline__description` };
const BOX = {
	768: { entry: { x: 32, y: 1356.734, w: 394.234, h: 440.125 }, media: { x: 33, y: 1357.734, w: 392.234, h: 190 }, date: { x: 55, y: 1569.734, w: 348.234, h: 50.391 }, title: { x: 55, y: 1634.125, w: 348.234, h: 32.547 }, description: { x: 55, y: 1674.672, w: 348.234, h: 99.188 } },
	375: { entry: { x: 20, y: 1135.703, w: 281.391, h: 522.266 }, media: { x: 21, y: 1136.703, w: 279.391, h: 190 }, date: { x: 43, y: 1348.703, w: 235.391, h: 50.391 }, title: { x: 43, y: 1413.094, w: 235.391, h: 65.094 }, description: { x: 43, y: 1486.188, w: 235.391, h: 148.781 } },
};
function setup( { box = BOX, attrs = {}, share = true, name = 'sgs/timeline' } = {} ) {
	const root = { id: '0:', slot: '', finder: { tpl: 'Root/444#0' } };
	const targets = [ root, ...Object.entries( SLOT ).map( ( [ k, slot ] ) => ( { id: `0:${ slot }`, slot, finder: 'list' === k && ! share ? { tpl: 'Root/9#0' } : 'list' === k ? { tpl: 'Root/444#0' } : { tpl: `Root/${ k.length }#0` } } ) ) ];
	const widths = { 1440: {} };
	for ( const [ w, parts ] of Object.entries( box ) ) {
		widths[ w ] = Object.fromEntries( Object.entries( parts ).map( ( [ k, r ] ) => [ `0:${ SLOT[ k ] }`, { rect: r, inFlow: true, styles: { 'margin-top': '0px', 'margin-bottom': '0px' } } ] ) );
	}
	return { nodes: [ { index: 0, name, parent: null, targets } ], flat: [ { name, attributes: { collapsePoint: 1024, ...attrs }, ref: 'cr-ref-about-14' } ], reads: { widths } };
}
const run = ( s, extra = {} ) => stripCardWrites( { ...s, refOf: ( n ) => n.ref, rule: RULE, scope: 'about', entries: [], date: '2026-12-19', ...extra } );
const SIDES = ( t, r, b, l ) => ( { top: `${ t }px`, right: `${ r }px`, bottom: `${ b }px`, left: `${ l }px` } );

test( 'MUST FAIL: a card whose picture stands over its year and words is stacked, the year and the text area take the draft\'s padding, and the strip takes no gutter', () => {
	const s = setup( { attrs: { contentPadding: { top: '0px', bottom: '0px' }, dateRingPadding: { desktop: { right: '0px' }, mobile: { left: '0px' } } } } );
	const r = run( s );
	const a = s.flat[ 0 ].attributes;
	assert.deepEqual( a.cardLayout, { tablet: 'stacked', mobile: 'stacked' } );
	assert.deepEqual( a.dateRingPadding, { desktop: { right: '0px' }, tablet: SIDES( 22, 22, 0, 22 ), mobile: SIDES( 22, 22, 0, 22 ) }, 'the year takes the space under the picture and the card\'s side insets; a tier\'s own values replace the generic ones' );
	assert.deepEqual( a.contentPadding, { desktop: { top: '0px', bottom: '0px' }, tablet: SIDES( 0, 22, 22, 22 ), mobile: SIDES( 0, 22, 22, 22 ) }, 'a bare box is the desktop box' );
	assert.deepEqual( a.dateMargin, { tablet: SIDES( 0, 0, 0, 0 ), mobile: SIDES( 0, 0, 0, 0 ) } );
	assert.deepEqual( a.panelContentGutter, { mobile: 0 } );
	assert.deepEqual( r.writes.map( ( w ) => w.attr ), [ 'cardLayout', 'dateRingPadding', 'contentPadding', 'dateMargin', 'panelContentGutter' ] );
	assert.ok( r.writes.every( ( w ) => 'strip-card' === w.how && w.widths.join() === '375,768' ) );
	assert.equal( r.notes.length, 1 );
} );

test( 'the values Fill writes that the draft\'s elements do not read are named in the divergence ledger at the strip\'s widths', () => {
	const r = run( setup() );
	assert.equal( validate( r.ledger ), true );
	assert.deepEqual( r.ledger.map( ( e ) => [ e.path.replace( E, 'E' ), e.property, e.widths, e.expected.value ] ), [
		[ 'E', 'display', [ 375, 768 ], 'grid' ],
		[ 'E > .sgs-timeline__date', 'padding-top', [ 375, 768 ], '22px' ],
		[ 'E > .sgs-timeline__date', 'padding-right', [ 375, 768 ], '22px' ],
		[ 'E > .sgs-timeline__date', 'padding-left', [ 375, 768 ], '22px' ],
		[ '.sgs-timeline__list', 'padding-left', [ 375, 768 ], '0px' ],
		[ '.sgs-timeline__list', 'padding-right', [ 375, 768 ], '0px' ],
	] );
	const judge = ( width, key, path_, draft, live ) => judgeDivergence( r.ledger, { state: 'base', width }, { ref: 'cr-ref-about-14', path: path_, key, draft, live }, 1 );
	assert.ok( judge( 768, 'display', E, 'block', 'grid' ) );
	assert.ok( judge( 375, 'padding-left', SLOT.date, '0px', '22px' ) );
	assert.ok( judge( 375, 'padding-left', SLOT.list, '32px', '0px' ) );
	assert.ok( ! judge( 375, 'padding-left', SLOT.date, '0px', '10px' ), 'another live value is still a divergence' );
	assert.ok( ! judge( 1440, 'display', E, 'block', 'grid' ), 'a width the strip does not draw is no divergence' );
	assert.deepEqual( run( setup(), { entries: r.ledger } ).ledger, [], 'an entry the ledger already holds is not added again' );
} );

test( 'the date\'s padding-left and the list\'s padding-left are two entries on the ledger file, not one', () => {
	const r = run( setup() );
	const file = path.join( fs.mkdtempSync( path.join( os.tmpdir(), 'strip-card-ledger-' ) ), 'divergences.json' );
	fs.writeFileSync( file, '[]' );
	addEntries( file, r.ledger );
	assert.equal( load( file ).length, r.ledger.length );
	assert.equal( load( file ).filter( ( e ) => 'padding-left' === e.property ).length, 2 );
} );

test( 'a tier whose card does not stack is left alone: the picture beside its text, a card not read', () => {
	const beside = structuredClone( BOX );
	beside[ 768 ].media = { x: 33, y: 1357.734, w: 150, h: 440 };
	beside[ 768 ].date = { x: 200, y: 1369, w: 220, h: 50 };
	beside[ 768 ].title = { x: 200, y: 1434, w: 220, h: 32 };
	const s = setup( { box: beside } );
	run( s );
	assert.deepEqual( s.flat[ 0 ].attributes.cardLayout, { mobile: 'stacked' }, 'only the width where the picture stands over the text' );
	const gone = setup();
	gone.reads.widths[ 768 ][ `0:${ SLOT.media }` ] = { missing: true };
	run( gone );
	assert.deepEqual( gone.flat[ 0 ].attributes.cardLayout, { mobile: 'stacked' } );
	const none = setup( { box: { } } );
	assert.deepEqual( run( none ), { writes: [], notes: [], ledger: [] } );
	const other = setup( { name: 'sgs/container' } );
	assert.deepEqual( run( other ), { writes: [], notes: [], ledger: [] }, 'only the block the rule names' );
} );

test( 'a card is stacked only when its year and title share a column, its picture is drawn in flow, and the first entry\'s parts are the ones read', () => {
	const columns = structuredClone( BOX );
	columns[ 768 ].title.x = 200;
	const a = setup( { box: columns } );
	run( a );
	assert.deepEqual( a.flat[ 0 ].attributes.cardLayout, { mobile: 'stacked' }, 'a title beside the year is no stack' );
	const floating = setup();
	floating.reads.widths[ 768 ][ `0:${ SLOT.media }` ].inFlow = false;
	run( floating );
	assert.deepEqual( floating.flat[ 0 ].attributes.cardLayout, { mobile: 'stacked' }, 'a picture out of flow is no part of the card' );
	const second = setup();
	const later = second.nodes[ 0 ].targets.find( ( t ) => t.slot === SLOT.date );
	second.nodes[ 0 ].targets.unshift( { ...later, id: '0:later', slot: SLOT.date.replace( 'nth-of-type(1)', 'nth-of-type(2)' ) } );
	second.reads.widths[ 768 ][ '0:later' ] = { rect: { x: 900, y: 1, w: 5, h: 5 }, inFlow: true, styles: {} };
	second.reads.widths[ 375 ][ '0:later' ] = second.reads.widths[ 768 ][ '0:later' ];
	run( second );
	assert.deepEqual( second.flat[ 0 ].attributes.cardLayout, { tablet: 'stacked', mobile: 'stacked' }, 'the first entry\'s year, not a later one\'s' );
} );

test( 'what a setting already holds in another tier or side is kept', () => {
	const s = setup( { attrs: { panelContentGutter: { desktop: 40 }, dateMargin: { tablet: { bottom: '8px' } } } } );
	s.reads.widths[ 768 ][ `0:${ SLOT.date }` ].styles[ 'margin-bottom' ] = '8px';
	run( s );
	assert.deepEqual( s.flat[ 0 ].attributes.panelContentGutter, { desktop: 40, mobile: 0 } );
	assert.equal( s.flat[ 0 ].attributes.dateMargin.tablet.bottom, '8px', 'a side the draft gives a margin keeps the value written for it' );
} );

test( 'the strip keeps its own gutter where the root and the list are read at different draft elements, and a year margin the draft draws is not zeroed', () => {
	const s = setup( { share: false } );
	s.reads.widths[ 768 ][ `0:${ SLOT.date }` ].styles[ 'margin-bottom' ] = '8px';
	const r = run( s );
	assert.equal( s.flat[ 0 ].attributes.panelContentGutter, undefined );
	assert.ok( ! r.ledger.some( ( e ) => e.path === SLOT.list ) );
	assert.deepEqual( s.flat[ 0 ].attributes.dateMargin.tablet, { top: '0px', right: '0px', left: '0px' }, 'the side the draft gives a margin is left to it' );
} );

test( 'tiersOf reads a bare box as the desktop box and keeps a tier object as it is; the rule names settings the block has; Fill runs the pass after the generic passes', () => {
	assert.deepEqual( tiersOf( { top: '1px' } ), { desktop: { top: '1px' } } );
	assert.deepEqual( tiersOf( { tablet: { top: '1px' } } ), { tablet: { top: '1px' } } );
	assert.deepEqual( tiersOf( {} ), {} );
	assert.deepEqual( tiersOf( undefined ), {} );
	assert.deepEqual( Object.keys( RULE.strip ).filter( ( k ) => 'parts' !== k && 'scope' !== k ).sort(), [ 'cardLayout', 'contentPadding', 'dateMargin', 'datePadding', 'gutter', 'hintSpacing', 'padding', 'rootPadding' ] );
	const fill = fs.readFileSync( path.join( HERE, '../fill.mjs' ), 'utf8' );
	assert.match( fill, /stripCardWrites\( \{ nodes, flat, refOf, reads, rule: stripRule\(\), scope: o\.surface, entries: divergenceLedger\.entries\(\) \} \)/ );
	assert.ok( fill.indexOf( 'stripCardWrites( {' ) > fill.indexOf( 'listGapWrites( {' ), 'after the generic passes' );
	assert.match( fill, /PASS_SIGNED_IN, PASS_STRIP_CARD, PASS_PIN_STAGE \]\.includes\( w\.how \)/, 'the card\'s writes are no read-confirmed values' );
} );

// The draft's swipe track (Indus Our Story at 375 and 768): it pads 6px above and 20px below its cards, scrolls sideways, and
// the hint above it keeps 14px of space. The root is read at the same draft element as the list.
function swipeRow( { scrolls = true, share = true, attrs = {} } = {} ) {
	const list = { id: '0:.sgs-timeline__list', slot: SLOT.list, finder: { tpl: share ? 'Root/444#0' : 'Root/9#0' } };
	const widths = {};
	for ( const w of [ 375, 768, 1440 ] ) {
		widths[ w ] = {
			[ list.id ]: { rect: { x: 0, y: 1129.703, w, h: 548 }, content: { w: scrolls && w < 1440 ? 1511 : w, h: 548 }, inFlow: true, styles: { 'padding-top': '6px', 'padding-bottom': '20px' } },
			'0:': { rect: { x: 0, y: 1129.703, w, h: 548 }, insideBoxes: [ { x: 20, y: 1092.453, w: 335, h: 23.25 } ], inFlow: true, styles: {} },
		};
	}
	const root = { id: '0:', slot: '', finder: { tpl: 'Root/444#0' } };
	return { nodes: [ { index: 0, name: 'sgs/timeline', parent: null, targets: [ root, list ] } ], flat: [ { name: 'sgs/timeline', attributes: { mobileLayout: 'carousel', ...attrs }, ref: 'cr-ref-about-14' } ], reads: { widths } };
}
const runRow = ( s ) => stripListWrites( { ...s, refOf: ( n ) => n.ref, rule: RULE, scope: 'about', entries: [], date: '2026-12-26' } );

test( 'MUST FAIL: a swipe row takes the draft track\'s top and bottom padding and the space under the hint, and the root takes none at those widths', () => {
	const s = swipeRow( { attrs: { padding: { desktop: { top: '0px', bottom: '10px' }, tablet: { top: '6px', right: '32px', bottom: '20px', left: '32px' } } } } );
	const r = runRow( s );
	const a = s.flat[ 0 ].attributes;
	assert.deepEqual( a.stripPadding, { tablet: { top: '6px', bottom: '20px', right: '0px', left: '0px' }, mobile: { top: '6px', bottom: '20px', right: '0px', left: '0px' } } );
	assert.deepEqual( a.panelHintSpacing, { tablet: 14, mobile: 14 } );
	assert.deepEqual( a.padding, { desktop: { top: '0px', bottom: '10px' }, tablet: { top: '0px', right: '32px', bottom: '0px', left: '32px' }, mobile: { top: '0px', bottom: '0px' } } );
	assert.deepEqual( r.ledger.map( ( e ) => [ e.path, e.property, e.widths, e.expected.value ] ), [ [ '', 'padding-top', [ 375, 768 ], '0px' ], [ '', 'padding-bottom', [ 375, 768 ], '0px' ], [ SLOT.list, 'padding-left', [ 375, 768 ], '0px' ], [ SLOT.list, 'padding-right', [ 375, 768 ], '0px' ] ] );
	assert.equal( validate( r.ledger ), true );
} );

// Real case: the generic reading wrote the track's 20px and 32px sides onto the root and the list, so every card came out 34px
// (375) and 36px (768) narrower than the draft's.
test( 'MUST FAIL: side padding the generic reading put on both the root and the list stays on the root alone', () => {
	const s = swipeRow( { attrs: { padding: { tablet: { right: '32px', left: '32px' }, mobile: { right: '20px', left: '20px' } }, stripPadding: { tablet: { right: '32px', left: '32px' }, mobile: { right: '20px', left: '20px' } } } } );
	runRow( s );
	const { padding, stripPadding } = s.flat[ 0 ].attributes;
	assert.deepEqual( [ stripPadding.mobile.left, stripPadding.mobile.right, stripPadding.tablet.left, stripPadding.tablet.right ], [ '0px', '0px', '0px', '0px' ] );
	assert.deepEqual( [ padding.mobile.left, padding.tablet.right ], [ '20px', '32px' ] );
	const own = swipeRow( { share: false, attrs: { stripPadding: { mobile: { right: '20px', left: '20px' } } } } );
	runRow( own );
	assert.equal( own.flat[ 0 ].attributes.stripPadding.mobile.left, '20px', 'a list read at its own element keeps the sides it was read with' );
} );

// A side padding is held once: where the root holds the space, the list takes none of its own and the step ladder writes none.
test( 'MUST FAIL: where the root holds the side space on desktop, the list keeps no side padding there, and the ladder is told to leave its sides alone', () => {
	const attrs = { mobileLayout: 'vertical', padding: { desktop: { left: 'max(40px, calc(50vw - 580px))', right: 'max(40px, calc(50vw - 580px))' } }, stripPadding: { desktop: { top: '10px', right: '140px', bottom: '10px', left: '140px' } } };
	const s = swipeRow( { attrs } );
	const held = stripSidesHeld( { ...s, refOf: ( n ) => n.ref, rule: RULE } );
	assert.deepEqual( [ ...held.keys() ], [ 'left', 'right' ].map( ( side ) => `cr-ref-about-14|${ SLOT.list }|padding-${ side }` ) );
	assert.deepEqual( [ ...[ ...held.values() ][ 0 ] ], [ 'desktop', 'tablet', 'mobile' ] );
	const r = runRow( s );
	assert.deepEqual( s.flat[ 0 ].attributes.stripPadding, { desktop: { top: '10px', bottom: '10px' } } );
	assert.deepEqual( r.ledger.map( ( e ) => [ e.path, e.property, e.widths ] ), [ [ SLOT.list, 'padding-left', [ 1440 ] ], [ SLOT.list, 'padding-right', [ 1440 ] ] ] );
	// The opposite: a root with no side space, and a list read at its own element, keep the list's sides.
	for ( const other of [ { share: true, attrs: { ...attrs, padding: { desktop: { left: '0px', top: '6px' } } } }, { share: false, attrs } ] ) {
		const o = swipeRow( other );
		runRow( o );
		assert.equal( o.flat[ 0 ].attributes.stripPadding.desktop.left, '140px' );
		assert.equal( stripSidesHeld( { ...o, refOf: ( n ) => n.ref, rule: RULE } ).size, 0 );
	}
} );

// The draft's row pulls itself out of its section and pads itself back in: the cards slide off the screen's edge.
function pulledRow( { tablet = 32, phone = 20, desktop = { right: '40px', left: '40px' } } = {} ) {
	const s = swipeRow( { attrs: {
		collapsePoint: 1024,
		padding: { desktop, tablet: { right: '32px', left: '32px' }, mobile: { right: '20px', left: '20px' } },
		margin: { tablet: { right: '-32px', left: '-32px' }, mobile: { right: '-20px', left: '-20px' } },
		stripPadding: { desktop: { right: '140px', left: '140px' }, mobile: { right: '20px', left: '20px' } },
	} } );
	for ( const [ w, v ] of [ [ 375, phone ], [ 768, tablet ] ] ) {
		Object.assign( s.reads.widths[ w ][ `0:${ SLOT.list }` ].styles, { 'padding-left': `${ v }px`, 'padding-right': `${ v }px`, 'margin-left': `-${ v }px`, 'margin-right': `-${ v }px` } );
		s.reads.widths[ w ][ '0:' ].insideBoxes = [ { x: v, y: 1092.453, w: w - 2 * v, h: 23.25 } ];
	}
	return s;
}

test( 'MUST FAIL: a row that pulls itself out and pads itself back in leaves the root its pull and no side padding; the row takes the padding', () => {
	const s = pulledRow();
	const r = runRow( s );
	const a = s.flat[ 0 ].attributes;
	assert.deepEqual( a.panelContentGutter, { mobile: 20 } );
	assert.deepEqual( [ a.padding.mobile.left, a.padding.mobile.right, a.padding.tablet.left, a.padding.tablet.right ], [ '0px', '0px', '0px', '0px' ] );
	assert.deepEqual( a.margin.mobile, { right: '-20px', left: '-20px' } );
	assert.deepEqual( a.stripPadding, { desktop: {}, tablet: { top: '6px', bottom: '20px' }, mobile: { top: '6px', bottom: '20px' } } );
	assert.match( a.sgsCustomCss, /@media \(min-width: 768px\) and \(max-width: 1023px\) \{ & \.sgs-timeline__list \{ padding-left: 32px; padding-right: 32px; scroll-padding-inline: 32px; \} \}/ );
	// The hint above the row keeps the draft's inset on each device.
	assert.match( a.sgsCustomCss, /@media \(max-width: 767px\) \{ & \.sgs-timeline__panel-row \{ padding-left: 20px; padding-right: 20px; \} \}/ );
	assert.match( a.sgsCustomCss, /\(max-width: 1023px\) \{ & \.sgs-timeline__panel-row \{ padding-left: 32px/ );
	assert.ok( a.sgsCustomCssId );
	assert.equal( validate( r.ledger ), true );
	assert.deepEqual( r.ledger.filter( ( e ) => e.property === 'padding-left' ).map( ( e ) => [ e.path, e.widths ] ), [ [ SLOT.list, [ 1440 ] ], [ '', [ 375, 768 ] ] ] );
} );

test( 'a list that keeps a desktop side of its own states the pulled row\'s padding on the narrow tiers, so they do not inherit it', () => {
	const s = pulledRow( { desktop: { top: '6px' } } );
	runRow( s );
	const { stripPadding } = s.flat[ 0 ].attributes;
	assert.deepEqual( [ stripPadding.desktop.left, stripPadding.tablet.left, stripPadding.mobile.right ], [ '140px', '32px', '20px' ] );
} );

test( 'a pulled row with one padding for phone and tablet needs no list rule, only the hint\'s one', () => {
	const s = pulledRow( { tablet: 20 } );
	runRow( s );
	const a = s.flat[ 0 ].attributes;
	assert.deepEqual( a.panelContentGutter, { mobile: 20 } );
	assert.equal( a.sgsCustomCss, '@media (max-width: 1023px) { & .sgs-timeline__panel-row { padding-left: 20px; padding-right: 20px; } }' );
} );

test( 'a row that does not scroll sideways, or a block without the swipe layout, is left alone; a root read at another element keeps its padding', () => {
	assert.deepEqual( runRow( swipeRow( { scrolls: false } ) ), { writes: [], notes: [], ledger: [] } );
	assert.deepEqual( runRow( swipeRow( { attrs: { mobileLayout: 'vertical' } } ) ), { writes: [], notes: [], ledger: [] } );
	const s = swipeRow( { share: false } );
	const r = runRow( s );
	assert.equal( s.flat[ 0 ].attributes.padding, undefined );
	assert.ok( s.flat[ 0 ].attributes.stripPadding );
	assert.deepEqual( r.ledger, [] );
} );

test( 'the shipped strip rule names settings the framework database has, and a wrong one is refused', () => {
	const f = loadFacts( { db, client: CLIENTS.eye, repo: REPO } );
	assert.deepEqual( decisionsProblems( f ).filter( ( p ) => /pinnedPanelRow\.strip/.test( p ) ), [] );
	const bad = structuredClone( f.decisions );
	bad.rules.pinnedPanelRow.strip.cardLayout = 'noSuchCardSetting';
	assert.ok( decisionsProblems( { ...f, decisions: bad } ).some( ( p ) => /pinnedPanelRow\.strip\.cardLayout must name a setting sgs\/timeline has \(noSuchCardSetting\)/.test( p ) ) );
} );
