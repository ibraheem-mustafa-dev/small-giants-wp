// The draft elements a choice flow's nodes read (Spec 48 FR-48-6, rules.choiceFlow.slots; lib/skeleton-choice-flow-refs.mjs):
// every node made from a rendered draft element carries it (draftRef), and the flow's and each question's own pieces are
// draftSlots at the calibrated slot of the setting the rule names. Tests marked MUST FAIL fail on the writer that linked only
// the question containers; each carries its negative control.
import test from 'node:test';
import assert from 'node:assert/strict';
import { attrsFor } from '../lib/db.mjs';
import { pieceSlots } from '../lib/skeleton-choice-flow-refs.mjs';
import { E, R0, R01, FLOW, run, db } from './fixtures/choice-flow-fixture.mjs';

// FLOW with the pieces the flow root reads drawn: an eyebrow in the header, a help toggle beside each option button, Continue
// and Back in the footer beside Add to bag, the summary's help note (its words in one inner box) shown again under the
// questions (its words in one inner box too), and the second question (with its two panels) rendered, its upload panel's field
// a text input.
const RENDER = new Set( [ 26, 27, 28, 29, 34, 35, 36, 38, 39, 40 ] );
const DRAWN = [
	...FLOW.map( ( x ) => ( RENDER.has( x.n ) ? { ...x, rendered: R0 } : [ 31, 32 ].includes( x.n ) ? { ...x, rendered: R01 } : x ) ).map( ( x ) => ( 40 === x.n ? { ...x, attrs: { type: 'text' } } : [ 8, 9 ].includes( x.n ) ? { ...x, parent: 59 } : x ) ),
	E( 52, 'span', 2, { text: [ 'Step one' ], rendered: R0 } ),
	E( 53, 'button', 18, { words: '?', click: 'o.help', rendered: R01 } ),
	E( 54, 'button', 41, { words: 'Continue', click: 'goNext', rendered: R0 } ),
	E( 55, 'button', 41, { words: 'Back', click: 'goBack', rendered: R0 } ),
	E( 56, 'a', 10, { attrs: { href: 'https://example.com/help' }, rendered: R0 } ),
	E( 57, 'span', 56, { rendered: R0 } ),
	E( 58, 'span', 57, { words: 'Need a hand?', rendered: R0 } ),
	E( 60, 'span', 57, { words: 'Message us any time.', rendered: R0 } ),
	E( 59, 'span', 7, { rendered: R0 } ),
	E( 61, 'span', 56, { rendered: R0 } ),
	E( 62, 'img', 61, { rendered: R0 } ),
];
const SLOT = ( s ) => ( { slot: s, slots: [ s ] } );
const INPUT = '.sgs-form__inner > .sgs-form-field:nth-of-type(2) > .sgs-form-field__input';
const CAL = {
	'sgs/choice-flow': { headerLogoHeight: SLOT( '.logo' ), headerEyebrowColour: SLOT( '.eyebrow' ), backColourBackground: SLOT( '.back' ), flexWrap: SLOT( '.actions' ), stageColour: SLOT( '.stage' ), summaryNoteColour: SLOT( '.note' ), stageNoteBorderColour: SLOT( '.copy' ), stageNoteIconColour: SLOT( '.icon' ), infoToggleColour: SLOT( '.help' ) },
	'sgs/choice-flow-question': { questionFontWeight: SLOT( '.title' ), introWidth: SLOT( '.intro' ), optionDescriptionFontSize: SLOT( '.desc' ) },
	'sgs/form': Object.fromEntries( attrsFor( db, 'sgs/form' ).filter( ( r ) => 'field-input' === r.css_element ).map( ( r ) => [ r.attr_name, SLOT( INPUT ) ] ) ),
};
const calKeys = ( b ) => ( 'sgs/form-field-text' === b ? [ '.sgs-form-field__input' ] : [] );
const tpl = ( n, c = 0 ) => ( { tpl: `Root/${ n }#${ c }` } );

test( 'MUST FAIL: the flow root reads its own pieces and each question its heading, intro and first option description', () => {
	const { skeleton, proposal, problems } = run( DRAWN, { calSettings: ( b ) => CAL[ b ] || {}, calKeys } );
	assert.deepEqual( problems, [] );
	const [ flow ] = skeleton;
	assert.deepEqual( flow.draftRef, tpl( 1 ) );
	assert.deepEqual( flow.draftSlots, { '.logo': tpl( 3 ), '.eyebrow': tpl( 52 ), '.back': tpl( 55 ), '.actions': tpl( 41 ), '.stage': tpl( 5 ), '.note': tpl( 7 ), '.copy': tpl( 56 ), '.help': tpl( 53 ), '.sgs-choice-flow__skip': tpl( 42 ) } );
	assert.equal( flow.draftSlots[ '.icon' ], undefined, 'the drawing outside the stage note is not its icon' );
	assert.deepEqual( proposal.rows.find( ( r ) => 'Root/1#0' === r.key ).slots, flow.draftSlots, 'the root row lists the slots the node carries' );
	const [ s1, s2, s3, s4 ] = flow.innerBlocks;
	assert.deepEqual( s1.innerBlocks[ 0 ].draftSlots, { '.title': tpl( 14 ), '.intro': tpl( 15 ), '.desc': tpl( 22 ) } );
	assert.deepEqual( s2.innerBlocks[ 0 ].draftRef, tpl( 26 ), 'a rendered later question reads its container' );
	assert.deepEqual( s2.innerBlocks[ 0 ].draftSlots, { '.title': tpl( 28 ) } );
	// The draft draws a question's step and its question as one element, which the question takes: one element, one node.
	assert.equal( s1.draftRef, undefined );
	assert.equal( s2.draftRef, undefined );
	// A panel's step reads the panel's own element; its field reads its control, also the field's input part.
	assert.deepEqual( s3.draftRef, tpl( 34 ) );
	assert.deepEqual( s4.draftRef, tpl( 38 ) );
	const field = s4.innerBlocks[ 0 ];
	assert.equal( field.name, 'sgs/form-field-text' );
	assert.deepEqual( [ field.draftRef, field.draftSlots ], [ tpl( 40 ), { '.sgs-form-field__input': tpl( 40 ) } ] );
	assert.equal( s3.innerBlocks[ 0 ].draftRef, undefined, 'a panel\'s result shares the panel\'s element, which its step takes' );
	assert.ok( [ flow, ...flow.innerBlocks ].every( ( n ) => ! n.draftFingerprint || n.draftRef ), 'a fingerprint goes only with a draftRef' );
} );

test( 'MUST FAIL: a piece whose setting the calibration lacks gets no slot and a note; an unrendered step reads nothing', () => {
	const cal = { ...CAL, 'sgs/choice-flow': { ...CAL[ 'sgs/choice-flow' ], flexWrap: undefined } };
	const r = run( DRAWN, { calSettings: ( b ) => cal[ b ] || {}, calKeys } );
	assert.equal( r.skeleton[ 0 ].draftSlots[ '.actions' ], undefined );
	assert.ok( r.proposal.rows.find( ( x ) => 'Root/1#0' === x.key ).slotNotes.some( ( n ) => /no slot for flexWrap.*actions \(Root\/41#0\)/.test( n ) ) );
	// Control: FLOW as drawn shows only the first question, so the later steps, their fields and results read nothing.
	const plain = run( FLOW, { calSettings: ( b ) => CAL[ b ] || {}, calKeys } ).skeleton[ 0 ];
	assert.deepEqual( plain.innerBlocks.slice( 1 ).flatMap( ( s ) => [ s, ...s.innerBlocks ] ).filter( ( n ) => undefined !== n.draftRef ), [] );
	assert.deepEqual( Object.keys( plain.draftSlots ), [ '.logo', '.stage', '.note', '.sgs-choice-flow__skip' ], 'no eyebrow, Back, Continue box or help toggle in FLOW' );
	// Control: with no calibration at all no slot is given, and the containers still read.
	const bare = run( DRAWN ).skeleton[ 0 ];
	assert.deepEqual( bare.draftSlots, { '.sgs-choice-flow__skip': tpl( 42 ) }, 'the words around skip need no calibration' );
	assert.deepEqual( bare.innerBlocks[ 0 ].innerBlocks[ 0 ].draftRef, tpl( 12 ) );
} );

// MUST FAIL without the `stage` piece (lib/skeleton-choice-flow-refs.mjs::flowPieces, rules.choiceFlow.slots.flow.stage): the
// lens flow's summary panel kept the block's transparent ground because no finder named the draft's aside, so stageColour was
// never read (EC-LF-07).
test( 'MUST FAIL: the flow root reads its summary panel, the draft aside, at the slot of the stage colour', () => {
	const flow = run( DRAWN, { calSettings: ( b ) => CAL[ b ] || {}, calKeys } ).skeleton[ 0 ];
	assert.deepEqual( flow.draftSlots[ '.stage' ], tpl( 5 ) );
	// Control: a flow whose summary is not an aside has no panel to read.
	const noAside = run( DRAWN.map( ( x ) => ( 5 === x.n ? { ...x, tag: 'div', realTag: 'div' } : x ) ), { calSettings: ( b ) => CAL[ b ] || {}, calKeys } ).skeleton[ 0 ];
	assert.equal( noAside.draftSlots?.[ '.stage' ], undefined );
	// Control: a calibration with no slot for stageColour names the panel in a note instead.
	const cal = { ...CAL, 'sgs/choice-flow': { ...CAL[ 'sgs/choice-flow' ], stageColour: undefined } };
	const r = run( DRAWN, { calSettings: ( b ) => cal[ b ] || {}, calKeys } );
	assert.equal( r.skeleton[ 0 ].draftSlots[ '.stage' ], undefined );
	assert.ok( r.proposal.rows.find( ( x ) => 'Root/1#0' === x.key ).slotNotes.some( ( n ) => /no slot for stageColour.*stage \(Root\/5#0\)/.test( n ) ) );
} );

// MUST FAIL without the `noteIcon` piece: the icon's disc kept the block's own ground because no finder named it (EC-LF-03).
test( 'MUST FAIL: the flow root reads its stage note icon, the box around the drawing in the note', () => {
	const inNote = [ ...DRAWN, E( 63, 'span', 7, { rendered: R0 } ), E( 64, 'img', 63, { rendered: R0 } ) ];
	const flow = run( inNote, { calSettings: ( b ) => CAL[ b ] || {}, calKeys } ).skeleton[ 0 ];
	assert.deepEqual( flow.draftSlots[ '.icon' ], tpl( 63 ) );
	// Control: a box that also holds the note's words is not the disc, so the drawing itself is read.
	const bare = run( [ ...DRAWN, E( 64, 'img', 59, { rendered: R0 } ), E( 65, 'span', 59, { words: 'Ask us', rendered: R0 } ) ], { calSettings: ( b ) => CAL[ b ] || {}, calKeys } ).skeleton[ 0 ];
	assert.deepEqual( bare.draftSlots[ '.icon' ], tpl( 64 ) );
} );

// MUST FAIL without the `lines` piece: the rule above the running lines kept the block's border colour because no finder
// named the box that draws them, so summaryDividerColour was never read.
test( 'MUST FAIL: the flow root reads the box drawing the summary lines, at the divider colour\'s slot', () => {
	const cal = { ...CAL, 'sgs/choice-flow': { ...CAL[ 'sgs/choice-flow' ], summaryDividerColour: SLOT( '.lines' ) } };
	const loop = [ E( 70, 'div', 5, { rendered: R0 } ), E( 71, 'sc-for', 70, { items: 2, as: 'r' } ), E( 72, 'div', 71, { rendered: R0 } ), E( 73, 'span', 72, { multi: [ [ 'r.k', 'Frame' ], [ 'r.v', '£80' ] ], words: '{{ r.k }} {{ r.v }}', rendered: R0 } ) ];
	const flow = run( [ ...DRAWN, ...loop ], { calSettings: ( b ) => cal[ b ] || {}, calKeys } ).skeleton[ 0 ];
	assert.deepEqual( flow.draftSlots[ '.lines' ], tpl( 70 ) );
	// Control: a summary that lists no lines has no rule to read.
	const bare = run( DRAWN, { calSettings: ( b ) => cal[ b ] || {}, calKeys } ).skeleton[ 0 ];
	assert.equal( bare.draftSlots[ '.lines' ], undefined );
} );

// MUST FAIL without rules.choiceFlow.ink: the words around the skip button and the summary's line of two picks were linked to
// no element, so their draft colours were never read.
test( 'MUST FAIL: the flow root reads the boxes of words no calibrated element stands for, by their classes', () => {
	const drawn = [
		...DRAWN,
		E( 66, 'div', 5, { words: '{{ frame.name }} · Size {{ size }}', rendered: R0 } ),
		E( 70, 'div', 5, { rendered: R0 } ), E( 71, 'sc-for', 70, { items: 2, as: 'r' } ),
		E( 72, 'div', 71, { rendered: R0 } ), E( 73, 'span', 72, { multi: [ [ 'r.k', 'Frame' ], [ 'r.v', '£80' ] ], words: '{{ r.k }} {{ r.v }}', rendered: R0 } ),
	];
	const { draftSlots } = run( drawn, { calSettings: ( b ) => CAL[ b ] || {}, calKeys } ).skeleton[ 0 ];
	assert.deepEqual( draftSlots[ '.sgs-choice-flow__skip' ], tpl( 42 ) );
	assert.deepEqual( draftSlots[ '.sgs-choice-flow__summary-meta' ], tpl( 66 ) );
	// A piece whose map entry is a class takes that class as its slot, whatever the calibration holds.
	assert.deepEqual( pieceSlots( { roles: { mutedLine: 'k' }, map: { mutedLine: '.a li.is-pending' }, at: () => ( { key: 'k' } ), finder: () => 'f' } ).slots, { '.a li.is-pending': 'f' } );
} );

// MUST FAIL without the `add` and `next` pieces: the flow's buttons were linked to no element, so their padding and type
// settings were never read and each kept the preset's box.
test( 'MUST FAIL: the flow root reads its Continue and add-to-bag buttons at the slots of their settings', () => {
	const cal = { ...CAL, 'sgs/choice-flow': { ...CAL[ 'sgs/choice-flow' ], addToBasketPadding: SLOT( '.add' ), continuePadding: SLOT( '.next' ) } };
	const flow = run( DRAWN, { calSettings: ( b ) => cal[ b ] || {}, calKeys } ).skeleton[ 0 ];
	assert.deepEqual( flow.draftSlots[ '.next' ], tpl( 54 ) );
	const add = DRAWN.find( ( x ) => /Add to (bag|basket)/i.test( String( x.words ?? '' ) ) );
	assert.ok( add, 'the fixture draws an add button' );
	assert.deepEqual( flow.draftSlots[ '.add' ], tpl( add.parent ), 'the button, not the span holding its words' );
	// Control: a flow that draws no Continue button links none.
	const bare = run( DRAWN.filter( ( x ) => 54 !== x.n ), { calSettings: ( b ) => cal[ b ] || {}, calKeys } ).skeleton[ 0 ];
	assert.equal( bare.draftSlots[ '.next' ], undefined );
} );

// MUST FAIL without the `answeredLine` piece: the line of a choice already answered, with nothing to charge, is drawn only by
// a later screen, so no element was named for it and it kept the block's muted colour.
test( 'MUST FAIL: the flow root reads the line a later screen adds with no price', () => {
	const drawn = [
		...DRAWN,
		E( 70, 'div', 5, { rendered: R0 } ), E( 71, 'sc-for', 70, { items: 2, as: 'r' } ),
		E( 72, 'div', 71, { rendered: R01 } ),
		E( 73, 'span', 72, { text: [ 'Frame', 'Lenses' ], path: 'r.k', rendered: R01 } ),
		E( 74, 'span', 72, { text: [ '£80', 'not chosen yet' ], path: 'r.v', rendered: R01 } ),
	];
	const state = { component: 'Root', keys: { step: 3 } };
	// Rows a later screen adds: a priced one, the pending one again, then the answered one with no price.
	const later = ( rows ) => ( inventory ) => {
		const row = ( n ) => inventory.elements.find( ( e ) => `Root/${ n }#0` === e.key );
		inventory.revealed = rows.flatMap( ( [ k, v ], i ) => {
			const c = i + 2;
			const copy = ( n, words, parentKey ) => ( { ...row( n ), reveal: state, key: `Root/${ n }#${ c }`, parentKey, words, allText: words, srcOwnText: words } );
			return [ copy( 72, '', row( 72 ).parentKey ), copy( 73, k, `Root/72#${ c }` ), copy( 74, v, `Root/72#${ c }` ) ];
		} );
	};
	const slot = '.sgs-choice-flow__summary-lines li.is-muted:not(.is-pending)';
	const read = ( rows ) => run( drawn, { calSettings: ( b ) => CAL[ b ] || {}, calKeys, look: later( rows ) } ).skeleton[ 0 ];
	const flow = read( [ [ 'Finish', 'included' ], [ 'Lenses', 'not chosen yet' ], [ 'Prescription', 'Sending it later' ] ] );
	assert.deepEqual( flow.draftSlots[ slot ], tpl( 72, 4 ) );
	// Control: a later screen that adds only priced rows and the pending one has no such line.
	assert.equal( read( [ [ 'Finish', 'included' ], [ 'Lenses', 'not chosen yet' ] ] ).draftSlots[ slot ], undefined );
} );
