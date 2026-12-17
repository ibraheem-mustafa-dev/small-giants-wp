// R156 (MM-139): Mama's boxed allergy note above the place-order button holds an inline link ("Full allergen info") the draft draws 17px
// tall (a 21.7px line, no tap box); the block's link is held at min-height 44px (commerce-note style.css, --sgs-commerce-note-link-min-height),
// so the clone's line is 44px tall. A draft control's size overrules the 44px default in clones, so the checkout content step
// (lib/site-build-note-look.mjs::noteLinkAttrs, called from lib/site-build-checkout-content.mjs::planCheckoutContent) writes
// commerceNoteLinkMinHeight from the link's own rendered height (its declared min-height where the draft states one), only where the
// draft draws a link inside the note. A note with no link, a link hidden at every width, or a block without the setting writes nothing.
// Real inputs: Mama's saved checkout inventory (the link's boxes 17px at 1440 and 768, 38.7px on two lines at 375) and its draft.
// sgs/pay-later-message has no look settings (Stripe draws the message), so it takes nothing here.
// Run: node tools/run-tests.mjs tests/fix-R156.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NOTE, checkoutDraft, planCheckoutContent, readCheckoutArtefacts } from '../lib/site-build-checkout-content.mjs';
import { noteLinkAttrs } from '../lib/site-build-note-look.mjs';
import { blockRows } from '../lib/part-look-run.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..' );
const MM = 'mamas-munches-redesign';
const ROWS = blockRows( NOTE );
const LINK = ( href ) => ( { 'Help.dc.html#allergens': '/help/#allergens', 'Help.dc.html#legal': '/help/#legal' }[ href ] ?? null );

function planFor( { rows = ROWS, tweak = null } = {} ) {
	const a = readCheckoutArtefacts( { repo: REPO, client: MM } );
	const inventory = JSON.parse( JSON.stringify( a.inventory ) );
	tweak && tweak( inventory );
	return planCheckoutContent( checkoutDraft( { inventory, source: a.source, link: LINK } ), { noteRows: rows } );
}
// The note's words and link are its attributes; the link's height is `decided` (the handover Fill writes as it stands).
const noteOf = ( plan, startsWith ) => {
	const i = plan.inserts.find( ( x ) => NOTE === x.block && x.attrs.text.startsWith( startsWith ) );
	return i ? { ...i.attrs, ...i.decided } : undefined;
};
const LINK_KEY = 'Root/116#0';

test( 'MUST FAIL: the allergy note\'s link takes the draft\'s 17px height as its minimum height, so the line is not 44px tall', () => {
	const attrs = noteOf( planFor(), 'Contains oats' );
	assert.equal( attrs.linkLabel, 'Full allergen info' );
	assert.deepEqual( attrs.commerceNoteLinkMinHeight, { desktop: '17px' } );
} );

test( 'a link the draft states a minimum height for gives that height, not its box', () => {
	const plan = planFor( { tweak: ( inv ) => {
		const e = inv.elements.find( ( x ) => x.key === LINK_KEY );
		e.resolved = { 1440: { 'min-height': '30px' }, 768: { 'min-height': '30px' }, 375: { 'min-height': '30px' } };
	} } );
	assert.deepEqual( noteOf( plan, 'Contains oats' ).commerceNoteLinkMinHeight, { desktop: '30px' } );
} );

test( 'control: a note with no link (the summary\'s closing line) writes no link height', () => {
	const attrs = noteOf( planFor(), 'Baked fresh' );
	assert.equal( attrs.linkLabel, undefined );
	assert.equal( attrs.commerceNoteLinkMinHeight, undefined );
} );

test( 'control: a link hidden at every width, or a block with no such setting, writes none', () => {
	const hidden = planFor( { tweak: ( inv ) => {
		inv.elements.find( ( x ) => x.key === LINK_KEY ).visible = { 375: false, 768: false, 1440: false };
	} } );
	assert.equal( noteOf( hidden, 'Contains oats' ).commerceNoteLinkMinHeight, undefined );
	assert.equal( noteOf( planFor( { rows: { ...ROWS, rows: ROWS.rows.filter( ( r ) => 'commerceNoteLinkMinHeight' !== r.attr_name ) } } ), 'Contains oats' ).commerceNoteLinkMinHeight, undefined );
	assert.equal( noteOf( planFor( { rows: null } ), 'Contains oats' ).commerceNoteLinkMinHeight, undefined );
} );

test( 'noteLinkAttrs: the smallest drawn height across the widths is the one-line height; a two-line wrap does not raise it', () => {
	const link = { box: { 375: { h: 38.7 }, 768: { h: 17 }, 1440: { h: 17.4 } }, visible: { 375: true, 768: true, 1440: true } };
	assert.deepEqual( noteLinkAttrs( { rows: ROWS.rows, link } ).attrs, { commerceNoteLinkMinHeight: { desktop: '17px' } } );
	assert.deepEqual( noteLinkAttrs( { rows: ROWS.rows, link: { box: { 375: { h: 38.7 }, 768: { h: 17 } }, visible: { 375: true, 768: false } } } ).attrs, { commerceNoteLinkMinHeight: { desktop: '38.7px' } } );
	assert.deepEqual( noteLinkAttrs( { rows: ROWS.rows, link: null } ).attrs, {} );
} );
