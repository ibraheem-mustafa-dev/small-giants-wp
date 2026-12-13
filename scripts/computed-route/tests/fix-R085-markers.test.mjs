// Fix card R085 (marker slots and negative controls; tests/fix-R085.test.mjs holds the card's own test). Original card text: a Site Info link keeps the draft's icon (phone, email). The careers and catalogue forms' blue side card holds two links whose first child
// is a runtime-built svg ({{ phoneIcon }}, {{ mailIcon }}: no data-dc-tpl, so it is not in the inventory) before the number or address. Today the
// skeleton writes an sgs/icon-list with markerType none and bare Site Info rows. The card's diagnosis (the link holds an svg in the draft) is right for the
// RENDERED draft (http://127.0.0.1:5392, #/careers: tpl 583 holds a direct svg child), but the saved inventory has no svg because the inventory skips
// unstamped nodes (the same cause as R082). The chain is run for real: local markup -> lib/skeleton-inventory.mjs::readInventory (the draft runtime
// stubbed to its two hooks) -> the skeleton proposal; each item must then carry its own icon (iconSource, plus iconName / brandName / iconSvg) and the
// list's marker type must not be 'none'.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadChromium } from '../lib/fill-read.mjs';
import { readInventory } from '../lib/skeleton-inventory.mjs';
import { propose, nodes } from './fix-skeleton-helper.mjs';

const S = 'stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none"';
const PHONE = `<svg width="15" height="15" viewBox="0 0 20 20" style="display: block;"><path d="M5 3h2.6l1.3 3.6-1.8 1.2a9 9 0 0 0 5 5l1.2-1.8 3.7 1.3V15a2 2 0 0 1-2 2A13.5 13.5 0 0 1 3 5a2 2 0 0 1 2-2z" ${ S }></path></svg>`;
const MAIL = `<svg width="15" height="15" viewBox="0 0 20 20" style="display: block;"><rect x="2.5" y="4" width="15" height="12" rx="2" ${ S }></rect><polyline points="3.5,5.5 10,10.5 16.5,5.5" ${ S }></polyline></svg>`;
const LINK = 'color:#FFFFFF;font-weight:700;display:inline-flex;align-items:center;gap:10px;';
const SRC = '<main data-dc-tpl="1"><div data-dc-tpl="2"><a data-dc-tpl="3" href="tel:01217714330">{{ phoneIcon }} 0121 771 4330</a><a data-dc-tpl="4" href="mailto:amir@indusfoodsltd.com">{{ mailIcon }} amir@indusfoodsltd.com</a></div></main>';
const PAGE = `<body style="margin:0"><div class="sc-host" data-sc-name="Root"><main data-dc-tpl="1"><div data-dc-tpl="2" style="margin-top:22px;display:flex;flex-direction:column;gap:10px;background:#0A7EA8"><a data-dc-tpl="3" href="tel:01217714330" style="${ LINK }">${ PHONE } 0121 771 4330</a><a data-dc-tpl="4" href="mailto:amir@indusfoodsltd.com" style="${ LINK }">${ MAIL } amir@indusfoodsltd.com</a></div></main></div></body>`;

async function proposal( { page = PAGE, calSettings } = {} ) {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch( { headless: true } );
	try {
		const p = await browser.newPage( { viewport: { width: 1440, height: 900 } } );
		await p.setContent( page );
		await p.evaluate( ( src ) => { window.__dcAnnotatedTemplate = () => src; window.__dcRootName = () => 'Root'; }, SRC );
		const inventory = await readInventory( { page: p, root: 'main', url: 'about:fixture', shotsDir: null, settle: async () => {} } );
		return propose( inventory, { client: 'indus', surface: 'careers', surfaceName: 'Careers', ...( calSettings ? { calSettings } : {} ) } );
	} finally {
		await browser.close();
	}
}


const PART = '.sgs-icon-list > .sgs-icon-list__item:nth-of-type(1) > .sgs-icon-list__icon';
const CAL = () => ( { iconColour: { slot: PART, slots: [ PART, `${ PART } > svg` ], property: 'color', state: null } } );
const listOf = ( r ) => nodes( r.skeleton ).find( ( n ) => 'sgs/icon-list' === n.name );

test( 'each row\'s marker part is read at that row\'s own unstamped svg, found from the list\'s element', async () => {
	const r = await proposal( { calSettings: ( slug ) => ( 'sgs/icon-list' === slug ? CAL() : {} ) } );
	const list = listOf( r );
	assert.deepEqual( r.problems, [] );
	const slots = list.draftSlots || {};
	const one = slots[ PART ];
	const two = slots[ PART.replace( 'nth-of-type(1)', 'nth-of-type(2)' ) ];
	assert.match( one?.js ?? '', /:scope > :nth-child\(1\) > svg/, `row 1 marker finder: ${ JSON.stringify( one ) }` );
	assert.match( two?.js ?? '', /:scope > :nth-child\(2\) > svg/, `row 2 marker finder: ${ JSON.stringify( two ) }` );
} );

test( 'the rows draw the registry\'s own Lucide glyph for their Site Info kind (phone, mail), and the list keeps its icon marker', async () => {
	const list = listOf( await proposal() );
	assert.deepEqual( list.attributes.items.map( ( i ) => [ i.siteInfoSource, i.iconSource, i.iconName ] ), [ [ 'phone', 'lucide', 'phone' ], [ 'email', 'lucide', 'mail' ] ] );
	assert.ok( ! ( 'markerType' in list.attributes ), `markerType is ${ list.attributes.markerType }` );
} );

test( 'negative control: a link with no svg keeps the list without markers, and no item names an icon', async () => {
	const bare = PAGE.replace( PHONE, '' ).replace( MAIL, '' );
	const list = listOf( await proposal( { page: bare } ) );
	assert.equal( list.attributes.markerType, 'none' );
	assert.ok( list.attributes.items.every( ( i ) => ! i.iconSource && ! i.iconName ) );
} );

test( 'negative control: only one of the two links opens with an svg, so the list draws no markers (a bare link would draw the default check)', async () => {
	const list = listOf( await proposal( { page: PAGE.replace( MAIL, '' ) } ) );
	assert.equal( list.attributes.markerType, 'none' );
} );

test( 'a Lucide drawing (stroke 2, round caps) is the icon reader\'s answer, whatever the link\'s Site Info kind', async () => {
	const lucideMail = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7"></path><rect x="2" y="4" width="20" height="16" rx="2"></rect></svg>';
	const list = listOf( await proposal( { page: PAGE.replace( PHONE, lucideMail ) } ) );
	assert.equal( list.attributes.items[ 0 ].iconName, 'mail', 'the first (phone) link draws a mail glyph, and the draft\'s own drawing wins' );
} );

test( 'Fill keeps the icon an item holds when the draft\'s mark is no Lucide drawing and the item has no iconSvg (the source custom would blank it)', async () => {
	const { openDb } = await import( '../lib/db.mjs' );
	const { listMarkerDecisions } = await import( '../lib/fill-list-marker.mjs' );
	const mark = `${ PART }`;
	const cal = { block: 'sgs/icon-list', settings: { iconColour: { slot: mark, slots: [ mark ] }, iconColourGradient: { slot: `${ mark } > svg`, slots: [ `${ mark } > svg` ] } } };
	const items = [ { text: '', siteInfoSource: 'phone', iconSource: 'lucide', iconName: 'phone' } ];
	const run = ( markup ) => listMarkerDecisions( { db: openDb(), block: 'sgs/icon-list', cal, attributes: { items }, reads: { [ mark ]: { svg: { markup } } } } );
	const own = run( PHONE.replace( /style="[^"]*"/, '' ) );
	assert.equal( own.writes.find( ( w ) => 'items' === w.attr ), undefined, `the held icon is rewritten: ${ JSON.stringify( own.writes ) }` );
	assert.ok( own.unmapped.some( ( u ) => /iconSvg/.test( u.reason ) ), 'the gap is still a named row' );
	const lucide = run( '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>' );
	assert.equal( lucide.writes.find( ( w ) => 'items' === w.attr )?.value[ 0 ].iconName, 'check', 'negative control: a Lucide drawing still sets the item\'s icon' );
} );
