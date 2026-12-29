// An inline heading's separate pieces (Spec 48 FR-48-97, decisions structural.inlineHeading.boxDisplays and ownTypeProps,
// lib/skeleton-write-content.mjs::makeContent): an eyebrow inside a heading
// (`<h2><span style="display:block;font-size:14px;color:…">Our story</span>Made by hand</h2>`) renders on its own line in its own
// type, which the heading's rich text cannot carry. The heading keeps every word in order with a space where the piece's box ends
// (never "Our storyMade by hand"), and each piece is a handover row naming the line and type it loses (MUST FAIL). Refusing the
// heading instead would make it a container holding the eyebrow alone, dropping the heading's own words and level. Pure functions
// only. Mutation list: tests/skeleton-inline-heading-pieces.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { handoverProblems } from '../lib/fill-handover.mjs';
import { inventoryModel } from '../lib/skeleton-model.mjs';
import { recordView } from '../lib/skeleton-record.mjs';
import { makeContent } from '../lib/skeleton-write-content.mjs';
import { N, run, row, find, build, draftRepo, facts } from './fixtures/skeleton-widgets/build.mjs';

const LOGIC = 'class Component { renderVals() { return {}; } }';
// section > div > h2 > [ span ] with the heading's own words after the span and no whitespace between them (`trailing`: before it).
const heading = ( spanStyle, o = {} ) => N( 'section', {}, [ N( 'div', {}, [ N( 'h2', { style: o.h2 ?? 'font-size:40px;font-weight:400;color:#222', ...( o.h2display ? { display: o.h2display } : {} ), words: 'Made by hand', parts: o.trailing ? [ 'Made by hand', 0 ] : [ 0, 'Made by hand' ] }, [ N( 'span', { style: spanStyle, words: 'Our story', ...( o.span || {} ) } ) ] ) ] ) ] );
const H2 = 'Root/3#0';
// The heading node's piece rows (handover rows naming a separate piece).
const pieces = ( r ) => ( find( r.skeleton, ( x ) => 'sgs/heading' === x.name )[ 0 ]?.handover || [] ).filter( ( h ) => /as a piece of its own/.test( h.detail ) );

test( 'MUST FAIL: an eyebrow inside a heading keeps every word in order and is handed over with the line and type it loses', () => {
	const r = run( heading( 'display:block;font-size:14px;color:#b4552d' ), LOGIC );
	assert.equal( row( r, H2 ).block, 'sgs/heading', 'the heading stays a heading at its level' );
	assert.equal( row( r, H2 ).attributes.content, 'Our story Made by hand', 'the words in order, kept apart where the box of the eyebrow ends' );
	const rows = pieces( r );
	assert.equal( rows.length, 1 );
	assert.match( rows[ 0 ].detail, /the heading "Our story Made by hand" holds "Our story" as a piece of its own \(its own block line, font-size 14px, color #b4552d\)/ );
	assert.deepEqual( handoverProblems( rows, 'heading' ), [] );
} );

test( 'MUST FAIL: each sign alone is a piece: a block line (from the style or the computed display alone), its own size, weight or colour, a worded positioned badge', () => {
	const one = ( style, o, re ) => assert.match( pieces( run( heading( style, o ), LOGIC ) )[ 0 ]?.detail ?? '', re );
	one( 'display:block', {}, /\(its own block line\)/ );
	one( '', { span: { display: 'block' } }, /\(its own block line\)/ );
	one( 'font-size:14px', { trailing: true }, /\(font-size 14px\)/ );
	one( 'font-weight:600', { trailing: true }, /\(font-weight 600\)/ );
	one( 'color:#b4552d', { trailing: true }, /\(color #b4552d\)/ );
	one( 'position:absolute', { span: { display: 'block' } }, /\(its own block line\)/ );
} );

// R084: a leading inline child in a type of its own (the coloured section number of "01 Trade accounts") is a block of its own beside the heading, whose words are then only its own.
const split = ( r ) => ( { heading: find( r.skeleton, ( x ) => 'sgs/heading' === x.name )[ 0 ], lead: find( r.skeleton, ( x ) => 'sgs/text' === x.name )[ 0 ] } );
test( 'MUST FAIL: a leading inline child in its own size, weight or colour is a block of its own beside the heading, with no handover row', () => {
	for ( const [ style, what ] of [ [ 'font-size:14px', 'size' ], [ 'font-weight:300', 'weight' ], [ 'color:#b4552d', 'colour' ], [ 'font-size:14px;color:#0a7ea8;margin-right:12px', 'size, colour and gap' ] ] ) {
		const r = run( heading( style ), LOGIC );
		const { heading: h, lead } = split( r );
		assert.equal( h?.attributes.content, 'Made by hand', `${ what }: the heading holds only its own words` );
		assert.equal( lead?.attributes.text, 'Our story', `${ what }: the number is a text block of its own` );
		assert.deepEqual( pieces( r ), [], `${ what }: nothing is lost, so nothing is handed over` );
		assert.equal( row( r, 'Root/4#0' ).block, 'sgs/text', `${ what }: the span is not absorbed into the heading` );
	}
} );

test( 'MUST FAIL: a client decision naming sgs/heading for the heading builds the same row, number block and heading as no decision', () => {
	const shape = ( r ) => JSON.stringify( find( r.skeleton, () => true ).map( ( n ) => [ n.name, n.attributes, ( n.handover || [] ).length ] ) );
	const decision = { surfaces: { fixture: { [ H2 ]: { block: 'sgs/heading', signature: 'h2|Made by hand', reason: 'restates the heading block' } } } };
	assert.equal( shape( run( heading( 'font-size:14px;color:#0a7ea8' ), LOGIC, { clientDecisions: decision } ) ), shape( run( heading( 'font-size:14px;color:#0a7ea8' ), LOGIC ) ) );
} );

test( 'negative control: a leading child that is bold among lighter words (a format), one in the heading\'s own type, and a trailing one stay words of the heading', () => {
	const kept = ( r ) => 'Made by hand' !== split( r ).heading?.attributes.content || ! split( r ).lead;
	assert.equal( split( run( heading( 'font-weight:700' ), LOGIC ) ).lead, undefined, 'a bold child carries as the bold format' );
	assert.equal( split( run( heading( 'font-size:40px;color:#222' ), LOGIC ) ).lead, undefined, 'the heading\'s own type' );
	assert.equal( split( run( heading( 'font-size:14px', { trailing: true } ), LOGIC ) ).lead, undefined, 'a trailing child is a handover row, not a block' );
	assert.equal( kept( run( heading( 'font-size:14px', { trailing: true } ), LOGIC ) ), true );
} );

test( 'negative control: a word in the type of the heading or inheriting it, a decoration and a wordless positioned layer are no pieces', () => {
	assert.deepEqual( pieces( run( heading( 'font-size:40px;color:#222' ), LOGIC ) ), [], 'the same size and colour' );
	assert.deepEqual( pieces( run( heading( 'color:inherit;font-weight:inherit' ), LOGIC ) ), [], 'inherited type' );
	assert.deepEqual( pieces( run( heading( 'text-decoration:underline' ), LOGIC ) ), [], 'a decoration' );
	assert.deepEqual( pieces( run( heading( 'position:absolute;display:block;font-size:14px', { span: { words: '' } } ), LOGIC ) ), [], 'a wordless positioned layer is drawing' );
} );

// The writer's rich text for the heading, called as the proposal calls it for an inline heading.
function richText( root ) {
	const b = build( root );
	const draft = draftRepo( b.html, LOGIC );
	const rec = { schema: '1', client: 'fixture-client', elements: b.recs, surfaces: {}, sources: { files: { 'Root.dc.html': draft.hash } } };
	const m = inventoryModel( b.inventory );
	const { contentAttrs } = makeContent( { m, facts: facts( draft.repo ), view: recordView( rec ), carried: null, surfaceKind: 'page' } );
	return contentAttrs( 'sgs/heading', m.byKey[ H2 ], { inline: true } ).a.content;
}

test( 'MUST FAIL: the rich text keeps a space where a child that renders as its own box meets the next words with no whitespace', () => {
	assert.equal( richText( heading( '', { span: { display: 'block' } } ) ), 'Our story Made by hand' );
	assert.equal( richText( heading( '', { h2: 'display:flex;gap:8px' } ) ), 'Our story Made by hand', 'an item of a heading declared flex' );
	assert.equal( richText( heading( '', { h2display: 'flex' } ) ), 'Our story Made by hand', 'an item of a heading a stylesheet makes flex (the computed display alone)' );
} );

test( 'negative control: an inline child with no whitespace after it joins its words, as the draft renders them', () => {
	const word = N( 'section', {}, [ N( 'div', {}, [ N( 'h2', { words: 'Unable', parts: [ 'Un', 0, 'able' ] }, [ N( 'em', { words: 'believ' } ) ] ) ] ) ] );
	assert.equal( richText( word ), 'Un<em>believ</em>able', 'joined with no space, the italic kept as the body format' );
} );

// The row holding a split heading and its leading piece.
const rowOfSplit = ( r ) => find( r.skeleton, ( x ) => x.innerBlocks?.some( ( k ) => 'sgs/heading' === k.name ) && x.innerBlocks.some( ( k ) => 'sgs/text' === k.name ) )[ 0 ];
test( 'MUST FAIL: the row holding split pieces of one run of words flows as text; a row holding a chip or a button stays a row of boxes', () => {
	const words = rowOfSplit( run( heading( 'font-size:14px;margin-right:12px' ), LOGIC ) );
	const css = words.attributes.sgsCustomCss ?? '';
	assert.match( css, /^&, & > \.sgs-container__inner \{ display: block;/ );
	assert.match( css, /& > \.sgs-container__inner > \* \{ display: inline; \}/ );
	assert.equal( words.attributes.layout ?? words.decided?.layout, undefined, 'the row is not a flex row' );
	const chip = rowOfSplit( run( heading( 'font-size:14px;margin-right:12px;background:#eee;padding:2px 8px', { span: { recordStyle: [ [ 'background-color', '#eee' ], [ 'padding', '2px 8px' ] ] } } ), LOGIC ) );
	assert.equal( chip.attributes.sgsCustomCss, undefined, 'a chip is a box of its own' );
	assert.equal( chip.attributes.layout ?? chip.decided?.layout, 'flex' );
} );

// The page prints a line break between two blocks, which shows as a space the draft does not have.
test( 'MUST FAIL: pieces the draft writes with no space between them get none; a typed space, or a size nobody read, keeps the row\'s own', () => {
	const sized = { 1440: { 'font-size': '20px', 'line-height': '31px' }, 768: { 'font-size': '20px', 'line-height': '31px' }, 375: { 'font-size': '18px', 'line-height': '27.9px' } };
	const cssOf = ( words, resolved ) => rowOfSplit( run( N( 'section', {}, [ N( 'div', {}, [ N( 'h2', { words: 'Trade accounts', parts: [ 0, words ], ...( resolved ? { resolved } : {} ) }, [ N( 'span', { words: '01', style: 'font-size:14px;margin-right:12px' } ) ] ) ] ) ] ), LOGIC ) ).attributes.sgsCustomCss;
	const joined = cssOf( 'Trade accounts', sized );
	assert.match( joined, /^&, & > \.sgs-container__inner \{ display: block; font-size: 0; line-height: 0; \}/ );
	assert.match( joined, /\n:where\(&\) > :not\(\.sgs-container__inner\), :where\(& > \.sgs-container__inner\) > \* \{ font-size: 20px; line-height: 1\.55; \}/, 'a piece that states no size takes the heading\'s, and any setting beats it' );
	assert.match( joined, /max-width: 767[^{]*\{\s*:where\(&\)[^{]*\{ font-size: 18px;/, 'the row keeps no size at a narrower width' );
	assert.match( cssOf( ' Trade accounts', sized ), /^&, & > \.sgs-container__inner \{ display: block; font-size: 20px;/ );
	assert.doesNotMatch( cssOf( 'Trade accounts' ), /font-size: 0/ );
} );
