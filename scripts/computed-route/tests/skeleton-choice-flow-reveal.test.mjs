// R150 (EC-LF-03): the lens flow was read at its opening step only, so the Back button the draft draws from the second step on had
// no element to read and the block's own Back look stood (20px high, no border: the Skip link's size). The flow's nodes now read
// the element where the inventory found it in a state (`revealed`, lib/skeleton-reveal.mjs): the node carries that state
// (`draftReveal`; `draftSlotReveals` for a piece of the flow root) and Fill sets it before it reads the element. An element the
// opening state renders is read there as it always was. Synthetic inventories and fact records in the readers' shapes
// (tests/fixtures/choice-flow-fixture.mjs); tests marked MUST FAIL fail on the writer that read the opening state only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { E, R0, FLOW, run } from './fixtures/choice-flow-fixture.mjs';
import { servedInventoryOf } from '../lib/skeleton-saved-inventory.mjs';
import { pieceSlots } from '../lib/skeleton-choice-flow-refs.mjs';

const SLOT = ( s ) => ( { slot: s, slots: [ s ] } );
const CAL = { 'sgs/choice-flow': { backColourBackground: SLOT( '.back' ), flexWrap: SLOT( '.actions' ) } };
const tpl = ( n, c = 0 ) => ( { tpl: `Root/${ n }#${ c }` } );
const STEP1 = { component: 'Root', keys: { lens: { open: true, step: 1 } } };
const STEP2 = { component: 'Root', keys: { lens: { open: true, step: 2 } } };

// FLOW with Continue at the opening state and Back drawn by `back` (a copy of the Back element: the states it renders in).
const withBack = ( ...states ) => [
	...FLOW,
	E( 54, 'button', 41, { words: 'Continue', click: 'goNext', rendered: R0 } ),
	...( states.length ? states.map( ( reveal ) => E( 55, 'button', 41, { words: 'Back', click: 'goBack', rendered: R0, reveal } ) ) : [ E( 55, 'button', 41, { words: 'Back', click: 'goBack' } ) ] ),
];
const flowOf = ( list ) => run( list, { calSettings: ( b ) => CAL[ b ] || {} } ).skeleton[ 0 ];

test( 'MUST FAIL: the Back button only the second step draws is read in that step: its slot and the state that shows it', () => {
	const flow = flowOf( withBack( STEP1 ) );
	assert.deepEqual( flow.draftSlots[ '.back' ], tpl( 55 ) );
	assert.deepEqual( flow.draftSlotReveals, { '.back': STEP1 } );
	assert.deepEqual( flow.draftSlots[ '.actions' ], tpl( 41 ), 'a piece the opening state draws is read there, as before' );
	assert.equal( flow.draftSlotReveals[ '.actions' ], undefined );
} );

test( 'negative control: a Back no state ever showed has no slot, and one the opening state draws needs no state', () => {
	const none = flowOf( withBack() );
	assert.equal( none.draftSlots[ '.back' ], undefined );
	assert.equal( none.draftSlotReveals, undefined );
	const drawn = flowOf( [ ...FLOW, E( 54, 'button', 41, { words: 'Continue', click: 'goNext', rendered: R0 } ), E( 55, 'button', 41, { words: 'Back', click: 'goBack', rendered: R0 } ) ] );
	assert.deepEqual( drawn.draftSlots[ '.back' ], tpl( 55 ) );
	assert.equal( drawn.draftSlotReveals, undefined );
} );

test( 'the first state the inventory read the Back in is the one it is read in', () => {
	const flow = flowOf( withBack( STEP1, STEP2 ) );
	assert.deepEqual( flow.draftSlotReveals, { '.back': STEP1 } );
} );

test( 'a Back the opening state draws is never read in a state, whatever states also show it', () => {
	const list = [ ...FLOW, E( 54, 'button', 41, { words: 'Continue', click: 'goNext', rendered: R0 } ), E( 55, 'button', 41, { words: 'Back', click: 'goBack', rendered: R0 } ), E( 55, 'button', 41, { words: 'Back', click: 'goBack', rendered: R0, reveal: STEP2 } ) ];
	const flow = flowOf( list );
	assert.deepEqual( flow.draftSlots[ '.back' ], tpl( 55 ) );
	assert.equal( flow.draftSlotReveals, undefined );
} );

test( 'a step the opening state never drew is read where a state showed it: its question and field carry the state', () => {
	// FLOW's second question (26) and its upload panel's input (40) drawn only at step 1.
	const list = FLOW.map( ( x ) => ( [ 26, 27, 28, 29, 31, 32, 37, 38, 39, 40 ].includes( x.n ) ? { ...x, rendered: R0, reveal: STEP1, ...( 40 === x.n ? { attrs: { type: 'text' } } : {} ) } : x ) );
	const flow = flowOf( list );
	const [ , s2, , s4 ] = flow.innerBlocks;
	assert.deepEqual( s2.innerBlocks[ 0 ].draftRef, tpl( 26 ) );
	assert.deepEqual( s2.innerBlocks[ 0 ].draftReveal, STEP1 );
	const field = s4.innerBlocks[ 0 ];
	assert.deepEqual( [ field.draftRef, field.draftReveal ], [ tpl( 40 ), STEP1 ] );
	// Control: the first question the opening state draws carries no state.
	assert.equal( flow.innerBlocks[ 0 ].innerBlocks[ 0 ].draftReveal, undefined );
	assert.deepEqual( flow.innerBlocks[ 0 ].innerBlocks[ 0 ].draftRef, tpl( 12 ) );
} );

test( 'servedInventoryOf puts the revealed records and the state that shows them in the served space', () => {
	const rec = ( key, parentKey, extra = {} ) => ( { key, parentKey, template: 'Eye Care', tag: 'div', ...extra } );
	const state = { component: 'Eye Care', keys: { lens: { step: 1 } } };
	const inv = {
		checks: { rootName: 'Eye Care', rootKey: 'Eye Care/1#0' },
		elements: [ rec( 'Eye Care/1#0', 'outside' ), rec( 'Eye Care/2#0', 'Eye Care/1#0' ) ],
		revealed: [ rec( 'Eye Care/9#0', 'Eye Care/1#0', { reveal: state, after: 'Eye Care/2#0' } ), rec( 'Eye Care/10#0', 'Eye Care/9#0', { reveal: state, after: `Eye Care/9#0@${ JSON.stringify( [ 'Eye Care', state.keys ] ) }` } ) ],
	};
	const out = servedInventoryOf( inv, 'Eye Care' );
	assert.deepEqual( out.revealed.map( ( r ) => [ r.key, r.parentKey, r.template, r.reveal.component ] ), [ [ 'Root/9#0', 'Root/1#0', 'Root', 'Root' ], [ 'Root/10#0', 'Root/9#0', 'Root', 'Root' ] ] );
	assert.deepEqual( out.revealed[ 0 ].reveal.keys, state.keys, 'the state itself is the draft\'s own keys, unchanged' );
	assert.equal( out.revealed[ 0 ].after, 'Root/2#0' );
	assert.equal( out.revealed[ 1 ].after, `Root/9#0@${ JSON.stringify( [ 'Root', state.keys ] ) }` );
	// Control: an inventory with no revealed list stays without one.
	const { revealed: _gone, ...plain } = inv;
	assert.equal( 'revealed' in servedInventoryOf( plain, 'Eye Care' ), false );
} );

test( 'a question\'s heading only a state draws carries that state in the question\'s slot reveals; one the opening state draws carries none', () => {
	const cal = { ...CAL, 'sgs/choice-flow-question': { questionFontWeight: SLOT( '.heading' ) } };
	const only = FLOW.map( ( x ) => ( [ 26, 27, 28, 29, 31, 32, 37, 38, 39, 40 ].includes( x.n ) ? { ...x, rendered: R0, reveal: STEP1, ...( 40 === x.n ? { attrs: { type: 'text' } } : {} ) } : x ) );
	const second = run( only, { calSettings: ( b ) => cal[ b ] || {} } ).skeleton[ 0 ].innerBlocks[ 1 ].innerBlocks[ 0 ];
	assert.deepEqual( second.draftSlots?.[ '.heading' ], tpl( 28 ) );
	assert.deepEqual( second.draftSlotReveals, { '.heading': STEP1 } );
	const first = run( FLOW, { calSettings: ( b ) => cal[ b ] || {} } ).skeleton[ 0 ].innerBlocks[ 0 ].innerBlocks[ 0 ];
	assert.ok( first.draftSlots?.[ '.heading' ], 'the first question\'s heading is read at the opening state' );
	assert.equal( first.draftSlotReveals, undefined );
} );

test( 'two pieces that share one calibrated slot: the first one read keeps the slot and its state', () => {
	const at = ( k ) => ( { key: k, ...( 'b' === k ? { reveal: STEP2 } : { reveal: STEP1 } ) } );
	const r = pieceSlots( { roles: { one: 'a', two: 'b' }, map: { one: 'x', two: 'y' }, settings: { x: SLOT( '.same' ), y: SLOT( '.same' ) }, at, finder: ( e ) => `finder:${ e.key }`, block: 'sgs/x' } );
	assert.deepEqual( r.slots, { '.same': 'finder:a' } );
	assert.deepEqual( r.reveals, { '.same': STEP1 } );
} );
