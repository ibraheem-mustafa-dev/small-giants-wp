// A note the checkout plan places (lib/site-build-checkout-content.mjs::planCheckoutContent) carries its words and link only, plus the
// draft line it was read from (`draftKey`), so Fill reads the note's text look (size, weight, line height, spacing, case, style,
// alignment, per device) by the main reader like any text block's (R250; lib/woo-content-tree.mjs gives the node its `draftRef`). The
// builder no longer reads a look into the note. Real inputs: Mama's checkout (a boxed note above the place-order button, a closing line in
// the summary) and Eye Care's (a line below the button). Run: node tools/run-tests.mjs tests/site-build-checkout-note-look.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NOTE, checkoutDraft, checkoutPlanFor, planCheckoutContent, readCheckoutArtefacts } from '../lib/site-build-checkout-content.mjs';
import { blockRows } from '../lib/part-look-run.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..' );
const MM = 'mamas-munches-redesign';
const EC = 'eye-care-ward-end';
const ROWS = blockRows( NOTE );
const LINK = ( href ) => ( { 'Help.dc.html#allergens': '/help/#allergens', 'Help.dc.html#legal': '/help/#legal' }[ href ] ?? null );

function planFor( client, { rows = ROWS } = {} ) {
	const a = readCheckoutArtefacts( { repo: REPO, client } );
	const draft = checkoutDraft( { inventory: a.inventory, source: a.source, link: LINK } );
	return { draft, inventory: a.inventory, plan: planCheckoutContent( draft, { noteRows: rows } ) };
}
const notesOf = ( plan ) => plan.inserts.filter( ( i ) => NOTE === i.block );

test( 'MUST FAIL: every placed note carries the draft element it was read from, so Fill reads its look; its attributes are words and a link only', () => {
	for ( const client of [ MM, EC ] ) {
		const { plan, inventory } = planFor( client );
		assert.ok( notesOf( plan ).length > 0, client );
		for ( const n of notesOf( plan ) ) {
			assert.ok( inventory.elements.some( ( e ) => e.key === n.draftKey ), `${ client }: ${ n.draftKey } is an element of the draft` );
			assert.deepEqual( Object.keys( n.attrs ).filter( ( k ) => ! [ 'text', 'linkLabel', 'linkUrl' ].includes( k ) ), [], `${ client }: no look attribute` );
		}
	}
} );

test( 'the note\'s link look (its colour and height) is the builder\'s decision: it travels as `decided`, not as an attribute', () => {
	const { plan } = planFor( MM );
	const withLink = notesOf( plan ).find( ( n ) => n.attrs.linkUrl );
	assert.ok( withLink, 'Mama\'s allergy note holds a link' );
	assert.ok( withLink.decided && Object.keys( withLink.decided ).every( ( k ) => /^commerceNoteLink/.test( k ) ), JSON.stringify( withLink.decided ) );
	assert.equal( Object.keys( withLink.attrs ).some( ( k ) => /^commerceNoteLink(Colour|MinHeight)/.test( k ) ), false );
} );

test( 'control: with no setting rows the plan still places the notes with their words, and a client with no checkout surface plans nothing (Indus)', () => {
	const none = planFor( MM, { rows: null } );
	assert.equal( notesOf( none.plan ).length, notesOf( planFor( MM ).plan ).length );
	assert.match( checkoutPlanFor( { repo: REPO, client: 'indus-foods' } ).why ?? '', /no surface building the checkout template/ );
} );
