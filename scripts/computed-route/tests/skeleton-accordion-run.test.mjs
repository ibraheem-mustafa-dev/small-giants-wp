// An accordion made from a run of items whose parent holds other content has no wrapper element of its own (lib/skeleton-write-units.mjs::buildAccordion),
// and it was built from the multiple-open and open-item settings alone: no category lines, no toggle icon and no draft element,
// so Fill read nothing for it and the page showed plain rows with chevrons where the draft has topic lines, a plus in a ring and an
// open row that is painted (Help's question list, 2026-11-19). It now carries the settings an accordion with a wrapper carries
// and reads its look at the box the items sit in (its parent) and at the items' parts, unless that parent paints or pads itself
// (a container's own look, never read twice). Pure functions only: no command is spawned and no site is contacted.
// Mutation list: tests/skeleton-accordion-run.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { N, run, row, find } from './fixtures/skeleton-widgets/build.mjs';
import { doubleClaims } from '../lib/skeleton-double-claims.mjs';
import { cleanTree, skeletonProblems } from '../lib/fill-skeleton.mjs';

const LOGIC = `class Component {
	state = { faq: 0 };
	renderVals() {
		const S = this.state;
		return { faqs: [ [ 'Ordering', 'When will it arrive?', 'In three days.' ], [ 'Allergens', 'What is in them?', 'Oats and milk.' ], [ 'Gifts', 'Can I send one?', 'Yes, with a note.' ] ].map( ( [ c, q, a ], i ) => ( { cat: c, q, a, open: S.faq === i, toggle: () => this.setState( { faq: S.faq === i ? -1 : i } ) } ) ) };
	}
}`;
const ring = N( 'span', { attrs: { 'aria-hidden': 'true' }, box: [ 36, 36 ], words: '+', style: ( c ) => `width:36px;height:36px;transform:rotate(${ 0 === c ? 45 : 0 }deg)` } );
const unitWith = ( answer = {} ) => N( 'div', { loop: { list: 'faqs', as: 'f', copies: 3 } }, [
	N( 'button', { click: 'f.toggle' }, [
		N( 'span', { style: 'font-size:12px', words: ( c ) => [ 'Ordering', 'Allergens', 'Gifts' ][ c ], text: 'f.cat' } ),
		N( 'span', { style: 'font-size:19px', words: ( c ) => [ 'When will it arrive?', 'What is in them?', 'Can I send one?' ][ c ], text: 'f.q' } ),
		ring,
	] ),
	N( 'p', { ifOn: '{{ f.open }}', shownIn: [ 0 ], words: ( c ) => [ 'In three days.', 'Oats and milk.', 'Yes, with a note.' ][ c ], text: 'f.a', ...answer } ),
] );
// The list's parent also holds a count line (so the items are a run, not a wrapper's whole content).
const page = ( recordStyle = [], answer = {} ) => N( 'section', {}, [ N( 'div', { style: 'display:flex;flex-direction:column;gap:12px', recordStyle }, [ N( 'div', { words: '3 answers' } ), unitWith( answer ) ] ) ] );
const accordion = ( r ) => find( r.skeleton, ( x ) => 'sgs/accordion' === x.name )[ 0 ];
const ONE = '.c:nth-of-type(1)';
const TWO = '.c:nth-of-type(2)';
const cal = { headerFontWeight: { slot: `${ TWO } > .h` }, itemBackgroundOpen: { slot: ONE, slots: [ ONE ] }, itemShadow: { slot: ONE, slots: [ ONE, TWO ] }, headerPadding: { slot: `${ ONE } > .h`, slots: [ `${ ONE } > .h`, `${ TWO } > .h` ] } };
const calSettings = ( slug ) => ( 'sgs/accordion' === slug ? cal : {} );

test( 'MUST FAIL: an accordion with no wrapper element carries the category-line and toggle-icon settings its units give', () => {
	const acc = accordion( run( page(), LOGIC ) );
	assert.equal( acc.attributes.categoryEyebrowAlways, true, 'the units print a category line' );
	assert.equal( acc.attributes.openIcon, 'plus', 'the typed plus is the toggle icon' );
	assert.equal( acc.attributes.closeIcon, 'x', 'a plus turned 45 degrees is a cross' );
} );

test( 'MUST FAIL: an accordion with no wrapper element reads the box the items sit in and the items\' parts', () => {
	const r = run( page(), LOGIC, { calSettings } );
	const acc = accordion( r );
	assert.equal( acc.draftRef.tpl, 'Root/2#0', 'the parent is the accordion\'s draft element' );
	assert.deepEqual( acc.draftSlots[ ONE ], { tpl: 'Root/4#0' }, 'the closed unit\'s row is read at the calibrated path' );
	assert.deepEqual( acc.draftSlots[ `${ TWO } > .h` ], { tpl: 'Root/5#1' }, 'the header of the closed unit is read too' );
	const parent = find( r.skeleton, ( x ) => ( x.innerBlocks || [] ).some( ( k ) => 'sgs/accordion' === k.name ) )[ 0 ];
	assert.deepEqual( parent.innerBlocks.map( ( x ) => x.name ), [ 'sgs/text', 'sgs/accordion' ], 'the parent keeps its block and the count line' );
	assert.equal( parent.draftRef, undefined, 'the container made from the parent reads nothing of the box: the accordion owns it' );
	assert.equal( r.problems.filter( ( p ) => /read by two blocks/.test( p ) ).length, 0, 'one draft element is read by one block' );
	assert.match( row( r, 'Root/4#0' ).unitNote, /read at their parent Root\/2#0/ );
} );

test( 'negative control: a parent that paints itself is the container\'s own look, so the accordion keeps its settings and reads its items\' parts, never that box', () => {
	const r = run( page( [ [ 'background-color', '#ffffff' ], [ 'border-top-width', '2px' ], [ 'border-top-style', 'solid' ] ] ), LOGIC, { calSettings } );
	const acc = accordion( r );
	assert.equal( acc.draftRef, undefined, 'no draft element: the parent\'s paint is read once, by the container' );
	assert.equal( acc.draftSlotsOnly, true );
	assert.ok( Object.values( acc.draftSlots ).length && Object.values( acc.draftSlots ).every( ( f ) => 'Root/2#0' !== f.tpl ), JSON.stringify( acc.draftSlots ) );
	assert.equal( find( r.skeleton, ( x ) => ( x.innerBlocks || [] ).some( ( k ) => 'sgs/accordion' === k.name ) )[ 0 ].draftRef?.tpl, 'Root/2#0', 'the container keeps reading the box it paints' );
	assert.equal( acc.attributes.categoryEyebrowAlways, true, 'the settings stay' );
	assert.match( row( r, 'Root/4#0' ).unitNote, /paints or pads itself/ );
} );

test( 'negative control: a padded parent is not read either', () => {
	const acc = accordion( run( page( [ [ 'padding-top', '24px' ], [ 'padding-left', '24px' ] ] ), LOGIC, { calSettings } ) );
	assert.equal( acc.draftRef, undefined );
	assert.equal( acc.attributes.openIcon, 'plus' );
} );

test( 'negative control: an accordion with a wrapper of its own is unchanged: the wrapper is its draft element', () => {
	const only = N( 'section', {}, [ N( 'div', { style: 'display:flex;flex-direction:column' }, [ unitWith() ] ) ] );
	const acc = accordion( run( only, LOGIC, { calSettings } ) );
	assert.equal( acc.draftRef.tpl, 'Root/2#0' );
	assert.equal( acc.attributes.categoryEyebrowAlways, true );
} );

// ---- a parent that caps its width (a width wrapper of the count line and the items alike) ----
const CAP = [ [ 'max-width', '900px' ], [ 'margin-left', 'auto' ], [ 'margin-right', 'auto' ] ];
const claimsOf = ( r, tpl ) => find( r.skeleton, ( x ) => x.draftRef?.tpl === tpl );

test( 'MUST FAIL: a parent that caps its width keeps the cap on a block that holds the count line too: the container reads the box beside the accordion (a wrapper of several children)', () => {
	const r = run( page( CAP ), LOGIC, { calSettings } );
	const parent = find( r.skeleton, ( x ) => ( x.innerBlocks || [] ).some( ( k ) => 'sgs/accordion' === k.name ) )[ 0 ];
	assert.deepEqual( parent.innerBlocks.map( ( x ) => x.name ), [ 'sgs/text', 'sgs/accordion' ], 'the count line stays beside the accordion' );
	assert.equal( parent.draftRef?.tpl, 'Root/2#0', 'the container holds the count line and the accordion, so it reads the capped box' );
	assert.equal( parent.draftSharedBox, true );
	assert.equal( parent.draftFingerprint?.tag, 'div', 'the container keeps the element\'s fingerprint with its reference' );
	assert.equal( accordion( r ).draftRef.tpl, 'Root/2#0', 'the accordion still reads the box (the gap between its items) and the items\' parts' );
	assert.deepEqual( accordion( r ).draftSlots[ ONE ], { tpl: 'Root/4#0' } );
	assert.equal( claimsOf( r, 'Root/2#0' ).length, 2 );
	assert.equal( r.problems.filter( ( p ) => /read by two blocks/.test( p ) ).length, 0, 'the pair is sanctioned: one element, a container and the block it holds' );
} );

test( 'negative control: a parent with no width cap is read by the accordion alone, as before', () => {
	[ [], [ [ 'max-width', 'none' ] ], [ [ 'width', '100%' ] ], [ [ 'max-width', 'auto' ] ] ].forEach( ( rs ) => {
		const r = run( page( rs ), LOGIC, { calSettings } );
		const parent = find( r.skeleton, ( x ) => ( x.innerBlocks || [] ).some( ( k ) => 'sgs/accordion' === k.name ) )[ 0 ];
		assert.equal( parent.draftRef, undefined, JSON.stringify( rs ) );
		assert.equal( parent.draftSharedBox, undefined );
		assert.equal( claimsOf( r, 'Root/2#0' ).length, 1 );
	} );
} );

test( 'negative control: a capped parent that paints itself stays the container\'s alone and the accordion reads no box', () => {
	const r = run( page( [ ...CAP, [ 'background-color', '#ffffff' ], [ 'border-top-width', '2px' ], [ 'border-top-style', 'solid' ] ] ), LOGIC, { calSettings } );
	assert.equal( accordion( r ).draftRef, undefined );
	assert.equal( find( r.skeleton, ( x ) => ( x.innerBlocks || [] ).some( ( k ) => 'sgs/accordion' === k.name ) )[ 0 ].draftSharedBox, undefined );
} );

test( 'negative control: two different blocks reading one element with no shared-box mark are still one problem', () => {
	const r = run( page( CAP ), LOGIC, { calSettings } );
	const tree = structuredClone( r.skeleton );
	const host = find( tree, ( x ) => x.draftSharedBox )[ 0 ];
	delete host.draftSharedBox;
	assert.equal( doubleClaims( tree, { sanctioned: ( h ) => true === h.draftSharedBox } ).length, 1 );
} );

test( 'MUST FAIL: a declared width (not only a max-width) caps the box too', () => {
	const r = run( page( [ [ 'width', '900px' ] ] ), LOGIC, { calSettings } );
	assert.equal( claimsOf( r, 'Root/2#0' ).length, 2 );
} );

test( 'MUST FAIL: the shared-box mark is a draft key: the tree Fill writes to the site does not carry it, and the mark needs a draftRef', () => {
	const r = run( page( CAP ), LOGIC, { calSettings } );
	assert.equal( JSON.stringify( cleanTree( r.skeleton ) ).includes( 'draftSharedBox' ), false );
	assert.deepEqual( skeletonProblems( [ { name: 'sgs/container', draftSharedBox: true, innerBlocks: [] } ] ).filter( ( p ) => /draftSharedBox/.test( p ) ).length, 1, 'a mark with no draftRef is a problem' );
	assert.equal( skeletonProblems( r.skeleton ).filter( ( p ) => /draftSharedBox/.test( p ) ).length, 0 );
} );

test( 'MUST FAIL: an answer the draft mounts with no motion of its own appears at once, so the slide takes 1ms', () => {
	assert.equal( accordion( run( page(), LOGIC ) ).decided.panelDuration, 1 );
} );

test( 'negative control: an answer that carries an animation keeps the block\'s own slide', () => {
	const acc = accordion( run( page( [], { recordStyle: [ [ 'animation-name', 'fade' ], [ 'animation-duration', '.3s' ] ] } ), LOGIC ) );
	assert.ok( acc, 'the unit still makes an accordion' );
	assert.equal( { ...acc.attributes, ...acc.decided }.panelDuration, undefined );
} );
