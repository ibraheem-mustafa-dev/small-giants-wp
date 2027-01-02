// The example words inside an empty text box (`::placeholder`): every text box a block draws has them on the read list
// (data/part-locators.json), and a colour the draft states for them goes to the box's setting or, where the block has none,
// into its Custom CSS (data/part-live-selectors.json `beyondSettings`). The browser's own grey is never copied.
// Run: SGS_NO_SITE=1 node --test tests/fill-hint-words.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { beyondLooks } from '../lib/part-look-beyond.mjs';
import { noSettingFor } from '../lib/fill-part-look.mjs';
import { partSelector } from '../lib/fill-part-css.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const data = ( name ) => JSON.parse( fs.readFileSync( new URL( `../data/${ name }.json`, import.meta.url ), 'utf8' ) );
const GROUPS = data( 'part-locators' ).groups;
const BEYOND = data( 'part-live-selectors' ).beyondSettings;

let browser;
let page;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	page = await ( await browser.newContext( { viewport: { width: 1440, height: 900 } } ) ).newPage();
} );
after( async () => {
	await browser?.close();
} );

const HINTS = '<style>input::placeholder, textarea::placeholder { color: #8A7666 }</style>';
// A gift step nobody built: its two choices, then the name box and the note box, with and without a label shown.
const step = ( { style = HINTS, note } ) => `<!doctype html><head>${ style }</head><body><div data-sc-name="Root"><main><fieldset data-dc-tpl="62"><legend>Who is it for?</legend><div><button type="button">me</button><button type="button">a gift</button></div>${ note }</fieldset></main></div></body>`;
const LABELLED = '<label>A card to go with it<textarea placeholder="Write a few words"></textarea></label>';
const BARE = '<textarea placeholder="Write a few words"></textarea>';

const read = async ( html ) => {
	await page.setContent( html );
	const spec = { anchors: GROUPS.giftstep.anchors, parts: GROUPS.giftstep.parts, rootName: 'Root', shopParts: { 'checkout-gift-step': [ { dc: 'Root', tpl: '62' } ] } };
	return page.evaluate( findPartsInPage, { spec, names: [ 'note', 'note-placeholder' ], props: READ_PROPS, pages: {} } );
};
// The Custom CSS looks the gift block's hint words get from what was read.
const written = ( found ) => Object.entries( BEYOND[ 'sgs/gift-order' ] ).flatMap( ( [ part, entry ] ) => beyondLooks( { part, entry, reads: { [ part ]: { 1440: found[ part ] } }, read: ( name, instances ) => noSettingFor( { block: 'sgs/gift-order', part: name, partRows: [], instances, selector: null } ) } ) );

test( 'a stated hint colour is read from the note box and written on the block\'s own box', async () => {
	const found = await read( step( { note: LABELLED } ) );
	assert.deepEqual( found[ 'note-placeholder' ].map( ( i ) => [ i.text, i.styles.color ] ), [ [ 'Write a few words', 'rgb(138, 118, 102)' ] ] );
	const looks = written( found );
	assert.deepEqual( looks.map( ( l ) => [ l.property, l.selector ] ), [ [ 'color', '.sgs-gift-order__textarea::placeholder' ] ] );
	assert.equal( partSelector( { db: null, block: 'sgs/gift-order', part: 'note-placeholder', named: looks[ 0 ].selector } ), '.sgs-gift-order__textarea::placeholder', 'Custom CSS takes the selector' );
} );

test( 'a note box that shows no label has its hint words read too', async () => {
	assert.equal( written( await read( step( { note: BARE } ) ) ).length, 1 );
} );

test( 'a draft that states no hint colour writes nothing', async () => {
	const found = await read( step( { style: '', note: LABELLED } ) );
	assert.equal( found[ 'note-placeholder' ][ 0 ].styles.color, '' );
	assert.deepEqual( written( found ), [] );
} );

test( 'every text box the part looks read has its hint words on the list, each with a setting or a place in Custom CSS', () => {
	for ( const [ group, block, part ] of [ [ 'wc', 'woocommerce/checkout', 'field-placeholder' ], [ 'account', 'sgs/account', 'fieldPlaceholder' ], [ 'giftstep', 'sgs/gift-order', 'note-placeholder' ], [ 'gift', 'sgs/gift-order', 'note-placeholder' ], [ 'filtersearch', 'sgs/filter-search', 'input-placeholder' ], [ 'accordionfilter', 'sgs/accordion', 'search-placeholder' ] ] ) {
		assert.equal( GROUPS[ group ].parts[ part ]?.pseudo, '::placeholder', `${ group } ${ part }` );
		if ( BEYOND[ block ]?.[ part ] ) {
			assert.ok( partSelector( { db: null, block, part, named: BEYOND[ block ][ part ].selector } ), `${ block } ${ part }` );
		}
	}
} );

test( 'no other pseudo-element and no list of selectors goes into a part\'s own rule', () => {
	for ( const named of [ '.sgs-gift-order__textarea::before', '.sgs-gift-order__textarea, .sgs-gift-order__input', '.sgs-gift-order__textarea::placeholder, .sgs-gift-order__input' ] ) {
		assert.equal( partSelector( { db: null, block: 'sgs/gift-order', part: 'x', named } ), null, named );
	}
} );
