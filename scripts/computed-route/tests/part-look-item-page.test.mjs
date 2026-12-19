// The item page's own extras (lib/part-look-item-page.mjs): the note card an order placed as a gift carries is drawn where the template holds
// it, and a control drawn for every item is told from one drawn for some.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, before, test } from 'node:test';
import { loadChromium } from '../lib/fill-read.mjs';
import { findPartsInPage } from '../lib/fill-part-look-page.mjs';
import { itemPageInPage, markAlways } from '../lib/part-look-item-page.mjs';

const GROUP = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.accountIn;
const NOTE = ( { title = 'Gift note', words = '<div data-dc-tpl="23" style="font-size:26px">{{ od.note }}</div>', style = 'border:2px solid #000;padding:28px 22px 20px;transform:rotate(10deg);width:200px;height:100px;box-sizing:border-box', tag = 'od.hasNote' } = {} ) => `<sc-if value="{{ ${ tag } }}"><div data-dc-tpl="20" style="${ style }"><span data-dc-tpl="21" aria-hidden="true"></span><div data-dc-tpl="22">${ title }</div>${ words }</div></sc-if>`;
const TEMPLATE = ( note ) => `<main data-dc-tpl="1"><sc-if value="{{ showOrder }}"><div data-dc-tpl="2"><h2 data-dc-tpl="3">Order {{ od.no }}</h2><div data-dc-tpl="4"><button data-dc-tpl="5">Order again</button><sc-if value="{{ od.late }}"><button data-dc-tpl="6">Track it</button></sc-if></div><div data-dc-tpl="7"><div data-dc-tpl="8">Delivered to</div>${ note }<a data-dc-tpl="9" href="#">Help</a></div></div></sc-if></main>`;
const DRAWN = ( note = '' ) => `<!doctype html><body style="margin:0;font:16px sans-serif"><main data-dc-tpl="1"><div data-dc-tpl="2"><h2 data-dc-tpl="3">Order 1</h2><div data-dc-tpl="4"><button data-dc-tpl="5">Order again</button><button data-dc-tpl="6">Track it</button></div><div data-dc-tpl="7"><div data-dc-tpl="8">Delivered to</div>${ note }<a data-dc-tpl="9" href="#">Help</a></div></div></main>`;
let browser;
let page;
before( async () => {
	browser = await ( await loadChromium() ).chromium.launch();
	page = await browser.newPage( { viewport: { width: 1440, height: 900 } } );
} );
after( () => browser.close() );
const open = async ( note, drawn = '' ) => {
	await page.setContent( DRAWN( drawn ) );
	await page.evaluate( ( t ) => {
		window.__dcRootName = () => 'Account';
		window.__dcAnnotatedTemplate = () => t;
	}, TEMPLATE( note ) );
	return page.evaluate( itemPageInPage );
};
const cards = () => page.evaluate( () => [ ...document.querySelectorAll( '[data-dc-tpl="20"]' ) ].map( ( e ) => [ e.previousElementSibling?.getAttribute( 'data-dc-tpl' ) ?? null, e.nextElementSibling?.getAttribute( 'data-dc-tpl' ) ?? null, e.lastElementChild.textContent ] ) );

test( 'the note card is drawn in its own place, with sample words where the order fills them in, and its parts are located by their pin', async () => {
	const { note } = await open( NOTE() );
	assert.deepEqual( note, { tpl: '20', host: null } );
	assert.deepEqual( await cards(), [ [ '8', '9', 'Sample words for a note' ] ] );
	const anchors = { content: { from: 'page', match: { tag: [ 'main' ] } }, noteCard: GROUP.anchors.noteCard };
	const parts = Object.fromEntries( [ 'giftNoteCard', 'giftNoteTitle', 'giftNoteWords' ].map( ( n ) => [ n, GROUP.parts[ n ] ] ) );
	const read = ( pins ) => page.evaluate( findPartsInPage, { spec: { anchors, parts, pins }, names: Object.keys( parts ), props: [ 'transform' ], pages: {}, pxTol: 1, keyOf: null } );
	const found = await read( { noteCard: note } );
	assert.deepEqual( [ found.giftNoteTitle[ 0 ].text, found.giftNoteWords[ 0 ].text ], [ 'Gift note', 'Sample words for a note' ] );
	const { flat, box } = found.giftNoteCard[ 0 ];
	assert.deepEqual( [ flat.w, flat.h ], [ 200, 100 ], 'the box the tilted card holds in its layout' );
	assert.ok( box.h > 120, 'its drawn bounds reach its turned corners' );
	assert.ok( Math.abs( flat.y + 50 - box.y - box.h / 2 ) <= 1, 'both about the same middle' );
	assert.equal( found.giftNoteTitle[ 0 ].flat === undefined, true, 'an element that is not tilted itself has no second box' );
	assert.equal( ( await read( {} ) ).giftNoteCard.length, 0, 'no card is the note unless it is pinned' );
} );

test( 'MUST FAIL: a card the order draws itself is left alone, and one that is no note, has no words of the order or a look the order fills in is never drawn', async () => {
	const own = '<div data-dc-tpl="20">Gift note<b>Dear you</b></div>';
	assert.deepEqual( ( await open( NOTE(), own ) ).note, { tpl: '20', host: null } );
	assert.deepEqual( await cards(), [ [ '8', '9', 'Dear you' ] ], 'one card, with the order\'s own words' );
	for ( const [ why, note ] of [
		[ 'another kind of card', NOTE( { title: 'Offer' } ) ],
		[ 'fixed words only', NOTE( { words: '' } ) ],
		[ 'a look the order fills in', NOTE( { style: 'background:{{ od.bg }}' } ) ],
		[ 'a control inside', NOTE( { words: '<div data-dc-tpl="23">{{ od.note }}</div><button data-dc-tpl="24">Edit</button>' } ) ],
		[ 'two such cards', NOTE() + NOTE( { tag: 'od.other' } ) ],
		[ 'no card at all', '' ],
	] ) {
		assert.equal( ( await open( note ) ).note, null, why );
		assert.deepEqual( await cards(), [], why );
	}
} );

test( 'a control that stands in no branch of the item page is drawn for every item; one in a branch, though drawn now, is not', async () => {
	const { always } = await open( '' );
	assert.deepEqual( always, [ '5', '9' ] );
	const found = markAlways( { again: [ { tpl: '5' } ], track: [ { tpl: '6' } ], loose: [ { tpl: null } ], none: [] }, [ ...always, 'null' ] );
	assert.deepEqual( [ found.again[ 0 ].always, found.track[ 0 ].always, found.loose[ 0 ].always ], [ true, undefined, undefined ] );
} );
