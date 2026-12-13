// Fix card R067: the Indus Our Story timeline. (1) Proposing a skeleton for a surface with a pinned timeline must not throw: lib/skeleton-propose.mjs::proposeSkeleton
// classifies each pinned track (`panelRows`, rules.pinnedPanelRow) before `const w = {}` holds the writer functions the classifier's hooks call, so the first
// classify that reaches a hook throws "Cannot access 'w' before initialization" (Our Story's timeline section, Root/344#0, is such a surface).
// (2) The draft draws the timeline twice: the pinned form and a touch strip under 1024px (R.noPin). The strip's own look must be read at tablet and mobile and
// written to the block's tier settings; its draft values (sites/indus-foods/handoff/Indus Foods Website v2.dc.html, the R.noPin block): year 56px, photo 190px,
// card padding 22px, card radius 24px, title 21px, description 16px, hint 'Swipe through our story' 15px.
import test from 'node:test';
import assert from 'node:assert/strict';
import { propose, fixture, nodes } from './fix-skeleton-helper.mjs';
import { calKeysFor, calTagsFor, calSettingsFor, calPartsFor } from '../lib/skeleton-context.mjs';
import path from 'node:path';
import { HERE } from './fix-skeleton-helper.mjs';

const CACHE = path.join( HERE, 'fixtures', 'records' );
const C = 'indus-foods';
const run = () => propose( fixture( 'fix-R067', 'indus-story-heritage.inventory.json' ), {
	client: 'indus', surface: 'our-story', surfaceName: 'Our Story',
	factRecord: fixture( 'fix-R067', 'indus-story-heritage.record.json' ),
	motion: new Set(), animations: fixture( 'fix-R067', 'indus-animations.json' ), openers: {}, rootComponent: 'Indus Foods Website v2',
	calKeys: calKeysFor( C, CACHE ), calTags: calTagsFor( C, CACHE ), calSettings: calSettingsFor( C, CACHE ), calParts: calPartsFor( C, CACHE ),
} );

test( 'MUST FAIL: proposing the Indus Our Story skeleton does not throw', () => {
	let r = null;
	let error = null;
	try {
		r = run();
	} catch ( e ) {
		error = e.message;
	}
	assert.equal( error, null, `proposeSkeleton threw: ${ error }` );
	assert.ok( r.skeleton.length > 0, 'a skeleton is proposed for the heritage section' );
} );

// ---- OFFLINE, the real Indus draft: the pinned timeline's strip. The pinned track (Root/444), its counter (440) and bar (442) are the records the
// route's intake wrote for the draft's updatePins (tests/fixtures/fix-R067/indus-pinned-records.json); the touch strip (456) draws the same entries in a
// loop of its own. The timeline built at the track reads each part it styles at the strip's element where the strip is drawn (375 and 768): the year at
// 462 (56px), the title 463 (21px), the description 464, the card 458 (24px radius), the photo's frame 459 (190px) and the row of cards 456. ----
const PINNED = fixture( 'fix-R067', 'indus-pinned-records.json' );
const runPinned = () => propose( fixture( 'fix-R067', 'indus-story-heritage.inventory.json' ), {
	client: 'indus', surface: 'our-story', surfaceName: 'Our Story',
	factRecord: fixture( 'fix-R067', 'indus-story-heritage.record.json' ),
	motion: new Set(), animations: PINNED, openers: {}, rootComponent: 'Indus Foods Website v2',
	// The client's own decision for the track (sites/indus-foods/build/skeleton/decisions.json, page-our-story).
	clientDecisions: { surfaces: { 'our-story': { 'Root/444#0': { block: 'sgs/timeline', signature: 'div|', reason: 'Bean marked block:sgs/timeline in the intake review on 2026-10-19' } } } },
	calKeys: calKeysFor( C, CACHE ), calTags: calTagsFor( C, CACHE ), calSettings: calSettingsFor( C, CACHE ), calParts: calPartsFor( C, CACHE ),
} );
test( 'MUST FAIL: the Indus Our Story timeline reads its year, title, description, card, photo frame and card row at the strip where the strip is drawn', () => {
	const t = nodes( runPinned().skeleton ).find( ( n ) => 'sgs/timeline' === n.name );
	assert.ok( t, 'the pinned track is built as the timeline' );
	assert.equal( t.widthAlternatives.length, 1, 'the touch strip is its width alternative' );
	const [ alt ] = t.widthAlternatives;
	assert.deepEqual( [ alt.key, alt.shown ], [ 'Root/456#0', [ 375, 768 ] ] );
	const at = ( key ) => Object.entries( alt.slots || {} ).filter( ( [ , v ] ) => v === `Root/${ key }#0` ).map( ( [ k ] ) => k );
	const own = ( key ) => Object.entries( t.draftSlots ).filter( ( [ , f ] ) => f.tpl === `Root/${ key }#0` ).map( ( [ k ] ) => k );
	// Each strip element stands for the part the pinned form reads at its own element: year 448 and 462, title 449 and 463, card 446 and 458, frame 451 and 459.
	for ( const [ pinned, strip ] of [ [ 448, 462 ], [ 449, 463 ], [ 450, 464 ], [ 446, 458 ], [ 451, 459 ] ] ) {
		assert.ok( own( pinned ).length > 0, `the pinned form reads a part at ${ pinned }` );
		assert.deepEqual( at( strip ).sort(), own( pinned ).sort(), `${ strip } stands for the slots read at ${ pinned }` );
	}
	assert.ok( Object.keys( alt.slots ).every( ( k ) => t.draftSlots[ k ] ), 'every alternative slot is a slot the node reads' );
} );

// ---- LIVE (read only; its pass needs a rebuild of the Indus Our Story page): the touch strip's look on the clone against the draft, at tablet and mobile. ----
// The draft's strip (R.noPin, under 1024px) at 375 and 768: a 56px year, a 190px photo, a 24px card radius and a 21px title. Its hint words
// ('Swipe through our story') are no block setting's value (panelHint is one value for the pinned form, as on the hand-built site), so the hint waits for Bean's ruling and is not compared.
// The clone's narrow form is the block's default today (96px year, 396px photo, 30px radius, no hint). Draft http://127.0.0.1:5392, clone http://localhost:8179.
const { chromium } = await import( new URL( '../node_modules/playwright/index.mjs', import.meta.url ).href );
const DRAFT = 'http://127.0.0.1:5392/Indus%20Foods%20Website%20v2.dc.html#/our-story';
const CLONE = 'http://localhost:8179/about/our-story/';
async function stripLook( browser, url, width ) {
	const page = await browser.newPage( { viewport: { width, height: 900 } } );
	try {
		await page.goto( url, { waitUntil: 'networkidle', timeout: 60000 } );
		await page.waitForTimeout( 2500 );
		return await page.evaluate( () => {
			const all = [ ...document.querySelectorAll( '*' ) ];
			const year = all.find( ( e ) => ! e.children.length && /^1962$/.test( e.textContent.trim() ) );
			let card = year;
			while ( card && ! card.querySelector( 'img,image-slot' ) ) card = card.parentElement;
			const photo = card.querySelector( 'img,image-slot' );
			const hint = all.find( ( e ) => [ ...e.childNodes ].some( ( c ) => 3 === c.nodeType && /Swipe through our story/i.test( c.textContent ) ) );
			const title = [ ...card.querySelectorAll( 'h2,h3,h4' ) ][ 0 ];
			return {
				yearSize: getComputedStyle( year ).fontSize,
				photoHeight: `${ Math.round( photo.getBoundingClientRect().height ) }px`,
				cardRadius: getComputedStyle( card ).borderRadius,
				titleSize: getComputedStyle( title ).fontSize,
				hint: hint ? `${ hint.textContent.trim() } ${ getComputedStyle( hint ).fontSize }` : 'none',
			};
		} );
	} finally {
		await page.close();
	}
}

for ( const width of [ 375, 768 ] ) {
	test( `LIVE: the Our Story timeline's touch strip at ${ width } matches the draft's year, photo, radius and title`, async () => {
		const browser = await chromium.launch( { headless: true } );
		try {
			const draft = await stripLook( browser, DRAFT, width );
			const clone = await stripLook( browser, CLONE, width );
			assert.deepEqual( clone, draft, `the clone's strip ${ JSON.stringify( clone ) } against the draft's ${ JSON.stringify( draft ) }` );
		} finally {
			await browser.close();
		}
	} );
}
