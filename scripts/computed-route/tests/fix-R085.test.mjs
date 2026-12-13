// Fix card R085: a Site Info link keeps the draft's icon (phone, email). The careers and catalogue forms' blue side card holds two links whose first child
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

async function proposal() {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch( { headless: true } );
	try {
		const p = await browser.newPage( { viewport: { width: 1440, height: 900 } } );
		await p.setContent( PAGE );
		await p.evaluate( ( src ) => { window.__dcAnnotatedTemplate = () => src; window.__dcRootName = () => 'Root'; }, SRC );
		const inventory = await readInventory( { page: p, root: 'main', url: 'about:fixture', shotsDir: null, settle: async () => {} } );
		return propose( inventory, { client: 'indus', surface: 'careers', surfaceName: 'Careers' } );
	} finally {
		await browser.close();
	}
}

test( 'MUST FAIL: the contact card\'s phone and email rows each carry the draft\'s icon and the list draws markers', async () => {
	const list = nodes( ( await proposal() ).skeleton ).find( ( n ) => 'sgs/icon-list' === n.name );
	assert.ok( list, 'the card is proposed as an sgs/icon-list' );
	assert.equal( list.attributes.items.length, 2 );
	assert.notEqual( list.attributes.markerType, 'none', `markerType is ${ list.attributes.markerType }, so no row draws its icon` );
	list.attributes.items.forEach( ( item, i ) => {
		assert.ok( item.iconSource, `row ${ i + 1 } (${ item.siteInfoSource }) carries no iconSource: ${ JSON.stringify( item ) }` );
		assert.ok( item.iconName || item.brandName || item.iconSvg, `row ${ i + 1 } (${ item.siteInfoSource }) names no icon: ${ JSON.stringify( item ) }` );
	} );
} );
