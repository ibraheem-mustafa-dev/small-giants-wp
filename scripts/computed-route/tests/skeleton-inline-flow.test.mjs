// Which inline children are part of their parent's text (Spec 48 FR-48-97, decisions structural.inlineText.pieces,
// lib/skeleton-inline-flow.mjs): a worded child only when it flows in the line at every width, is no painted pill and is no
// click control. Any other is a block of its own and the words round it are text children in the draft's order
// (lib/skeleton-write-content.mjs::wordRuns). The tag alone decided it before, so a star in a flex row, a count pill and a
// "Open chat" control were flattened into the sentence. Pure functions and a temporary folder only.
// Mutation list: tests/skeleton-inline-flow.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { inventoryModel } from '../lib/skeleton-model.mjs';
import { recordView } from '../lib/skeleton-record.mjs';
import { makeContent } from '../lib/skeleton-write-content.mjs';
import { makeInlineFlow } from '../lib/skeleton-inline-flow.mjs';
import { N, run, row, find, build, draftRepo, facts, db } from './fixtures/skeleton-widgets/build.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';

const LOGIC = 'class Component { renderVals() { return {}; } }';
const page = ( ...els ) => N( 'section', {}, [ N( 'div', {}, els ) ] );
const EL = 'Root/3#0';
const PILL = { style: 'padding:2px 8px;background:#f9cf6e', recordStyle: [ [ 'padding', '2px 8px' ], [ 'background', '#f9cf6e' ] ] };
const at = ( r, key ) => find( r.skeleton, ( n ) => n.draftRef?.tpl === key );
const kidsOf = ( n ) => n.innerBlocks.map( ( k ) => [ k.name, k.attributes.text ?? k.attributes.content ?? k.attributes.label ] );

test( 'MUST FAIL: an item of a flex row is a block of its own and the words beside it keep their place', () => {
	const r = run( page( N( 'div', { style: 'display:flex;gap:8px', words: 'up late feeding?', parts: [ 0, 'up late feeding?' ] }, [ N( 'span', { words: '✦', display: 'block', style: 'color:#f9cf6e' } ) ] ) ), LOGIC );
	const [ box ] = at( r, EL );
	assert.equal( box.name, 'sgs/container', 'MUST FAIL: the row is a wrapper, not one text' );
	assert.equal( box.attributes.layout, 'flex' );
	assert.equal( box.decided, undefined, 'the draft\'s own row is read, never replaced' );
	assert.deepEqual( kidsOf( box ), [ [ 'sgs/text', '✦' ], [ 'sgs/text', 'up late feeding?' ] ] );
	assert.equal( box.innerBlocks[ 1 ].draftRef, undefined, 'the words take their type from the wrapper, which reads the element' );
	assert.match( row( r, EL ).rowNote, /its own words are one sgs\/text inside it/ );
} );

test( 'MUST FAIL: words on both sides of a pill are two texts in the draft\'s order, in one line as the draft sets them', () => {
	const r = run( page( N( 'p', { words: 'Only left, hurry up', parts: [ 'Only ', 0, ' left, ', 1, ' up' ] }, [ N( 'span', { words: '3', ...PILL } ), N( 'b', { words: 'hurry' } ) ] ) ), LOGIC );
	const fixed = run( page( N( 'p', { words: 'Only left, up', style: 'font-size:16px', parts: [ 'Only ', 0, ' left, ', 1, ' up' ] }, [ N( 'span', { words: '3', ...PILL } ), N( 'b', { words: 'hurry' } ) ] ) ), LOGIC );
	const [ box ] = at( fixed, EL );
	assert.deepEqual( kidsOf( box ), [ [ 'sgs/text', 'Only' ], [ 'sgs/text', '3' ], [ 'sgs/text', 'left, <strong>hurry</strong> up' ] ], 'MUST FAIL: never merged or reordered' );
	assert.deepEqual( box.decided, { layout: 'flex', alignItems: { desktop: 'baseline' }, gap: { desktop: '4px' } }, 'a word space at the size of the words' );
	assert.equal( box.attributes.layout, 'flex' );
	assert.equal( row( fixed, 'Root/5#0' ).action, 'absorbed', 'the bold word is part of its run' );
	assert.equal( row( fixed, 'Root/5#0' ).into, EL );
	assert.match( row( fixed, EL ).rowNote, /its own words are 2 sgs\/text inside it, in the draft's order/ );
	assert.deepEqual( fixed.problems.filter( ( p ) => /^Root\/3#0/.test( p ) ), [] );
	assert.equal( kidsOf( at( r, EL )[ 0 ] ).filter( ( k ) => 'Only left, hurry up' === k[ 1 ] ).length, 1, 'a source that does not say the rendered words is not read: the rendered words are kept' );
} );

test( 'the line follows the draft: its alignment, a pill set in the middle of the line, and no gap where the words touch it', () => {
	const r = run( page( N( 'p', { words: 'Basket', parts: [ 'Basket', 0 ], recordStyle: [ [ 'text-align', 'center' ] ] }, [ N( 'span', { words: '2', style: `${ PILL.style };vertical-align:middle`, recordStyle: PILL.recordStyle } ) ] ) ), LOGIC );
	assert.deepEqual( at( r, EL )[ 0 ].decided, { layout: 'flex', alignItems: { desktop: 'center' }, justifyContent: { desktop: 'center' } } );
	assert.equal( at( r, EL )[ 0 ].unmapped, undefined );
	const unread = run( page( N( 'p', { words: 'Basket', parts: [ 'Basket ', 0 ] }, [ N( 'span', { words: '2', ...PILL } ) ] ) ), LOGIC );
	assert.match( at( unread, EL )[ 0 ].unmapped[ 0 ].reason, /the row's gap is not set .*font size was not read/, 'a space whose size was not read is listed, never guessed' );
	const under = run( page( N( 'div', { words: 'Create an account', parts: [ 'Create an account', 0 ] }, [ N( 'span', { words: 'Optional.', style: 'display:block' } ) ] ) ), LOGIC );
	assert.equal( at( under, EL )[ 0 ].decided, undefined, 'a line under the words stays under them' );
	assert.deepEqual( kidsOf( at( under, EL )[ 0 ] ), [ [ 'sgs/text', 'Create an account' ], [ 'sgs/text', 'Optional.' ] ] );
} );

test( 'MUST FAIL: a pill beside a heading\'s words is a block of its own and the words stay the heading, read at the heading', () => {
	const r = run( page( N( 'h2', { words: 'Your basket', parts: [ 'Your basket ', 0 ] }, [ N( 'span', { words: '2', ...PILL } ) ] ) ), LOGIC );
	const [ heading, ...more ] = at( r, EL );
	assert.deepEqual( [ heading.name, heading.attributes.content, more.length ], [ 'sgs/heading', 'Your basket', 0 ], 'one block reads the heading' );
	assert.equal( heading.draftFingerprint?.tag ?? 'h2', 'h2' );
	const box = find( r.skeleton, ( n ) => n.innerBlocks.includes( heading ) )[ 0 ];
	assert.deepEqual( kidsOf( box ), [ [ 'sgs/heading', 'Your basket' ], [ 'sgs/text', '2' ] ] );
	assert.deepEqual( [ box.draftRef, box.draftFingerprint ], [ undefined, undefined ] );
	const flex = run( page( N( 'h2', { words: 'Your basket', parts: [ 'Your basket ', 0 ], style: 'display:flex;gap:12px', recordStyle: [ [ 'display', 'flex' ], [ 'gap', '12px' ] ] }, [ N( 'span', { words: '2', display: 'block', ...PILL } ) ] ) ), LOGIC );
	assert.deepEqual( find( flex.skeleton, ( n ) => n.innerBlocks.some( ( k ) => 'sgs/heading' === k.name ) )[ 0 ].decided, { gap: { desktop: '12px' } }, 'a heading that is a row keeps its gap on the wrapper, which reads no element' );
} );

test( 'negative control: a heading with words on both sides of a pill, or a piece on its own line, stays one heading', () => {
	const mid = run( page( N( 'h2', { words: 'Only left', parts: [ 'Only ', 0, ' left' ] }, [ N( 'span', { words: '3', ...PILL } ) ] ) ), LOGIC );
	assert.deepEqual( [ row( mid, EL ).block, row( mid, EL ).attributes.content ], [ 'sgs/heading', 'Only 3 left' ] );
	const eyebrow = run( page( N( 'h2', { words: 'What people say', parts: [ 0, 'What people say' ] }, [ N( 'span', { words: 'Reviews', style: 'display:block' } ) ] ) ), LOGIC );
	assert.deepEqual( [ row( eyebrow, EL ).block, row( eyebrow, EL ).attributes.content ], [ 'sgs/heading', 'Reviews What people say' ] );
} );

test( 'MUST FAIL: a click control inside a sentence is a block of its own', () => {
	const r = run( page( N( 'p', { words: 'Questions?', parts: [ 'Questions? ', 0 ] }, [ N( 'span', { words: 'Open chat', click: 'openChat' } ) ] ) ), LOGIC );
	assert.equal( row( r, EL ).block, 'sgs/container', 'MUST FAIL' );
	assert.ok( row( r, 'Root/4#0' ).block );
	const nested = run( page( N( 'p', { words: 'Questions?', parts: [ 'Questions? ', 0 ] }, [ N( 'em', {}, [ N( 'span', { words: 'Open chat', click: 'openChat' } ) ] ) ] ) ), LOGIC );
	assert.notEqual( row( nested, 'Root/5#0' ).action, 'absorbed', 'however deep it sits' );
} );

test( 'negative control: a link, a word filled with colour, an unpainted inline block and a wordless layer stay in the sentence', () => {
	const one = ( kid ) => row( run( page( N( 'p', { words: 'See and go', parts: [ 'See ', 0, ' and go' ] }, [ kid ] ) ), LOGIC ), EL );
	assert.equal( one( N( 'a', { words: 'help', attrs: { href: 'https://example.org/' }, click: 'track' } ) ).attributes.text, 'See <a href="https://example.org/">help</a> and go' );
	assert.equal( one( N( 'span', { words: 'this', style: 'background:#ff0', recordStyle: [ [ 'background', '#ff0' ], [ 'padding', '0' ] ] } ) ).attributes.text, 'See this and go' );
	assert.equal( one( N( 'span', { words: 'this', display: 'inline-block' } ) ).attributes.text, 'See this and go' );
	assert.equal( one( N( 'span', { display: 'inline-block', ...PILL } ) ).block, 'sgs/text' );
} );

// The flow reading of one element of an inventory.
function flowOf( child, over = {}, siteLink = () => ( { kind: 'none' } ) ) {
	const b = build( page( N( 'p', { words: 'Words' }, [ child ] ) ) );
	Object.assign( b.inventory.elements.find( ( e ) => 'Root/4#0' === e.key ), over );
	const m = inventoryModel( b.inventory );
	return [ makeInlineFlow( { m, view: recordView( { elements: b.recs } ), siteLink, flowDisplays: facts( null ).decisions.structural.inlineText.flowDisplays } ), m.byKey[ 'Root/4#0' ] ];
}
test( 'MUST FAIL: a child that leaves the line at one width only is a piece; a width it does not show at says nothing', () => {
	const [ f, e ] = flowOf( N( 'span', { words: 'x' } ), { displayAt: { 375: 'block', 768: 'inline', 1440: 'inline' } } );
	assert.equal( f.piece( e ), true, 'MUST FAIL' );
	const [ g, h ] = flowOf( N( 'span', { words: 'x' } ), { displayAt: { 375: 'none', 768: 'inline', 1440: 'inline' }, visible: { 375: false, 768: true, 1440: true } } );
	assert.equal( g.piece( h ), false );
} );
test( 'a border alone is a pill; a button is a control; a handler that reaches one page is a link', () => {
	const border = [ 'top', 'right', 'bottom', 'left' ].flatMap( ( s ) => [ [ `border-${ s }-width`, '1px' ], [ `border-${ s }-style`, 'solid' ] ] );
	const is = ( [ f, e ] ) => [ f.pill( e ), f.control( e ) ];
	assert.deepEqual( is( flowOf( N( 'span', { words: 'x', recordStyle: border } ) ) ), [ true, false ] );
	assert.deepEqual( is( flowOf( N( 'button', { words: 'x' } ) ) ), [ false, true ] );
	assert.deepEqual( is( flowOf( N( 'span', { words: 'x', click: 'goHelp' } ), {}, () => ( { kind: 'address', value: '/help/' } ) ) ), [ false, false ] );
	assert.deepEqual( is( flowOf( N( 'a', { words: 'x', attrs: { href: '#' }, click: 'open' } ) ) ), [ false, true ] );
} );
test( 'MUST FAIL: a word whose click goes to a page is a link to it in the sentence', () => {
	const b = build( page( N( 'p', { words: 'See the .', parts: [ 'See the ', 0, '.' ] }, [ N( 'span', { words: 'help page' } ) ] ) ) );
	b.inventory.elements.find( ( e ) => 'Root/4#0' === e.key ).snippet = '<span data-dc-tpl="4" sc-camel-on-click="{{ goHelp }}">help page</span>';
	const draft = draftRepo( b.html, LOGIC );
	const m = inventoryModel( b.inventory );
	const c = makeContent( { m, facts: facts( draft.repo ), view: recordView( { elements: b.recs } ), carried: null, surfaceKind: 'page', siteLink: () => ( { kind: 'address', value: '/help/' } ) } );
	assert.equal( c.contentAttrs( 'sgs/text', m.byKey[ EL ], { inline: true } ).a.text, 'See the <a href="/help/">help page</a>.' );
} );
test( 'MUST FAIL: an element\'s own words never take a child\'s words in with its line breaks', () => {
	const m = ( snippet, words ) => inventoryModel( { elements: [ { key: 'a', parentKey: null, depth: 0, words, snippet, visible: { 1440: true } } ] } );
	const read = ( x ) => x.ownWords( x.byKey.a );
	assert.equal( read( m( '<p>One<br>two</p>', 'One two' ) ), 'One<br>two' );
	assert.equal( read( m( '<p>One<br><b>two</b></p>', 'One' ) ), 'One', 'MUST FAIL' );
} );

// `run`, with the drawn boxes and computed values `edit` gives the built inventory's elements (by key).
const runDrawn = ( root, edit ) => {
	const b = build( root );
	edit( Object.fromEntries( b.inventory.elements.map( ( e ) => [ e.key, e ] ) ) );
	const draft = draftRepo( b.html, LOGIC );
	return proposeSkeleton( { inventory: b.inventory, facts: facts( draft.repo ), surface: 'fixture', surfaceKind: 'page', surfaceName: 'Fixture', motion: new Set(), db, factRecord: { schema: '1', client: 'fixture-client', elements: b.recs, surfaces: {}, sources: { files: { 'Root.dc.html': draft.hash } } }, openers: {}, carried: null } );
};

test( 'MUST FAIL: a pill set in the middle of a heading\'s line takes its drawn offset as its own top margin, in a row aligned to the top', () => {
	const tree = () => page( N( 'h2', { words: 'Your basket', parts: [ 'Your basket ', 0 ] }, [ N( 'span', { words: '2', style: `${ PILL.style };vertical-align:middle`, recordStyle: PILL.recordStyle } ) ] ) );
	const drawn = ( align ) => ( els ) => {
		for ( const [ key, box, resolved ] of [ [ EL, { x: 0, y: 100, w: 600, h: 60 }, { 'line-height': '60px', 'margin-top': '4px', 'font-size': '60px' } ], [ 'Root/4#0', { x: 200, y: 117, w: 40, h: 32 }, { 'vertical-align': align } ] ] ) {
			els[ key ].box = Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, box ] ) );
			els[ key ].resolved = Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, resolved ] ) );
		}
	};
	const rowOf = ( r ) => find( r.skeleton, ( n ) => 'flex' === n.attributes.layout )[ 0 ];
	const set = rowOf( runDrawn( tree(), drawn( 'middle' ) ) );
	const [ heading, pill ] = set.innerBlocks;
	assert.equal( heading.name, 'sgs/heading' );
	assert.deepEqual( set.decided.alignItems, { desktop: 'flex-start' } );
	assert.deepEqual( pill.decided?.margin, { desktop: { top: '21px' } } );
	const onLine = rowOf( runDrawn( tree(), drawn( 'baseline' ) ) );
	assert.deepEqual( [ onLine.decided.alignItems, onLine.innerBlocks[ 1 ].decided ], [ { desktop: 'baseline' }, undefined ], 'a baseline pill is left to the row' );
} );
