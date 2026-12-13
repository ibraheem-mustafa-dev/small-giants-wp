// A note the checkout content step places in the checkout page takes the text look of its draft line (size, weight, line height, spacing,
// case, style, alignment, per device), because the note lives in the page's content and the template's Fill never reads it
// (lib/site-build-checkout-content.mjs, lib/site-build-note-look.mjs). Real inputs: Mama's checkout (a boxed note above the place-order
// button, a centred 14px closing line in the summary) and Eye Care's (a 12px capitals line below the button); their resolved styles are
// in tests/fixtures/checkout-note-look/note-elements.json, laid over the clients' saved inventories. Controls: an element with no
// resolved style, no rows, a width at which the draft hides the note, a look at one width only, a page that already holds the note.
// Run: SGS_NO_SITE=1 node --test tests/site-build-checkout-note-look.test.mjs (from scripts/computed-route)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NOTE, applyCheckoutPlan, checkoutDraft, checkoutPlanFor, planCheckoutContent, readCheckoutArtefacts } from '../lib/site-build-checkout-content.mjs';
import { blockRows } from '../lib/part-look-run.mjs';
import { blocksOf, parseContent } from '../lib/checkout-content-markup.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '..', '..', '..' );
const MM = 'mamas-munches-redesign';
const EC = 'eye-care-ward-end';
const DEFAULT = fs.readFileSync( path.join( HERE, 'fixtures', 'checkout-content', 'wc-default-checkout.html' ), 'utf8' );
const ELEMENTS = JSON.parse( fs.readFileSync( path.join( HERE, 'fixtures', 'checkout-note-look', 'note-elements.json' ), 'utf8' ) );
const ROWS = blockRows( NOTE );
const LINK = ( href ) => ( { 'Help.dc.html#allergens': '/help/#allergens', 'Help.dc.html#legal': '/help/#legal' }[ href ] ?? null );

// The plan for a client with the fixture's resolved styles laid over the saved inventory; `tweak( inventory )` changes it further.
function planFor( client, prefix, { rows = ROWS, tweak = null } = {} ) {
	const a = readCheckoutArtefacts( { repo: REPO, client } );
	const inventory = JSON.parse( JSON.stringify( a.inventory ) );
	for ( const [ id, extra ] of Object.entries( ELEMENTS ) ) {
		if ( id.startsWith( `${ prefix }:` ) ) {
			const e = inventory.elements.find( ( x ) => x.key === id.slice( prefix.length + 1 ) );
			e.resolved = structuredClone( extra.resolved );
			e.visible = structuredClone( extra.visible );
		}
	}
	tweak && tweak( inventory );
	const draft = checkoutDraft( { inventory, source: a.source, link: LINK } );
	return { draft, plan: planCheckoutContent( draft, { noteRows: rows } ) };
}
const noteOf = ( plan, startsWith ) => plan.inserts.find( ( i ) => NOTE === i.block && i.attrs.text.startsWith( startsWith ) )?.attrs;
const px = ( key, id ) => parseFloat( ELEMENTS[ id ].resolved[ 1440 ][ key ] );

test( 'MUST FAIL: Mama\'s summary closing line takes the draft\'s 14px, 400 weight and centred alignment (and no line height, the draft sets none)', () => {
	const { plan } = planFor( MM, 'mamas' );
	const attrs = noteOf( plan, 'Baked fresh' );
	const id = 'mamas:Root/143#0';
	assert.deepEqual( attrs.commerceNoteFontSize, { desktop: px( 'font-size', id ) } );
	assert.equal( 14, attrs.commerceNoteFontSize.desktop );
	assert.equal( attrs.commerceNoteFontSizeUnit, 'px' );
	assert.equal( attrs.commerceNoteFontWeight, ELEMENTS[ id ].resolved[ 1440 ][ 'font-weight' ] );
	assert.deepEqual( attrs.commerceNoteTextAlign, { desktop: ELEMENTS[ id ].resolved[ 1440 ][ 'text-align' ] } );
	assert.equal( 'center', attrs.commerceNoteTextAlign.desktop );
	assert.equal( attrs.commerceNoteLineHeight, undefined, 'a draft line height of `normal` is no setting' );
	assert.equal( attrs.text, 'Baked fresh for you · with you in 3–5 days', 'the words are unchanged' );
} );

test( 'MUST FAIL: Mama\'s boxed note above the button takes the draft\'s line height as a ratio (21.7px at 14px is 1.55) and left alignment writes nothing', () => {
	const { plan } = planFor( MM, 'mamas' );
	const attrs = noteOf( plan, 'Contains oats' );
	assert.deepEqual( attrs.commerceNoteFontSize, { desktop: 14 } );
	assert.deepEqual( attrs.commerceNoteLineHeight, { desktop: 1.55 } );
	assert.equal( attrs.commerceNoteLineHeightUnit, '' );
	assert.equal( attrs.commerceNoteTextAlign, undefined, 'the draft\'s start alignment is the block\'s own' );
} );

test( 'MUST FAIL: Eye Care\'s capitals line takes the draft\'s 12px size, letter spacing, upper case and line height', () => {
	const { plan } = planFor( EC, 'eye' );
	const attrs = noteOf( plan, 'Secure payment' );
	const r = ELEMENTS[ 'eye:Root/816#0' ].resolved[ 1440 ];
	assert.deepEqual( attrs.commerceNoteFontSize, { desktop: parseFloat( r[ 'font-size' ] ) } );
	assert.equal( 12, attrs.commerceNoteFontSize.desktop );
	assert.equal( attrs.commerceNoteTextTransform, 'uppercase' );
	assert.ok( attrs.commerceNoteLetterSpacing?.desktop, 'the draft\'s 2.4px tracking is written' );
	assert.deepEqual( attrs.commerceNoteLineHeight, { desktop: parseFloat( r[ 'line-height' ] ) / parseFloat( r[ 'font-size' ] ) } );
} );

test( 'MUST FAIL: a draft that sets a different size at 768 writes it as the tablet value, and a width the note is hidden at writes nothing', () => {
	const { plan } = planFor( MM, 'mamas', { tweak: ( inv ) => {
		const e = inv.elements.find( ( x ) => 'Root/143#0' === x.key );
		e.resolved[ 768 ] = { ...e.resolved[ 768 ], 'font-size': '16px' };
	} } );
	const attrs = noteOf( plan, 'Baked fresh' );
	assert.deepEqual( attrs.commerceNoteFontSize, { desktop: 14, tablet: 16 } );
	assert.equal( attrs.commerceNoteFontSize.mobile, undefined, 'the note is hidden at 375 in the draft, so no mobile value is read' );
} );

test( 'a width the draft hides the note at is not read even where a style was recorded, and one it draws the note at is', () => {
	const hidden = planFor( MM, 'mamas', { tweak: ( inv ) => {
		const e = inv.elements.find( ( x ) => 'Root/115#0' === x.key );
		e.resolved[ 375 ] = { ...e.resolved[ 375 ], 'font-size': '12px' };
		e.visible[ 375 ] = false;
	} } );
	assert.deepEqual( noteOf( hidden.plan, 'Contains oats' ).commerceNoteFontSize, { desktop: 14 } );
	const drawn = planFor( MM, 'mamas', { tweak: ( inv ) => {
		const e = inv.elements.find( ( x ) => 'Root/115#0' === x.key );
		e.resolved[ 375 ] = { ...e.resolved[ 375 ], 'font-size': '12px' };
	} } );
	assert.deepEqual( noteOf( drawn.plan, 'Contains oats' ).commerceNoteFontSize, { desktop: 14, mobile: 12 } );
} );

test( 'control: a setting of the note that is not a text look (a colour, a spacing) is not read from the draft line', () => {
	const extra = [
		{ attr_name: 'commerceNoteColour', attr_type: 'string', css_property: 'color', css_element: 'wrapper', css_state: null, css_tier: null, is_responsive: 0, tier_shape: null, enum_values: null, default_value: null, source: 'sgs' },
		{ attr_name: 'commerceNoteGap', attr_type: 'string', css_property: 'margin-top', css_element: 'wrapper', css_state: null, css_tier: null, is_responsive: 0, tier_shape: null, enum_values: null, default_value: null, source: 'sgs' },
	];
	const rows = { rows: [ ...ROWS.rows, ...extra ], names: new Set( [ ...ROWS.names, 'commerceNoteColour', 'commerceNoteGap' ] ) };
	const { plan } = planFor( MM, 'mamas', { rows, tweak: ( inv ) => {
		const e = inv.elements.find( ( x ) => 'Root/143#0' === x.key );
		e.resolved[ 1440 ] = { ...e.resolved[ 1440 ], color: 'rgb(200, 10, 10)', 'margin-top': '9px' };
	} } );
	const attrs = noteOf( plan, 'Baked fresh' );
	assert.equal( attrs.commerceNoteColour, undefined );
	assert.equal( attrs.commerceNoteGap, undefined );
	assert.deepEqual( attrs.commerceNoteFontSize, { desktop: 14 } );
} );

test( 'control: no rows (the framework database absent) or an element with no resolved style leaves the words and link alone', () => {
	const none = planFor( MM, 'mamas', { rows: null } );
	assert.deepEqual( Object.keys( noteOf( none.plan, 'Baked fresh' ) ), [ 'text' ] );
	const bare = planFor( MM, 'mamas', { tweak: ( inv ) => inv.elements.forEach( ( e ) => { 'Root/143#0' === e.key && delete e.resolved; } ) } );
	assert.deepEqual( Object.keys( noteOf( bare.plan, 'Baked fresh' ) ), [ 'text' ] );
	const withLink = planFor( EC, 'eye', { rows: null } );
	assert.deepEqual( Object.keys( noteOf( withLink.plan, 'Secure payment' ) ), [ 'text' ] );
} );

test( 'control: only the note\'s text look is written, never colour, spacing or border, and the other blocks of the plan are the same', () => {
	const { plan } = planFor( MM, 'mamas' );
	const off = planFor( MM, 'mamas', { rows: null } ).plan;
	for ( const ins of plan.inserts.filter( ( i ) => NOTE === i.block ) ) {
		assert.ok( Object.keys( ins.attrs ).every( ( k ) => [ 'text', 'linkLabel', 'linkUrl' ].includes( k ) || /^commerceNote(FontSize|FontSizeUnit|FontWeight|LineHeight|LineHeightUnit|LetterSpacing|LetterSpacingUnit|TextTransform|TextAlign|FontStyle|LinkMinHeight)$/.test( k ) ), Object.keys( ins.attrs ).join() );
	}
	assert.deepEqual( { ...plan, inserts: plan.inserts.filter( ( i ) => NOTE !== i.block ) }, { ...off, inserts: off.inserts.filter( ( i ) => NOTE !== i.block ) } );
} );

test( 'control: a client whose draft has no checkout surface plans nothing (Indus)', () => {
	assert.match( checkoutPlanFor( { repo: REPO, client: 'indus-foods' } ).why ?? '', /no surface building the checkout template/ );
} );

test( 'a page that already holds the note with its words takes the look it lacks and keeps a look it holds', () => {
	const noLook = planFor( MM, 'mamas', { rows: null } ).plan;
	const first = applyCheckoutPlan( DEFAULT, noLook );
	const { plan } = planFor( MM, 'mamas' );
	const second = applyCheckoutPlan( first.content, plan, { firstRun: false } );
	const held = blocksOf( parseContent( second.content ) ).map( ( x ) => x.block ).filter( ( b ) => NOTE === b.name );
	assert.equal( held.length, 2, 'the notes are not placed twice' );
	const closing = held.find( ( b ) => b.attrs.text.startsWith( 'Baked fresh' ) );
	assert.deepEqual( closing.attrs.commerceNoteFontSize, { desktop: 14 } );
	assert.equal( closing.attrs.commerceNoteTextAlign.desktop, 'center' );
	// A look the page holds with another value is kept and noted.
	const edited = first.content.replace( /(<!-- wp:sgs\/commerce-note )(\{"text":"Baked fresh[^}]*)\}/, '$1$2,"commerceNoteFontSize":{"desktop":18}}' );
	assert.notEqual( edited, first.content, 'the fixture edit applied' );
	const kept = applyCheckoutPlan( edited, plan, { firstRun: false } );
	const keptNote = blocksOf( parseContent( kept.content ) ).map( ( x ) => x.block ).find( ( b ) => NOTE === b.name && b.attrs.text.startsWith( 'Baked fresh' ) );
	assert.deepEqual( keptNote.attrs.commerceNoteFontSize, { desktop: 18 } );
	assert.ok( kept.notes.some( ( n ) => /commerceNoteFontSize/.test( n ) && /kept/.test( n ) ), kept.notes.join( '\n' ) );
} );
