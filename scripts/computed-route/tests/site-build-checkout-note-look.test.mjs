// A note the checkout plan places (lib/site-build-checkout-content.mjs::planCheckoutContent) carries its words and link only, plus the
// draft line it was read from (`draftKey`), so Fill reads the note's text look (size, weight, line height, spacing, case, style,
// alignment, per device) by the main reader like any text block's (R250; lib/woo-content-tree.mjs gives the node its `draftRef`). The
// builder no longer reads a look into the note. Real inputs: Mama's checkout (a boxed note above the place-order button, a closing line in
// the summary) and Eye Care's (a line below the button). Run: node tools/run-tests.mjs tests/site-build-checkout-note-look.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NOTE, checkoutDraft, checkoutPlanFor, planCheckoutContent, readCheckoutArtefacts } from '../lib/site-build-checkout-content.mjs';
import { blockRows } from '../lib/part-look-run.mjs';
import { noteLinkAttrs } from '../lib/site-build-note-look.mjs';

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

test( 'the note\'s link look (its colour) is the builder\'s decision: it travels as `decided`, not as an attribute', () => {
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

test( 'MUST FAIL: a note that is nothing but its link keeps the link\'s press height once: its own padding setting takes the sides alone', () => {
	const padded = ( t, s ) => ( { 'padding-top': `${ t }px`, 'padding-bottom': `${ t }px`, 'padding-left': `${ s }px`, 'padding-right': `${ s }px` } );
	const link = { visible: { 1440: true, 768: true, 375: true }, box: { 1440: { h: 31 }, 768: { h: 31 }, 375: { h: 31 } }, resolved: { 1440: padded( 6, 0 ), 768: padded( 6, 0 ), 375: padded( 6, 4 ) } };
	const rows = [ { attr_name: 'padding' }, { attr_name: 'commerceNoteLinkMinHeight' } ];
	const sides = ( n ) => ( { top: '0px', right: `${ n }px`, bottom: '0px', left: `${ n }px` } );
	assert.deepEqual( noteLinkAttrs( { rows, link, alone: true } ).attrs, { padding: { desktop: sides( 0 ), mobile: sides( 4 ) }, commerceNoteLinkMinHeight: { desktop: '31px' } } );
	assert.deepEqual( noteLinkAttrs( { rows, link } ).attrs, {}, 'a note with words beside its link keeps what Fill reads' );
	assert.equal( 'padding' in noteLinkAttrs( { rows: rows.slice( 1 ), link, alone: true } ).attrs, false, 'no such setting, nothing written' );
	const bare = { ...link, resolved: { 1440: padded( 0, 0 ), 768: padded( 0, 0 ), 375: padded( 0, 0 ) } };
	assert.equal( 'padding' in noteLinkAttrs( { rows, link: bare, alone: true } ).attrs, false, 'a link with no padding needs no correction' );
} );

test( 'MUST FAIL: a link that follows words is drawn as words are: the builder writes it no height, and the stylesheet gives the tap box only to a note that is its link alone', () => {
	const { plan } = planFor( MM );
	const withLink = notesOf( plan ).find( ( n ) => n.attrs.linkUrl );
	assert.notEqual( withLink.attrs.text, withLink.attrs.linkLabel );
	assert.equal( 'commerceNoteLinkMinHeight' in withLink.decided, false );
	const css = fs.readFileSync( path.join( REPO, 'plugins/sgs-blocks/src/blocks/commerce-note/style.css' ), 'utf8' ).replace( /\/\*[\s\S]*?\*\//g, '' );
	const boxed = [ ...css.matchAll( /([^{}]+)\{([^{}]*)\}/g ) ].filter( ( m ) => /sgs-commerce-note__link/.test( m[ 1 ] ) && /display|min-height/.test( m[ 2 ] ) ).map( ( m ) => m[ 1 ].trim() );
	assert.deepEqual( boxed, [ '.sgs-commerce-note__link:first-child' ] );
} );
