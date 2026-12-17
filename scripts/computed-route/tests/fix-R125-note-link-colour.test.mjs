// R125 (EC-193/195/200), link colours: the link inside a note the checkout content step places takes the draft link's colour as
// `commerceNoteLinkColour` (the only checkout link-colour setting: woocommerce/checkout has none, its sgsTermsColour paints the terms
// line's text and is part-look's), written as the site's palette slug where the client's theme snapshot holds that colour and as a hex
// literal only where it does not (lib/normalise.mjs::snapColour, the route's colour-to-token helper; lib/normalise.mjs::loadSnapshot
// reads the snapshot, lib/site-build-note-look.mjs::noteLinkAttrs decides the setting). The saved inventories carry no resolved styles,
// so each test plants the link's resolved colour on Mama's allergy-note link. A note with no link, a link hidden at every width, a
// block without the setting, or a link with no colour writes nothing.
// Run: node tools/run-tests.mjs tests/fix-R125-note-link-colour.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NOTE, checkoutDraft, checkoutPlanFor, planCheckoutContent, snapshotOf, readCheckoutArtefacts } from '../lib/site-build-checkout-content.mjs';
import { loadSnapshot } from '../lib/normalise.mjs';
import { blockRows } from '../lib/part-look-run.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..' );
const MM = 'mamas-munches-redesign';
const ROWS = blockRows( NOTE );
const SNAPSHOT = loadSnapshot( path.join( REPO, 'sites', MM, 'theme-snapshot.json' ) );
const LINK = ( href ) => ( { 'Help.dc.html#allergens': '/help/#allergens', 'Help.dc.html#legal': '/help/#legal' }[ href ] ?? null );
const LINK_KEY = 'Root/116#0';
const token = SNAPSHOT.palette.find( ( t ) => 1 === t.colour.a );
const hex = ( c ) => `#${ [ c.r, c.g, c.b ].map( ( n ) => Math.round( n ).toString( 16 ).padStart( 2, '0' ) ).join( '' ) }`;
const rgb = ( c ) => `rgb(${ Math.round( c.r ) }, ${ Math.round( c.g ) }, ${ Math.round( c.b ) })`;

function planFor( { colour = rgb( token.colour ), rows = ROWS, snapshot = SNAPSHOT, hide = false, only = null } = {} ) {
	const a = readCheckoutArtefacts( { repo: REPO, client: MM } );
	const inventory = JSON.parse( JSON.stringify( a.inventory ) );
	const e = inventory.elements.find( ( x ) => x.key === LINK_KEY );
	e.resolved = colour ? { 1440: { color: colour }, 768: { color: colour }, 375: { color: colour } } : {};
	only && ( e.resolved = { 1440: { color: colour } }, e.visible = { 375: true, 768: false, 1440: false } );
	hide && ( e.visible = { 375: false, 768: false, 1440: false } );
	return planCheckoutContent( checkoutDraft( { inventory, source: a.source, link: LINK } ), { noteRows: rows, snapshot } );
}
// The note's words and link are its attributes; the link's colour and height are `decided` (the handover Fill writes as it stands).
const noteOf = ( plan, startsWith ) => {
	const i = plan.inserts.find( ( x ) => NOTE === x.block && x.attrs.text.startsWith( startsWith ) );
	return i ? { ...i.attrs, ...i.decided } : undefined;
};

test( 'MUST FAIL: the note link\'s colour is written as the palette slug the snapshot holds it as, not a literal', () => {
	assert.equal( noteOf( planFor(), 'Contains oats' ).commerceNoteLinkColour, token.slug );
} );

test( 'a colour within the route\'s tolerance of a palette colour snaps to its slug', () => {
	const near = { ...token.colour, r: Math.min( 255, token.colour.r + 1 ) };
	assert.equal( noteOf( planFor( { colour: rgb( near ) } ), 'Contains oats' ).commerceNoteLinkColour, token.slug );
} );

test( 'a colour no palette entry holds is written as a hex literal, and with no snapshot too', () => {
	const off = noteOf( planFor( { colour: 'rgb(1, 2, 3)' } ), 'Contains oats' ).commerceNoteLinkColour;
	assert.equal( off.toLowerCase(), '#010203' );
	assert.equal( noteOf( planFor( { snapshot: null } ), 'Contains oats' ).commerceNoteLinkColour.toLowerCase(), hex( token.colour ) );
} );

test( 'the client\'s own plan reads its snapshot: no gap about it', () => {
	const own = snapshotOf( { repo: REPO, client: MM } );
	assert.equal( own.gap, null );
	assert.ok( own.snapshot.palette.some( ( t ) => t.slug === token.slug ) );
	assert.ok( ! checkoutPlanFor( { repo: REPO, client: MM } ).draft.gaps.some( ( g ) => /theme snapshot/.test( g ) ) );
	const none = snapshotOf( { repo: REPO, client: 'no-such-client' } );
	assert.equal( none.snapshot, null );
	assert.match( none.gap, /hex literal and not a palette slug/ );
} );

test( 'control: no link, a hidden link, a link with no colour, or a block without the setting writes no link colour', () => {
	assert.equal( noteOf( planFor(), 'Baked fresh' ).commerceNoteLinkColour, undefined );
	assert.equal( noteOf( planFor( { hide: true } ), 'Contains oats' ).commerceNoteLinkColour, undefined );
	assert.equal( noteOf( planFor( { only: true } ), 'Contains oats' ).commerceNoteLinkColour, undefined, 'a colour read at a width the link is hidden at is not the link\'s' );
	assert.equal( noteOf( planFor( { colour: 'rgba(0, 0, 0, 0)' } ), 'Contains oats' ).commerceNoteLinkColour, undefined, 'a transparent link colour is no colour' );
	assert.equal( noteOf( planFor( { colour: null } ), 'Contains oats' ).commerceNoteLinkColour, undefined );
	assert.equal( noteOf( planFor( { rows: { ...ROWS, rows: ROWS.rows.filter( ( r ) => 'commerceNoteLinkColour' !== r.attr_name ) } } ), 'Contains oats' ).commerceNoteLinkColour, undefined );
} );
