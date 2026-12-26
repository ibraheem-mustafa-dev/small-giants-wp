// The chrome family and the skeleton pairing. Run: node --test tests/apply-chrome.test.mjs
import { parseColour } from '../lib/normalise.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { chrome } from '../lib/apply-family-chrome.mjs';
import { idsOf, flatten, skeletonTargets, positionMatch, overlap, panelIds } from '../lib/apply-skeleton.mjs';
import { pairsOf, withSkeleton } from '../lib/apply-targets.mjs';
import { recordIndex } from '../lib/apply-records.mjs';

const at = ( f ) => ( { 1440: f, 768: f, 375: f } );
const rec = ( id, tpl, type, props, detail = ':hover rule (style-hover)' ) => ( { id, element: { dc: 'D', template_tpl_id: String( tpl ) }, trigger: { type, detail }, properties: props } );
const records = [
	rec( 'TR-025', 127, 'hover', [ { property: 'transform', from: 'translateX(var(--lx,0px))', to: 'translateX(5px)' } ] ),
	rec( 'TR-026', 128, 'hover', [ { property: 'box-shadow', from: null, to: '0 0 0 6px rgba(231,215,104,.22)' } ] ),
	rec( 'TR-101', 706, 'hover', [ { property: 'gap', from: '10px', to: '16px' } ] ),
	rec( 'TR-102', 707, 'hover', [ { property: 'transform', from: null, to: 'translateX(4px)' } ] ),
	rec( 'TR-104', 709, 'hover', [ { property: 'transform', from: null, to: 'translateX(-4px)' } ] ),
	rec( 'TR-103', 708, 'hover', [ { property: 'transform', from: null, to: 'translateY(-2px)' } ] ),
];
const recordsIndex = recordIndex( records, 'D' );
const ctx = ( o ) => ( { saved: {}, draft: at( null ), live: at( null ), aux: {}, recordsIndex, clientData: {}, ...o, target: { ref: 'cr-ref-x-1', key: 'cr-ref-x-1', tpl: 'Root/1#0', owns: [], ...o.target } } );

test( 'skeleton ids: a list, a range with a dash, an alternative', () => {
	assert.deepEqual( idsOf( '9+39' ), [ 9, 39 ] );
	assert.deepEqual( idsOf( '671–674' ), [ 671, 672, 673, 674 ] );
	assert.deepEqual( idsOf( '54/58' ), [ 54, 58 ] );
	assert.deepEqual( idsOf( undefined ), [] );
} );

const nodes = flatten( [ { b: 'sgs/a', t: '1', c: [ { b: 'sgs/row', t: '2' }, { b: 'sgs/logo', t: '4' }, { b: 'sgs/row', t: '6' }, { slot: 'burger', t: '8' } ] } ] );
const saved = { 'cr-ref-x-0': { block: 'sgs/a' }, 'cr-ref-x-1': { block: 'sgs/row' }, 'cr-ref-x-2': { block: 'sgs/logo' }, 'cr-ref-x-3': { block: 'sgs/row' } };

test( 'skeleton pairing: an unpaired block takes the unclaimed ref between its neighbours; a wrapper aliases its paired descendant; a slot carries its parent', () => {
	const pairs = [ { ref: 'cr-ref-x-0', tpl: 'Root/1#0' }, { ref: 'cr-ref-x-2', tpl: 'Root/5#0' }, { ref: 'cr-ref-x-3', tpl: 'Root/6#0' } ];
	const out = skeletonTargets( { nodes, pairs, saved } );
	const row = out.targets.find( ( t ) => 'Root/2#0' === t.tpl );
	assert.equal( row.ref, 'cr-ref-x-1' );
	assert.equal( row.nearest_tpl, 'Root/1#0' );
	assert.equal( out.aliases[ 4 ], 'cr-ref-x-2' );
	const slot = out.targets.find( ( t ) => 'burger' === t.slot );
	assert.equal( slot.ref, 'cr-ref-x-0' );
	assert.equal( out.notes.length, 0 );
} );

test( 'skeleton pairing: no skeleton, no change; an unmatched node is reported, never guessed', () => {
	assert.deepEqual( flatten( [] ), [] );
	const out = skeletonTargets( { nodes, pairs: [ { ref: 'cr-ref-x-0', tpl: 'Root/1#0' } ], saved: { 'cr-ref-x-0': { block: 'sgs/a' } } } );
	assert.ok( out.notes.some( ( n ) => 'sgs/row' === n.block ) );
	assert.equal( out.targets.filter( ( t ) => 'sgs/row' === t.block ).length, 0 );
	assert.deepEqual( pairsOf( { pairs: [ { live: '.cr-ref-a-1', draft: { tpl: 'Root/3#0' } } ] }, {} ), [ { key: 'cr-ref-a-1', ref: 'cr-ref-a-1', tpl: 'Root/3#0', via: 'pair' } ] );
} );

test( 'position match needs 0.6 overlap, the same block and a shared word', () => {
	const box = { x: 0, y: 0, w: 100, h: 40 };
	assert.equal( overlap( box, { x: 50, y: 0, w: 100, h: 40 } ), 0.5 );
	assert.ok( positionMatch( { draft: { box, text: 'Call us today' }, live: { box: { x: 5, y: 0, w: 100, h: 40 }, text: 'call', block: 'sgs/a' }, block: 'sgs/a' } ) );
	assert.ok( ! positionMatch( { draft: { box, text: 'Call' }, live: { box: { x: 5, y: 0, w: 100, h: 40 }, text: 'Email', block: 'sgs/a' }, block: 'sgs/a' } ) );
	assert.ok( ! positionMatch( { draft: { box, text: '' }, live: { box: { x: 70, y: 0, w: 100, h: 40 }, text: '', block: 'sgs/a' }, block: 'sgs/a' } ) );
	assert.ok( ! positionMatch( { draft: { box, text: '' }, live: { box, text: '', block: 'sgs/b' }, block: 'sgs/a' } ) );
} );

// The logo's part animation is read from the draft's records of its inlined SVG (Indus round 8's hand-written
// build/logo-svgparts.json is gone): the fixture holds the logo's ten records and the animated ids of its SVG.
const LOGO = JSON.parse( fs.readFileSync( new URL( './fixtures/svg-parts-from-records/logo.json', import.meta.url ), 'utf8' ) );
const logoData = {
	inventories: {
		header: [ { key: 'Root/40#0', tpl: 40, parentKey: null }, { key: 'Root/43#0', tpl: 43, parentKey: 'Root/40#0', injected: { 1440: { source: 'assets/logo.svg' } } } ],
		drawer: [ { key: 'Root/108#0', tpl: 108, parentKey: null } ],
		// The footer's logo is an instance of the same component no record names: Root/684#0 is the <indus-logo> itself.
		footer: [ { key: 'Root/683#0', tpl: 683, parentKey: null, tag: 'a' }, { key: 'Root/684#0', tpl: 684, parentKey: 'Root/683#0', tag: 'indus-logo' } ],
		other: [ { key: 'Root/700#0', tpl: 700, parentKey: null, tag: 'div' } ],
	},
	injectedSvgs: { 'assets/hero.svg': '<svg><rect id="background"/></svg>', 'assets/logo.svg': LOGO.markup },
};
const logoCtx = ( o ) => ctx( { block: 'sgs/responsive-logo', surface: { name: 'header' }, records: LOGO.records, clientData: logoData, ...o, target: { tpl: 'Root/43#0', ...o?.target } } );

test( 'MUST FAIL: chrome logo: the parts the draft records play go to the block, and the drawer takes the chromeLogo names', () => {
	const [ op, ...rest ] = chrome.decide( logoCtx() ).filter( ( r ) => 'svgParts' === r.prop );
	assert.equal( op.status, 'op' );
	assert.deepEqual( rest, [] );
	const by = Object.fromEntries( op.writes.map( ( w ) => [ w.attr, w.value ] ) );
	assert.deepEqual( [ by.inlineSvg, by.svgPartsTrigger, by.svgPartsHoverCooldown, by.svgParts.map( ( p ) => p.target ) ], [ true, 'visible', 1400, [ 'sunrays_spin', 'sunrays_expand', 'Mountain Block', 'snow', 'darkpath', 'logo_text' ] ] );
	assert.match( op.why, /assets\/logo\.svg: L-01, L-02/ );
	// The drawer draws no injected SVG of its own: the first injected file holding the records' ids is its logo's.
	const [ d ] = chrome.decide( logoCtx( { block: 'sgs/nav-drawer', surface: { name: 'drawer' }, target: { tpl: 'Root/108#0' } } ) ).filter( ( r ) => 'svgParts' === r.prop );
	assert.ok( d.writes.some( ( w ) => 'chromeLogoSvgPartsTrigger' === w.attr && 'every-visible' === w.value ) );
	assert.deepEqual( d.writes.find( ( w ) => 'chromeLogoSvgParts' === w.attr ).value, by.svgParts );
	// The file injected under the logo is its own, even when another file holding the same ids sorts first.
	const twin = { ...logoData, injectedSvgs: { 'assets/a-copy.svg': LOGO.markup, ...logoData.injectedSvgs } };
	assert.match( chrome.decide( logoCtx( { clientData: twin } ) ).find( ( r ) => 'svgParts' === r.prop ).why, /assets\/logo\.svg: L-01/ );
	const saved = Object.fromEntries( op.writes.map( ( w ) => [ w.attr, w.value ] ) );
	assert.equal( chrome.decide( logoCtx( { saved } ) ).find( ( r ) => 'svgParts' === r.prop ).status, 'equal' );
} );

test( 'MUST FAIL: chrome logo: a logo with no injected file of its own reads the file holding the most records, not the first by name holding one', () => {
	// A hero SVG drawing the logo's sun and mountain holds every id but the wordmark's, and sorts first.
	const hero = LOGO.markup.replace( 'id="logo_text"', 'id="hero_text"' );
	const data = { ...logoData, injectedSvgs: { 'assets/about-hero.svg': hero, ...logoData.injectedSvgs } };
	const [ d ] = chrome.decide( logoCtx( { block: 'sgs/nav-drawer', surface: { name: 'drawer' }, target: { tpl: 'Root/108#0' }, clientData: data } ) ).filter( ( r ) => 'svgParts' === r.prop );
	assert.match( d.why, /assets\/logo\.svg: L-01/ );
	assert.ok( d.writes.find( ( w ) => 'chromeLogoSvgParts' === w.attr ).value.some( ( p ) => 'logo_text' === p.target && p.eachChild ), 'the letters rise each in turn' );
	// Negative controls: a file holding as many records as another keeps the first by name; the logo's own injected file wins.
	const same = { ...logoData, injectedSvgs: { 'assets/a-copy.svg': LOGO.markup, 'assets/logo.svg': LOGO.markup } };
	assert.match( chrome.decide( logoCtx( { block: 'sgs/nav-drawer', surface: { name: 'drawer' }, target: { tpl: 'Root/108#0' }, clientData: same } ) ).find( ( r ) => 'svgParts' === r.prop ).why, /assets\/a-copy\.svg: L-01/ );
	assert.match( chrome.decide( logoCtx( { clientData: { ...data, injectedSvgs: { 'assets/a.svg': LOGO.markup, ...data.injectedSvgs } } } ) ).find( ( r ) => 'svgParts' === r.prop ).why, /assets\/logo\.svg: L-01/ );
} );

test( 'MUST FAIL: chrome logo: an instance of the recorded component no record names (the footer logo) takes the component records', () => {
	const at = ( o ) => chrome.decide( logoCtx( o ) ).filter( ( r ) => 'svgParts' === r.prop );
	const [ foot ] = at( { surface: { name: 'footer' }, target: { tpl: 'Root/683#0' } } );
	assert.equal( foot.status, 'op' );
	assert.equal( foot.writes.find( ( w ) => 'svgParts' === w.attr ).value.length, 6 );
	// A plain element is no instance, and a record whose selector starts at a plain tag names no component.
	assert.match( at( { surface: { name: 'other' }, target: { tpl: 'Root/700#0' } } )[ 0 ].why, /no animation record/ );
	const plain = LOGO.records.map( ( r ) => ( { ...r, element: { ...r.element, selector: r.element.selector.replace( '<indus-logo>', '<div>' ) } } ) );
	const otherData = { ...logoData, inventories: { ...logoData.inventories, footer: [ { key: 'Root/684#0', tpl: 684, parentKey: null, tag: 'div' } ] } };
	assert.match( at( { records: plain, clientData: otherData, surface: { name: 'footer' }, target: { tpl: 'Root/684#0' } } )[ 0 ].why, /no animation record/ );
} );

test( 'negative controls: chrome logo: no record around the logo, no SVG holding the ids, and a record no part plays are rows', () => {
	const rows = ( o ) => chrome.decide( logoCtx( o ) ).filter( ( r ) => 'svgParts' === r.prop );
	assert.match( rows( { records: [] } )[ 0 ].why, /no animation record of an inlined SVG's parts on Root\/43#0/ );
	assert.match( rows( { target: { tpl: 'Root/77#0' } } )[ 0 ].why, /no animation record/ );
	assert.match( rows( { clientData: { ...logoData, injectedSvgs: { 'assets/hero.svg': '<svg/>' } } } )[ 0 ].why, /no SVG the draft injects holds the ids/ );
	const thrice = { ...LOGO.records[ 3 ], id: 'L-99', iterations: 3 };
	const withBad = rows( { records: [ ...LOGO.records, thrice ] } );
	assert.equal( withBad[ 0 ].status, 'op' );
	assert.match( withBad[ 1 ].why, /L-99 on snow: it plays 3 times/ );
	const hero = { ...LOGO.records[ 3 ], id: 'A-30', element: { nearest_tpl_id: '40', selector: 'inlined SVG → [id="background"]' }, trigger: { type: 'mount' } };
	assert.deepEqual( rows( { records: [ ...LOGO.records, hero ] } ).map( ( r ) => r.status ), [ 'op' ], 'a record of another SVG under the same element is not one of the logo records' );
} );

test( 'chrome logo: a draft logo that is a picture (an img at every width) has no parts to animate, so no svgParts row, MUST FAIL before', () => {
	const img = at( { tag: 'img' } );
	const logoRows = ( o ) => chrome.decide( ctx( { block: 'sgs/responsive-logo', ...o } ) ).filter( ( r ) => 'svgParts' === r.prop );
	assert.deepEqual( logoRows( { draft: img } ), [] );
	assert.deepEqual( logoRows( { draft: img, records: LOGO.records, clientData: logoData, surface: { name: 'header' }, target: { tpl: 'Root/43#0' } } ), [] );
	// Negative controls: an inline svg, a custom element drawing one, and a logo drawn as an img only at some widths keep the row.
	assert.equal( logoRows( { draft: at( { tag: 'svg' } ) } )[ 0 ].status, 'no-setting' );
	assert.equal( logoRows( { draft: at( { tag: 'brand-logo' } ) } )[ 0 ].status, 'no-setting' );
	assert.equal( logoRows( { draft: { 1440: { tag: 'svg' }, 768: { tag: 'img' }, 375: { tag: 'img' } } } )[ 0 ].status, 'no-setting' );
} );

test( 'chrome hover: record values land on the drawer menu and the footer list; no record, no item', () => {
	const items = chrome.decide( ctx( { block: 'sgs/nav-drawer-menu', target: { owns: [ 127, 128 ] } } ) );
	assert.deepEqual( items.flatMap( ( i ) => i.writes ), [ { attr: 'itemPaddingShiftHover', value: '5px' }, { attr: 'caretBoxShadowHover', value: '0 0 0 6px' }, { attr: 'caretBoxShadowColourHover', value: 'rgba(231,215,104,.22)' } ] );
	assert.deepEqual( chrome.decide( ctx( { block: 'sgs/icon-list', target: { owns: [ 706 ] } } ) )[ 0 ].writes, [ { attr: 'itemTextShiftHover', value: 6 } ] );
	assert.deepEqual( chrome.decide( ctx( { block: 'sgs/nav-drawer-menu', target: { owns: [ 999 ] } } ) ), [] );
	assert.equal( chrome.decide( ctx( { block: 'sgs/icon-list', saved: { itemTextShiftHover: 6 }, target: { owns: [ 706 ] } } ) )[ 0 ].status, 'equal' );
} );

test( 'R186 (b): a footer list link the draft moves sideways on hover is the list\'s text shift, unless the list already holds that hover as motion', () => {
	const list = ( o ) => chrome.decide( ctx( { block: 'sgs/icon-list', target: { owns: [ 707 ] }, ...o } ) );
	assert.deepEqual( list( {} )[ 0 ].writes, [ { attr: 'itemTextShiftHover', value: 4 } ], 'translateX(4px) is a 4px text shift' );
	assert.equal( list( { saved: { itemTextShiftHover: 4 } } )[ 0 ].status, 'equal' );
	// One fix per hover: the list's own motion on its link already moves it, so a second write would move the text twice.
	assert.deepEqual( list( { saved: { sgsMotion: { elements: { 'item-link': { hover: { state: { values: { translateX: 4, duration: 200 } } } } } } } } ), [], 'the motion already holds it' );
	assert.deepEqual( list( { saved: { sgsMotion: { elements: { item: { hover: { state: { values: { translateX: 4 } } } } } } } } ), [] );
	assert.deepEqual( chrome.decide( ctx( { block: 'sgs/icon-list', target: { owns: [ 708 ] } } ) ), [], 'a vertical lift is no text shift' );
	assert.deepEqual( chrome.decide( ctx( { block: 'sgs/icon-list', target: { owns: [ 709 ] } } ) ), [], 'a slide toward the bullet is no shift away from it' );
	assert.equal( list( { saved: { sgsMotion: { elements: { 'item-icon': { hover: { state: { values: { translateX: 4 } } } } } } } } )[ 0 ].status, 'op', 'the icon\'s own hover is another part' );
} );

test( 'chrome header row: a displayed, non-sticky top strip scrolls away and replaces hide-on-scroll; a sticky one is left alone', () => {
	const strip = ( position ) => ( { box: { x: 0, y: 0, w: 1440, h: 46 }, styles: { display: 'flex', position } } );
	const [ op ] = chrome.decide( ctx( { block: 'sgs/site-header-row', saved: { rowSlot: 'top', rowHideOnScroll: { desktop: 'on' } }, draft: at( strip( 'static' ) ) } ) );
	assert.deepEqual( op.writes, [ { attr: 'rowScrollAway', value: { desktop: 'on', tablet: 'on', mobile: 'on' } }, { attr: 'rowHideOnScroll', unset: true } ] );
	assert.deepEqual( chrome.decide( ctx( { block: 'sgs/site-header-row', saved: { rowSlot: 'top' }, draft: at( strip( 'sticky' ) ) } ) ), [] );
	assert.deepEqual( chrome.decide( ctx( { block: 'sgs/site-header-row', saved: { rowSlot: 'middle' }, draft: at( strip( 'static' ) ) } ) ), [] );
} );

test( 'chrome open status and burger: the closed-clock read gives dot, pulse and line order; the burger reads the draft bar', () => {
	const closed = {
		draft: { 'cr-ref-x-1': { text: 'Opens tomorrow at 9:30am', styles: {} }, 'cr-ref-x-1~9': { styles: { display: 'block', 'background-color': 'rgb(232, 161, 58)' } } },
		animate: [ { key: 'cr-ref-x-1~9', frames: [ { boxShadow: '0 0 0 0 currentColor' } ] } ],
	};
	const saved = { displayType: 'open-status', openStatusOpenDot: '#6EE07A', openStatusDotPulse: true };
	const [ op ] = chrome.decide( ctx( { block: 'sgs/business-info', saved, closed } ) );
	assert.deepEqual( op.writes, [ { attr: 'openStatusClosedDot', value: '#E8A13A' }, { attr: 'openStatusDotPulseWhen', value: 'always' }, { attr: 'openStatusOpensPattern', value: '{lead} {when} at {time}' }, { attr: 'openStatusOpensLabel', value: 'Opens' } ] );
	assert.deepEqual( chrome.decide( ctx( { block: 'sgs/business-info', saved: { displayType: 'hours' }, closed } ) ), [] );
	assert.equal( chrome.decide( ctx( { block: 'sgs/business-info', saved } ) )[ 0 ].status, 'no-setting' );
	assert.ok( chrome.closedClock( { saved: { a: { block: 'sgs/business-info', attrs: saved } } } ) );
	const bar = { 1440: { box: { w: 0, h: 0 }, styles: { display: 'none', height: '0px' } }, 768: { box: { w: 18, h: 2.5 }, styles: { display: 'block', height: '2.5px' } }, 375: { box: { w: 18, h: 2.5 }, styles: { display: 'block', height: '2.5px' } } };
	const [ burger ] = chrome.decide( ctx( { block: 'sgs/nav-bar-menu', aux: { 'Root/61#0': bar } } ) );
	assert.deepEqual( burger.writes, [ { attr: 'burgerBarThickness', value: { tablet: '2.5px', mobile: '2.5px' } } ] );
} );

test( 'chrome open status: a same-day line that names no day turns the word today off', () => {
	const line = ( text ) => ( { 'cr-ref-x-1': { text, styles: {} } } );
	const saved = { displayType: 'open-status' };
	const wrote = ( sameDay, s = saved ) => chrome.decide( ctx( { block: 'sgs/business-info', saved: s, closed: { draft: line( 'Opens tomorrow at 9:30am' ), sameDay: line( sameDay ), animate: [] } } ) )
		.flatMap( ( i ) => i.writes ?? [] ).filter( ( w ) => 'openStatusOpensShowToday' === w.attr ).map( ( w ) => w.value );
	assert.deepEqual( wrote( 'Opens at 9:30am' ), [ false ] );
	assert.deepEqual( wrote( 'Opens 9am' ), [ false ] );
	assert.deepEqual( wrote( 'Opens today at 9:30am' ), [] );
	assert.deepEqual( wrote( 'Opens tomorrow at 9:30am' ), [], 'a draft shut that day names the next one' );
	assert.deepEqual( wrote( 'Opens at 9:30am', { ...saved, openStatusShowLine: false } ), [] );
} );

test( 'MUST FAIL: the open-status badge takes its text, ground and dot colours from the read of each state', () => {
	const face = ( text, color, ground ) => ( { text, box: { w: 102, h: 32 }, styles: { display: 'flex', color, 'background-color': ground } } );
	const dot = ( ground ) => ( { box: { w: 8, h: 8 }, styles: { display: 'block', 'background-color': ground } } );
	const closed = { draft: { 'cr-ref-x-1': face( 'Closed', 'rgb(255, 255, 255)', 'rgba(255, 255, 255, 0.1)' ), 'cr-ref-x-1~9': dot( 'rgb(232, 161, 58)' ) }, animate: [] };
	const open = at( face( 'Open now', 'rgb(184, 240, 184)', 'rgba(120, 200, 120, 0.16)' ) );
	const aux = { 'Root/9#0': at( dot( 'rgb(110, 224, 122)' ) ) };
	const saved = { displayType: 'open-status', openStatusShowLine: false };
	const writes = ( o ) => Object.fromEntries( chrome.decide( ctx( { block: 'sgs/business-info', saved, closed, draft: open, aux, ...o } ) ).flatMap( ( i ) => i.writes ?? [] ).map( ( w ) => [ w.attr, w.value ] ) );
	assert.deepEqual( writes(), { openStatusOpenText: '#B8F0B8', openStatusClosedText: '#FFFFFF', openStatusOpenBackground: '#78C87829', openStatusClosedBackground: '#FFFFFF1A', openStatusOpenDot: '#6EE07A', openStatusClosedDot: '#E8A13A' } );
	const snapshot = { palette: [ { slug: 'lime', colour: parseColour( 'rgb(110, 224, 122)' ) }, { slug: 'amber', colour: parseColour( 'rgb(232, 161, 58)' ) } ] };
	const named = writes( { snapshot } );
	assert.deepEqual( [ named.openStatusOpenDot, named.openStatusClosedDot ], [ 'lime', 'amber' ], 'a dot in a palette colour is written as that colour' );
	const same = { ...closed, draft: { ...closed.draft, 'cr-ref-x-1~9': dot( 'rgb(110, 224, 122)' ) } };
	assert.equal( 'openStatusClosedDot' in writes( { snapshot, closed: same } ), false, 'one dot colour in both states needs no closed colour' );
	assert.deepEqual( writes( { saved: { ...saved, openStatusShowPill: false } } ), {}, 'a display that shows only its line has no badge to colour' );
	assert.deepEqual( writes( { draft: at( closed.draft[ 'cr-ref-x-1' ] ) } ), {}, 'both reads show one state: neither is taken for the other' );
} );

test( 'chrome slots: the drawer menu row\'s divider is Fill\'s (Apply writes no second one); the touch circle follows a hover circle record', () => {
	const row = { box: { w: 300, h: 50 }, styles: { display: 'block', 'border-bottom-width': '1px', 'border-bottom-style': 'solid', 'border-bottom-color': 'rgb(216, 202, 80)' } };
	const all = { blocks: { 'cr-ref-x-1': { block: 'sgs/nav-drawer-menu', attrs: {} } } };
	assert.deepEqual( chrome.decide( ctx( { block: 'sgs/nav-drawer-menu', all, target: { slot: 'row 01 Home' }, draft: { 1440: null, 768: row, 375: row } } ) ), [] );
	const motion = { elements: { root: { effects: [ { effect: 'cursor-field', values: { field: 'image-reveal' } } ] } } };
	const circle = rec( 'TR-078', 495, 'hover', [ { property: 'clip-path', from: 'circle(var(--pr,0px))', to: 'circle(90px at 50% 50%)' } ], ':hover parent-driven: --pr set by :hover on tpl 481' );
	const [ touch ] = chrome.decide( ctx( { block: 'sgs/container', saved: { sgsMotion: motion }, recordsIndex: recordIndex( [ circle ], 'D' ), target: { tpl: 'Root/481#0' } } ) );
	assert.equal( touch.writes[ 0 ].value.elements.root.effects[ 0 ].values.touchMode, 'circle' );
	assert.deepEqual( chrome.decide( ctx( { block: 'sgs/container', saved: { sgsMotion: motion }, target: { tpl: 'Root/481#0' } } ) ), [] );
} );

test( 'chrome mega panel: the drawer skeleton names the aside and group records; a panel with an aside reads the aside', () => {
	const skeleton = [ { id: 'drawer', nodes: flatten( [ { b: 'sgs/nav-drawer', t: '108', c: [ { b: 'sgs/mega-panel', t: '134', c: [ { b: 'sgs/mega-aside', t: '139' }, { b: 'sgs/mega-group', t: '149' } ] }, { b: 'sgs/x', t: '178' } ] } ] ) } ];
	const recs = [
		{ ...rec( 'R-lift', 139, 'hover', [ { property: 'transform', from: null, to: 'translateY(-3px)' } ] ), element: { dc: 'D', template_tpl_id: '139', description: 'div' } },
		{ ...rec( 'R-arrow', 148, 'hover', [ { property: 'transform', from: null, to: 'translateX(4px)' } ] ), element: { dc: 'D', template_tpl_id: '148', description: 'span {{ arrowIcon }}' } },
		{ ...rec( 'R-text', 153, 'hover', [ { property: 'transform', from: null, to: 'translateX(4px)' } ] ), element: { dc: 'D', template_tpl_id: '153', description: 'span {{ link.label }}' } },
	];
	const withAside = chrome.decide( ctx( { block: 'sgs/mega-panel', skeleton, recordsIndex: recordIndex( recs, 'D' ), all: { blocks: { a: { block: 'sgs/mega-aside' } } } } ) );
	assert.deepEqual( withAside.flatMap( ( i ) => i.writes ), [ { attr: 'drawerLinkTextShiftHover', value: 4 }, { attr: 'drawerCardHoverLift', value: 3 }, { attr: 'drawerCardLinkShiftHover', value: 4 } ] );
	assert.deepEqual( chrome.decide( ctx( { block: 'sgs/mega-panel', skeleton: [], recordsIndex: recordIndex( recs, 'D' ) } ) ), [] );
} );

test( 'chrome process steps: the drawn line becomes the connector settings and its custom rule goes; own-hover badge sets the trigger', () => {
	const line = { box: { x: 100, y: 130, w: 691, h: 2 }, styles: { display: 'block', height: '2px', 'background-color': 'rgb(10, 126, 168)' } };
	const own = { box: { x: 0, y: 100, w: 1000, h: 300 }, styles: {} };
	const [ op ] = chrome.decide( ctx( { block: 'sgs/process-steps', saved: { sgsCustomCss: '& .x::before { height: 2px; } & .y { color: red; }' }, draft: { 1440: own }, aux: { 'Root/257#0': { 1440: line } } } ) );
	const w = Object.fromEntries( op.writes.map( ( x ) => [ x.attr, x.value ] ) );
	assert.equal( w.connectorColour, '#0A7EA8' );
	assert.equal( w.connectorOffset, '31px' );
	assert.equal( w.sgsCustomCss, '& .y { color: red; }' );
	const own2 = [ rec( 'TR-055', 261, 'hover', [ { property: 'transform', from: null, to: 'scale(1.12)' } ] ) ];
	const items = chrome.decide( ctx( { block: 'sgs/process-steps', recordsIndex: recordIndex( own2, 'D' ), target: { reach: [ 261 ] } } ) );
	assert.equal( items[ 0 ].writes[ 0 ].value, 'number' );
	const parentDriven = [ ...own2, rec( 'TR-x', 262, 'hover', [ { property: 'opacity', from: '0', to: '1' } ], ':hover parent-driven: --a set by :hover on tpl 260' ) ];
	assert.deepEqual( chrome.decide( ctx( { block: 'sgs/process-steps', recordsIndex: recordIndex( parentDriven, 'D' ), target: { reach: [ 261, 262 ] } } ) ), [] );
} );

test( 'chrome: an unrelated block gets nothing', () => {
	assert.deepEqual( chrome.decide( ctx( { block: 'sgs/container' } ) ), [] );
} );

test( 'skeleton panels: a menu reaches the mega panels other surfaces draw, never the drawer surface', () => {
	const skeleton = [
		{ id: 'header', nodes: flatten( [ { b: 'sgs/nav-bar-menu', t: '45' } ] ) },
		{ id: 'mega-a', nodes: flatten( [ { b: 'sgs/mega-panel', t: '65' } ] ) },
		{ id: 'drawer', nodes: flatten( [ { b: 'sgs/nav-drawer', t: '108', c: [ { b: 'sgs/mega-panel', t: '134' } ] } ] ) },
	];
	assert.deepEqual( panelIds( skeleton, 'header' ), [ 65 ] );
	assert.deepEqual( panelIds( [], 'header' ), [] );
} );

const GRAD = 'radial-gradient(circle at 30% 107%, red 0%, blue 90%)';
const anchorRec = ( id, tpl, props ) => ( { ...rec( id, tpl, 'hover', props ), element: { dc: 'D', template_tpl_id: String( tpl ), description: 'a' } } );
const iconBlocks = ( extra = {} ) => ( {
	'cr-ref-d-5': { block: 'sgs/social-icons', attrs: {} },
	'cr-ref-d-6': { block: 'sgs/icon', attrs: { backgroundColour: '#0A66C2' } },
	'cr-ref-d-7': { block: 'sgs/icon', attrs: { backgroundColourGradient: GRAD, ...extra } },
	'cr-ref-d-8': { block: 'sgs/button', attrs: {} },
} );
const hoverProps = [ { property: 'transform', from: null, to: 'scale(1.15)' }, { property: 'box-shadow', from: null, to: '0 10px 20px -6px red' } ];

test( 'chrome icons: child icons whose hover record names no background keep their ground on hover, paired in order with the records', () => {
	const recordsIndex = recordIndex( [ anchorRec( 'R1', 181, hoverProps ), anchorRec( 'R2', 193, hoverProps ) ], 'D' );
	const items = chrome.decide( ctx( { block: 'sgs/social-icons', recordsIndex, target: { ref: 'cr-ref-d-5', tpl: 'Root/180#0', reach: [ 180, 181, 193 ] }, all: { blocks: iconBlocks() } } ) );
	const ops = items.filter( ( i ) => 'op' === i.status );
	assert.deepEqual( ops.map( ( o ) => [ o.ref, o.block, o.writes ] ), [
		[ 'cr-ref-d-6', 'sgs/icon', [ { attr: 'backgroundColourHover', value: '#0A66C2' } ] ],
		[ 'cr-ref-d-7', 'sgs/icon', [ { attr: 'backgroundColourHoverGradient', value: GRAD } ] ],
	] );
	// Negative controls: already saved is equal; a record that names a background leaves the icon alone; a count mismatch is a no-setting row.
	const saved = chrome.decide( ctx( { block: 'sgs/social-icons', recordsIndex, target: { ref: 'cr-ref-d-5', tpl: 'Root/180#0', reach: [ 180, 181, 193 ] }, all: { blocks: iconBlocks( { backgroundColourHoverGradient: GRAD } ) } } ) );
	assert.equal( saved.find( ( i ) => 'cr-ref-d-7' === i.ref ).status, 'equal' );
	const named = recordIndex( [ anchorRec( 'R1', 181, hoverProps ), anchorRec( 'R2', 193, [ ...hoverProps, { property: 'background-color', from: null, to: '#fff' } ] ) ], 'D' );
	const none = chrome.decide( ctx( { block: 'sgs/social-icons', recordsIndex: named, target: { ref: 'cr-ref-d-5', tpl: 'Root/180#0', reach: [ 180, 181, 193 ] }, all: { blocks: iconBlocks() } } ) );
	assert.ok( ! none.some( ( i ) => 'cr-ref-d-7' === i.ref ) );
	const short = recordIndex( [ anchorRec( 'R1', 181, hoverProps ) ], 'D' );
	const mismatch = chrome.decide( ctx( { block: 'sgs/social-icons', recordsIndex: short, target: { ref: 'cr-ref-d-5', tpl: 'Root/180#0', reach: [ 180, 181 ] }, all: { blocks: iconBlocks() } } ) );
	assert.deepEqual( mismatch.map( ( i ) => i.status ), [ 'no-setting' ] );
	assert.deepEqual( chrome.decide( ctx( { block: 'sgs/social-icons', recordsIndex, target: { ref: 'cr-ref-d-5', tpl: 'Root/180#0', reach: [ 180, 181, 193 ], slot: 'x' }, all: { blocks: iconBlocks() } } ) ), [] );
} );

test( 'chrome mega rows: the drawer text shift switches the row indent off for the tablet tier; no shift, no change; already off is equal; the arrow keeps its own colour', () => {
	const skeleton = [ { id: 'drawer', nodes: flatten( [ { b: 'sgs/nav-drawer', t: '108', c: [ { b: 'sgs/mega-panel', t: '134', c: [ { b: 'sgs/mega-group', t: '149' } ] }, { b: 'sgs/x', t: '178' } ] } ] ) } ];
	const rowRec = ( id, tpl, desc, props ) => ( { ...rec( id, tpl, 'hover', props ), element: { dc: 'D', template_tpl_id: String( tpl ), description: desc } } );
	const recs = [
		rowRec( 'R-text', 153, 'span {{ link.label }}', [ { property: 'transform', from: null, to: 'translateX(4px)' } ] ),
		rowRec( 'R-fade', 156, 'span {{ arrowIcon }}', [ { property: 'opacity', from: '0.4', to: '1' } ] ),
	];
	const row = ( devices ) => ( { block: 'sgs/container', attrs: { sgsMotion: { v: 1, elements: { root: { hover: { state: { values: { indent: 6 }, ...( devices ? { devices } : {} ) } } } } } } } );
	const run = ( blocks, saved = {}, recordsIndex = recordIndex( recs, 'D' ) ) => chrome.decide( ctx( { block: 'sgs/mega-panel', skeleton, recordsIndex, saved, all: { blocks } } ) );
	const [ off ] = run( { 'cr-ref-m-2': row(), 'cr-ref-m-3': { block: 'sgs/container', attrs: {} } } ).filter( ( i ) => 'cr-ref-m-2' === i.ref );
	assert.equal( 'op', off.status );
	assert.deepEqual( off.writes[ 0 ].value.elements.root.hover.state.devices, { tablet: { indent: 0 } } );
	assert.equal( 'deep', off.writes[ 0 ].merge );
	assert.ok( ! run( { 'cr-ref-m-3': { block: 'sgs/container', attrs: {} } } ).some( ( i ) => 'cr-ref-m-3' === i.ref ) );
	assert.equal( run( { 'cr-ref-m-2': row( { tablet: { indent: 0 } } ) } ).find( ( i ) => 'cr-ref-m-2' === i.ref ).status, 'equal' );
	const noShift = recordIndex( recs.slice( 1 ), 'D' );
	assert.ok( ! run( { 'cr-ref-m-2': row() }, {}, noShift ).some( ( i ) => 'cr-ref-m-2' === i.ref ) );
	const arrow = run( {}, { drawerLinkTrailingIcon: 'arrow', drawerLinkLabelColour: '#2C3E50' } ).find( ( i ) => 'drawerLinkTrailingColourHover' === i.prop );
	assert.deepEqual( arrow.writes, [ { attr: 'drawerLinkTrailingColourHover', value: '#2C3E50' } ] );
	assert.equal( run( {}, {} ).find( ( i ) => 'drawerLinkTrailingColourHover' === i.prop ).status, 'no-setting' );
} );

test( 'skeleton: two pairs of one block inside one node each own their own span, and a lone pair owns the whole node', () => {
	const hours = flatten( [ { b: 'sgs/info', t: '10-19' } ] );
	const two = skeletonTargets( { nodes: hours, pairs: [ { ref: 'cr-ref-y-0', tpl: 'Root/12#0' }, { ref: 'cr-ref-y-1', tpl: 'Root/19#0' } ], saved: { 'cr-ref-y-0': { block: 'sgs/info' }, 'cr-ref-y-1': { block: 'sgs/info' } } } );
	assert.deepEqual( two.owners.get( 'cr-ref-y-0' ).reach, [ 10, 11, 12, 13, 14, 15, 16, 17, 18 ] );
	assert.deepEqual( two.owners.get( 'cr-ref-y-1' ).reach, [ 19 ] );
	const one = skeletonTargets( { nodes: hours, pairs: [ { ref: 'cr-ref-y-0', tpl: 'Root/12#0' } ], saved: { 'cr-ref-y-0': { block: 'sgs/info' } } } );
	assert.equal( one.owners.get( 'cr-ref-y-0' ).reach.length, 10 );
} );

test( 'chrome mega tiles: the drawer tile hover record sets the panel drawer-only tile border colour; no gallery, no tile record or an equal save changes nothing', () => {
	const skeleton = [ { id: 'drawer', nodes: flatten( [ { b: 'sgs/nav-drawer', t: '108', c: [ { b: 'sgs/mega-panel', t: '134', c: [ { b: 'sgs/gallery', t: '171' } ] } ] } ] ) } ];
	const tileRec = ( props ) => ( { ...rec( 'TR-037', 171, 'hover', props ), element: { dc: 'D', template_tpl_id: '171', description: 'a' } } );
	const full = [ { property: 'transform', from: null, to: 'scale(1.05) translateY(-2px)' }, { property: 'border-color', from: null, to: '#2C3E50' } ];
	const run = ( recs, saved = {}, blocks = { g: { block: 'sgs/gallery' } } ) => chrome.decide( ctx( { block: 'sgs/mega-panel', skeleton, recordsIndex: recordIndex( recs, 'D' ), saved, all: { blocks } } ) ).filter( ( i ) => 'drawerTileBorderColourHover' === i.prop );
	assert.deepEqual( run( [ tileRec( full ) ] )[ 0 ].writes, [ { attr: 'drawerTileBorderColourHover', value: '#2C3E50' } ] );
	assert.equal( run( [ tileRec( full ) ], { drawerTileBorderColourHover: '#2C3E50' } )[ 0 ].status, 'equal' );
	assert.deepEqual( run( [ tileRec( full ) ], {}, {} ), [] );
	assert.deepEqual( run( [ tileRec( full.slice( 1 ) ) ] ), [] );
} );

test( 'chrome mega tiles: the tile border is read only from a gallery inside the panel, on a tile of that gallery', () => {
	const tileRec = ( tpl ) => ( { ...rec( `TR-${ tpl }`, tpl, 'hover', [ { property: 'transform', from: null, to: 'scale(1.05)' }, { property: 'border-color', from: null, to: '#2C3E50' } ] ), element: { dc: 'D', template_tpl_id: String( tpl ), description: 'a' } } );
	const run = ( tree, tpl ) => chrome.decide( ctx( { block: 'sgs/mega-panel', skeleton: [ { id: 'drawer', nodes: flatten( tree ) } ], recordsIndex: recordIndex( [ tileRec( tpl ) ], 'D' ), saved: {}, all: { blocks: { g: { block: 'sgs/gallery' } } } } ) ).filter( ( i ) => 'drawerTileBorderColourHover' === i.prop );
	const inPanel = [ { b: 'sgs/nav-drawer', t: '108', c: [ { b: 'sgs/mega-panel', t: '134', c: [ { b: 'sgs/gallery', t: '171' } ] } ] } ];
	assert.equal( run( inPanel, 171 ).length, 1 );
	// A gallery outside the panel (another node of the drawer): no write.
	const elsewhere = [ { b: 'sgs/nav-drawer', t: '108', c: [ { b: 'sgs/mega-panel', t: '134', c: [ { b: 'sgs/mega-group', t: '149' } ] }, { b: 'sgs/gallery', t: '171' } ] } ];
	assert.deepEqual( run( elsewhere, 171 ), [] );
	// A scaled, bordered card in the panel that is not the gallery's tile: no write.
	const card = [ { b: 'sgs/nav-drawer', t: '108', c: [ { b: 'sgs/mega-panel', t: '134', c: [ { b: 'sgs/mega-group', t: '149' }, { b: 'sgs/gallery', t: '171' } ] } ] } ];
	assert.deepEqual( run( card, 150 ), [] );
} );

// RF10 second review: an origin-held block whose pair the same-element check refused is in no pair, so the skeleton took it for an
// unclaimed ref and attached a draft element to it; apply-position skips such blocks the same way.
test( 'MUST FAIL: a block the origin holds is never given a skeleton node, even when no pair reads it', () => {
	const pairs = [ { ref: 'cr-ref-x-0', tpl: 'Root/1#0' }, { ref: 'cr-ref-x-2', tpl: 'Root/5#0' }, { ref: 'cr-ref-x-3', tpl: 'Root/6#0' } ];
	assert.equal( skeletonTargets( { nodes, pairs, saved } ).targets.find( ( t ) => 'Root/2#0' === t.tpl )?.ref, 'cr-ref-x-1', 'the fixture attaches the row without an origin hold' );
	const out = skeletonTargets( { nodes, pairs, saved, held: new Set( [ 'cr-ref-x-1' ] ) } );
	assert.equal( out.targets.some( ( t ) => 'cr-ref-x-1' === t.ref ), false );
	assert.ok( out.notes.some( ( n ) => 'sgs/row' === n.block ), 'the node is reported unpaired' );
	const joined = withSkeleton( { name: 'x', pairs, origin: { 'cr-ref-x-1': { tpl: 'Root/9#0' } } }, saved, [ { id: 'x', nodes } ] );
	assert.equal( joined.pairs.some( ( p ) => 'cr-ref-x-1' === p.ref ), false, 'withSkeleton passes the origin refs on' );
	assert.equal( withSkeleton( { name: 'x', pairs, origin: {} }, saved, [ { id: 'x', nodes } ] ).pairs.some( ( p ) => 'cr-ref-x-1' === p.ref ), true, 'no origin row, no hold' );
} );
