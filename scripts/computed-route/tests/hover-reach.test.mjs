// A hover timing or move reaches the element that shows it: a part's timing for an element the part's selector is not (a
// nav item's link), a located part's paint timing on its motion part (a cart panel's button), and a move an ancestor's
// hover gives through a custom property (a card's icon).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadMotionSchema } from '../lib/motion-schema.mjs';
import { clientTokens, tokenTypes } from '../lib/motion-tokens.mjs';
import { painterPart, splitTimingLayer, instancePaint, paintByPart } from '../lib/fill-motion-painters.mjs';
import { partPaintWrites } from '../lib/part-hover-motion.mjs';
import { stateHover, withStateHover } from '../lib/fill-state-motion.mjs';
import { stateDrafts } from '../lib/fill-state-reach.mjs';
import { readStates } from '../lib/fill-state-read.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { declaredValues, openDevtools } from '../../parity/lib/devtools.mjs';
import { resolveFinder } from '../../parity/lib/collect.mjs';

const db = openDb();
const schema = loadMotionSchema();
const mdb = motionDb( db );
const ctx = { types: tokenTypes( schema ), tokens: clientTokens( { settings: { custom: { transition: { fast: '200ms ease' } } } } ) };
const PROP = 'transition-property';
const DUR = 'transition-duration';
const EASE = 'transition-timing-function';
const byWidth = ( v ) => ( { 375: v, 768: v, 1440: v } );
const LINK = '.sgs-nav-drawer-menu__bar > .sgs-nav-drawer-menu__item:nth-of-type(1) > .sgs-nav-drawer-menu__link';
const SPRING = 'cubic-bezier(0.3, 1.4, 0.5, 1)';
const linkReads = ( durations, curves ) => {
	const hover = { 'padding-left': '8px', color: '#a00' };
	return { declared: byWidth( { t: { [ PROP ]: 'padding, color', [ DUR ]: durations, [ EASE ]: curves } } ), widths: byWidth( { t: { styles: {} } } ), states: byWidth( { looks: { t: [ { states: [ 'hover' ], declared: hover, rendered: hover } ] } } ) };
};

test( 'MUST FAIL: a nav item link is timed by the item part; an element no part paints is not', () => {
	const targets = mdb.targetsOf( 'sgs/nav-drawer-menu' );
	assert.equal( painterPart( 'sgs/nav-drawer-menu', LINK, targets ), 'item' );
	assert.equal( painterPart( 'sgs/nav-drawer-menu', '.sgs-nav-drawer-menu__bar', targets ), null );
	assert.equal( painterPart( 'sgs/nav-drawer-menu', '', targets ), null );
} );

test( 'MUST FAIL: movement and paint timed apart give the part both; timed alike, nothing', () => {
	const split = splitTimingLayer( { reads: linkReads( '0.25s, 0.2s', `${ SPRING }, ease` ), id: 't', ctx } );
	assert.deepEqual( [ split.duration, split.easing, split.paintDuration, split.paintEasing ], [ 250, SPRING, 200, 'ease' ] );
	assert.equal( splitTimingLayer( { reads: linkReads( '0.2s, 0.2s', 'ease, ease' ), id: 't', ctx } ), null );
} );

test( 'MUST FAIL: a located part whose draft changes its ground at once gets a 0s paint timing on its motion part', () => {
	const paint = instancePaint( { declared: {}, rendered: { [ DUR ]: '0s' }, looks: [ { states: [ 'hover' ], declared: { 'background-color': '#000' } } ] } );
	assert.equal( paint[ DUR ].value, '0s' );
	const paints = [ { block: 'sgs/cart', parts: paintByPart( { checkout: { 1440: [ { paint }, { paint } ] } } ) } ];
	const node = { name: 'sgs/cart', attributes: {}, innerBlocks: [] };
	const slot = '.sgs-cart__panel-checkout';
	const cal = { elements: { [ slot ]: byWidth( { [ PROP ]: 'background-color, color', [ DUR ]: '0.2s, 0.2s', [ EASE ]: 'ease, ease' } ) }, settings: { checkoutBgHover: { slot } } };
	const run = ( calFor ) => partPaintWrites( { paints, rawSnapshot: {}, nodes: [ { index: 0, name: 'sgs/cart', targets: [] } ], flat: [ node ], refOf: () => 'r0', db, calFor, mdb, schema } );
	assert.equal( run( () => cal ).writes.length, 0, 'a node whose settings do not paint the part takes no timing' );
	node.attributes = { checkoutBgHover: 'primary' };
	assert.equal( run( () => cal ).writes.length, 1 );
	assert.equal( node.attributes.sgsMotion.elements.checkout.hover.state.values.paintDuration, 0 );
	// Negative control: a default look that already changes it at once writes nothing.
	node.attributes = { checkoutBgHover: 'primary' };
	assert.equal( run( () => ( { ...cal, elements: { [ slot ]: byWidth( { [ DUR ]: '0s' } ) } } ) ).writes.length, 0 );
} );

test( 'MUST FAIL: copies of a part that time it differently write nothing', () => {
	assert.deepEqual( paintByPart( { checkout: { 1440: [ { paint: { a: 1 } }, { paint: { a: 2 } } ] } } ), {} );
} );

test( 'MUST FAIL: a move a card hover gives its icon through a custom property is read as a group-source hover', async () => {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage();
		await page.setContent( `<style>.card:hover{--icT:translateY(-5px) scale(1.15)}.icon{transform:var(--icT,none);transition:transform .5s}</style><div class="card"><span class="icon" id="i">x</span><b id="j" style="transform:var(--icT,none)">y</b></div>` );
		const cdp = await openDevtools( page );
		const jobs = [ { id: 't', finder: '#i' }, { id: 'inline', finder: '#j' } ];
		const rest = { t: await declaredValues( cdp, '#i', resolveFinder.toString(), null ) };
		const read = await readStates( { page, cdp, jobs, rows: [], rest, resolveSrc: resolveFinder.toString() } );
		const look = ( read.looks.t || [] ).find( ( l ) => 'group' === l.source );
		assert.equal( look?.declared.transform, 'translateY(-5px) scale(1.15)' );
		const reads = { declared: byWidth( rest ), widths: byWidth( { t: { styles: {} } } ), states: byWidth( read ) };
		assert.equal( stateHover( reads, { id: 't' } ).base?.source, 'group' );
		assert.ok( read.looks.inline?.some( ( l ) => 'group' === l.source ), 'a variable taken in the inline style is read too' );
		// The element's own settings never take it: it is no state of the element.
		assert.equal( stateDrafts( reads, 't' ).size, 0 );
	} finally {
		await browser.close();
	}
} );

test( 'MUST FAIL: an inventory record naming the property with no hovered value does not cover the card hover\'s move', () => {
	const inventory = { id: 'TR', trigger: { type: 'hover' }, properties: [ { property: 'color', to: '#000' }, { property: 'transform', to: null } ] };
	const state = { id: 'STATE', trigger: { type: 'hover' }, source: 'group', properties: [ { property: 'transform', to: 'scale(1.15)' } ] };
	const [ merged ] = withStateHover( [ inventory ], [ state ] );
	assert.deepEqual( merged.properties.map( ( p ) => [ p.property, p.to ] ), [ [ 'color', '#000' ], [ 'transform', 'scale(1.15)' ] ] );
	assert.equal( merged.source, 'group' );
} );
