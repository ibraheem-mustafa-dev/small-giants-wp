// A site's ruled words (parity/lib/words-ruling.mjs, Spec 48 FR-48-137): the draft is read with them at the one place ruled text
// colours are applied, a skeleton's code-filled text saved as fixed words needs an answer, and a note telling the builder to swap a
// stand-in is a brief-only line. The real-draft cases read the sites' own registers and drafts.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { load, validate } from '../lib/ledger.mjs';
import { specHit } from '../lib/skeleton-facts.mjs';
import { ledgerIndex } from '../lib/apply-ledger.mjs';
import { proposeDetail } from '../site-run.mjs';
import { draftRuling, readDraftText, ruleDraftText, rulingStamp } from '../../parity/lib/text-colour-ruling.mjs';
import { noteRules, unansweredFills } from '../../parity/lib/words-ruling.mjs';
import { N, run } from './fixtures/skeleton-widgets/build.mjs';

const SITES = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../../sites' );
const registerOf = ( site ) => load( path.join( SITES, site, 'build/qa/divergences.json' ) );
const entry = ( id, wording ) => ( { id, scope: 'a page', node: '*', state: '*', property: 'wording', expected: { rule: 'bean-choice' }, wording, reason: 'ruled', decided: '2027-01-02 a ruling' } );

// A draft folder beside a register holding `entries`.
function site( entries ) {
	const root = fs.mkdtempSync( path.join( os.tmpdir(), 'words-ruling-' ) );
	const folder = path.join( root, 'handoff' );
	fs.mkdirSync( folder );
	fs.mkdirSync( path.join( root, 'build', 'qa' ), { recursive: true } );
	fs.writeFileSync( path.join( root, 'build', 'qa', 'divergences.json' ), JSON.stringify( entries ) );
	return { folder, done: () => fs.rmSync( root, { recursive: true, force: true } ) };
}

test( 'every ruled text of every site is in its draft exactly once', () => {
	for ( const name of fs.readdirSync( SITES ) ) {
		const folder = path.join( SITES, name, 'handoff' );
		if ( ! fs.existsSync( path.join( SITES, name, 'build/qa/divergences.json' ) ) || ! fs.existsSync( folder ) ) {
			continue;
		}
		const text = fs.readdirSync( folder ).filter( ( f ) => f.endsWith( '.html' ) ).map( ( f ) => fs.readFileSync( path.join( folder, f ), 'utf8' ) ).join( '\n' );
		for ( const e of registerOf( name ).filter( ( x ) => undefined !== x.wording?.draft ) ) {
			assert.equal( text.split( e.wording.draft ).length - 1, 1, `${ name } ${ e.id }` );
		}
	}
} );

test( 'MUST FAIL without the ruling: a real draft is read with the ruled words', () => {
	const read = ( page ) => readDraftText( path.join( SITES, 'mamas-munches-redesign/handoff', `${ page }.dc.html` ) );
	const pages = [ 'Confirmation', 'SignIn', 'Account', 'Checkout' ].map( read ).join( '\n' );
	assert.doesNotMatch( pages, /bake date and|bake days|bakes it fresh|Baking on <b>|see bake dates|your bake dates|bake dates, subscriptions|Subscriptions on your terms/ );
	assert.match( pages, /Baked fresh for your order · with you in <b>3 to 5 days<\/b>/ );
	assert.match( pages, /Every order in one place/ );
	// A text left out takes only itself: the reasons either side stay.
	assert.match( read( 'SignIn' ), /t: 'Every order in one place'[^\n]*\n\s*\n\s*\{ t: 'Saved addresses'/ );
} );

test( 'opposite: text no entry rules is read as the draft wrote it', () => {
	for ( const page of [ 'Home', 'Product', 'Blog', 'Help' ] ) {
		const file = path.join( SITES, 'mamas-munches-redesign/handoff', `${ page }.dc.html` );
		assert.equal( readDraftText( file ), fs.readFileSync( file, 'utf8' ), page );
	}
	assert.match( readDraftText( path.join( SITES, 'mamas-munches-redesign/handoff/Confirmation.dc.html' ) ), /\{\{ no \}\}/ );
} );

test( 'invented: words in any order, one left out, a ruling holding another, written words never ruled again; no ruling changes nothing', () => {
	const { folder, done } = site( [
		entry( 'W-1', { draft: 'closed Mondays', written: 'open all week' } ),
		entry( 'W-2', { draft: '<li>Free biscuit (ask?)</li>', written: '' } ),
		entry( 'W-3', { draft: 'We are closed Mondays.', written: 'Come any day, closed Mondays no more.' } ),
	] );
	const rule = draftRuling( folder );
	assert.equal( ruleDraftText( '<ul><li>Free biscuit (ask?)</li><li>We are closed Mondays.</li></ul><p>We are closed Mondays</p>', 'Any.dc.html', rule ), '<ul><li>Come any day, closed Mondays no more.</li></ul><p>We are open all week</p>' );
	assert.equal( ruleDraftText( 'closed Mondays', 'photo.jpg', rule ), 'closed Mondays' );
	assert.ok( rulingStamp( folder ), 'a saved read of the draft without the ruling is not reused' );
	done();
	const none = site( [] );
	assert.equal( draftRuling( none.folder ), null );
	assert.equal( rulingStamp( none.folder ), '' );
	none.done();
} );

test( 'a wording entry is one of two shapes, under its own property, and rules no write', () => {
	const words = entry( 'W-1', { draft: 'a', written: '' } );
	const answer = entry( 'W-2', { fill: '{{ total }}', answer: 'keep' } );
	assert.equal( validate( [ words, answer ] ), true );
	for ( const wording of [ {}, { draft: '', written: 'a' }, { draft: 'a' }, { draft: 'a', written: 'b', fill: '{{ c }}' }, { fill: 'total', answer: 'keep' }, { fill: '{{ total }}', answer: 'later' } ] ) {
		assert.throws( () => validate( [ entry( 'W-1', wording ) ] ), /wording/, JSON.stringify( wording ) );
	}
	assert.throws( () => validate( [ { ...words, property: 'content' } ] ), /wording/ );
	assert.equal( ledgerIndex( [ words, answer ] ).length, 0 );
} );

// The five code-filled texts the 1 January clone saved as fixed words, less the bake date its ruling writes out of the draft.
test( 'the real sites answer every code-filled text the clone of 1 January saved, once the ruled words are read', () => {
	const held = ( fills ) => ( { innerBlocks: [ { handover: [ { fills } ] } ] } );
	assert.deepEqual( unansweredFills( held( [ '{{ p.date }}', '· {{ p.mins }} min read', '{{ no }}' ] ), registerOf( 'mamas-munches-redesign' ) ), [] );
	assert.deepEqual( unansweredFills( held( [ '{{ payStepNo }}', '{{ diagEye }}▫{{ diagBridge }} {{ diagTemple }}', "— lens width, bridge, then temple length. Lens height ({{ diagHeight }} mm here) matters for varifocals, which need depth to work. Compare them against a pair you already wear and you'll know instantly whether these will fit." ] ), registerOf( 'eye-care-ward-end' ) ), [] );
} );

test( 'MUST FAIL without the gate: the skeleton names each text its code fills, and one with no answer stops the surface', () => {
	// Invented: a count and a price inside a heading, in a draft of no site here.
	const bound = N( 'section', {}, [ N( 'h2', { words: 'Seats left 4 tonight', text: 'label', parts: [ '{{ label }} ', 0, ' tonight' ] }, [ N( 'span', { style: 'padding:4px', words: '4', text: 'left' } ) ] ) ] );
	const { skeleton } = run( bound, 'class Component { renderVals() { return { label: "Seats left", left: 4 }; } }' );
	const texts = unansweredFills( skeleton, [] );
	assert.ok( texts.length && texts.every( ( t ) => t.includes( '{{' ) ), JSON.stringify( texts ) );
	const answers = texts.map( ( fill, i ) => entry( `W-${ i }`, { fill, answer: 'data' } ) );
	assert.deepEqual( unansweredFills( skeleton, answers ), [] );
	assert.deepEqual( unansweredFills( skeleton, answers.slice( 1 ) ), [ texts[ 0 ] ], 'each text needs its own answer' );
	const result = { proposal: { counts: { skeletonNodes: 3, low: 0 } }, problems: [ 'unanswered' ] };
	assert.throws( () => proposeDetail( { ...result, unanswered: texts } ), /unanswered/ );
	assert.match( proposeDetail( { ...result, unanswered: [] } ), /1 proposal problem/, 'another problem still stops only a strict run' );
} );

// The note under a drawn map, as the draft writes it, and invented ones; the lines beside them are page copy.
test( 'MUST FAIL without the pattern: a note telling the builder to swap a stand-in is a brief-only line', () => {
	const lines = JSON.parse( fs.readFileSync( new URL( '../data/skeleton-decisions.json', import.meta.url ), 'utf8' ) ).briefOnlyLines;
	const note = ( words ) => lines.some( ( d ) => specHit( d, words ) );
	for ( const words of [ 'Sketch map — swap for an embedded Google map on the live site.', 'Product photo, swap for the real one', 'Stock clip: swap this with a real video' ] ) {
		assert.ok( note( words ), words );
	}
	for ( const words of [ 'Skip, swap flavours or cancel any time.', 'Swap for a larger size free', 'Swap in a second pair for half price', 'Live music on Fridays' ] ) {
		assert.ok( ! note( words ), words );
	}
} );

test( 'MUST FAIL without the rule: an element holding only a note to the builder is emptied and not displayed, so no reader measures it and later elements keep their number', () => {
	const folder = path.join( SITES, 'eye-care-ward-end/handoff' );
	const file = path.join( folder, 'Eye Care Birmingham.dc.html' );
	const written = fs.readFileSync( file, 'utf8' );
	const read = readDraftText( file );
	assert.doesNotMatch( read, /Sketch map|Placeholder reviews, clearly marked/ );
	assert.equal( ( read.match( /display:none"><\/p>/g ) ?? [] ).length, 2, 'the two notes, emptied and not displayed' );
	const elements = ( text ) => ( text.match( /<[a-zA-Z][^<>]*>/g ) ?? [] ).length;
	assert.equal( elements( read ), elements( written ), 'no element leaves the template, so every later one keeps its number' );
	// Invented: a draft with no ruling of its own, the note in another element and wording; an offer in like words and a filled text stay.
	const made = site( [] );
	const draft = [ '<div class="a">', '<span style="color:red">Swap it for a real photo of your shop</span>', '<p>Swap for a larger size free</p>', '<p>{{ mapNote }} on the live site</p>', '<div><em>Opening hours</em> on the live site</div>', '</div>' ].join( '' );
	fs.writeFileSync( path.join( made.folder, 'Shop.dc.html' ), draft );
	assert.equal( ruleDraftText( draft, 'Shop.dc.html', draftRuling( made.folder ) ), draft.replace( '<span style="color:red">Swap it for a real photo of your shop</span>', '<span style="color:red;display:none"></span>' ) );
	// A note whose element is laid out by its own display, and one with no style of its own.
	assert.deepEqual( noteRules( '<div style="display:flex;gap:4px">Swap for a real photo</div><small class="n">Swap for a real photo</small>' ).map( ( r ) => r[ 1 ] ),
		[ '<div style="gap:4px;display:none"></div>', '<small class="n" style="display:none"></small>' ] );
	assert.ok( rulingStamp( made.folder ), 'a saved read of the draft with the note is not reused' );
	made.done();
} );
