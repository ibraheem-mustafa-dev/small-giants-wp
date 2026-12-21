// A part and the holder inside it that the draft draws as one box (Spec 48 FR-48-6, lib/part-derive.mjs::deriveSlotTargets, shared
// holder): the menu button and its bar stack. The draft's button holds its three bars directly, with a 5px gap between them; the block's
// button holds a bar stack that has the gap setting (burgerBarGap), beside its own text gap (burgerTextGap). The stack is read at
// the button's element for the layout of its bars alone, and the button gives that layout up, so the 5px lands on burgerBarGap and the
// stack's width and height are not taken from the 48px button.
// Real case, Mama's header 2026-12-21: the bars sat 1px wider apart than the draft's (55/63/71 against 56/63/70 at 375 and 768).
// Run: node tools/run-tests.mjs tests/fill-shared-holder.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { deriveSlotTargets, dropSharedReads } from '../lib/part-derive.mjs';

const db = openDb();
const WIDTHS = [ 375, 768, 1440 ];
const BTN = '.sgs-nav__toggle-wrap > .sgs-nav__burger';
const ICON = `${ BTN } > .sgs-nav__icon`;
const BAR = ( n ) => `${ ICON } > .sgs-nav__bar:nth-of-type(${ n })`;
const byWidth = ( m ) => Object.fromEntries( WIDTHS.map( ( w ) => [ w, m ] ) );
const BOX = { display: 'block', 'margin-left': '0px', 'padding-top': '0px', width: '10px', 'row-gap': 'normal', 'column-gap': 'normal', 'align-items': 'normal' };
const set = ( slot, property ) => ( { slot, slots: [ slot ], property, state: null, forms: [], reachedAt: WIDTHS, effects: [] } );
const cal = {
	block: 'sgs/nav-bar-menu',
	elements: Object.fromEntries( [ '', BTN, ICON, BAR( 1 ), BAR( 2 ), BAR( 3 ) ].map( ( k ) => [ k, byWidth( BOX ) ] ) ),
	settings: { burgerTextGap: set( BTN, 'gap' ), burgerWidth: set( BTN, 'width' ), burgerBarGap: set( ICON, 'gap' ), burgerIconWidth: set( ICON, 'width' ), burgerBarAlign: set( ICON, 'align-items' ) },
	discovered: {}, link: {}, text: {}, presence: {},
};
const snap = ( styles ) => ( { styles, pseudo: {}, rect: { x: 0, y: 0, w: 48, h: 48 }, inFlow: true, words: '', href: null, layoutDisplay: styles.display } );
const inv = ( pairs ) => ( { byKey: Object.fromEntries( pairs.map( ( [ key, parentKey ] ) => [ key, { key, parentKey } ] ) ) } );
const DRAFT = inv( [ [ 'R/1#0', null ], [ 'R/2#0', 'R/1#0' ], [ 'R/3#0', 'R/1#0' ], [ 'R/4#0', 'R/3#0' ], [ 'R/5#0', 'R/4#0' ], [ 'R/6#0', 'R/4#0' ], [ 'R/7#0', 'R/4#0' ] ] );

// The draft: a nav element, and beside it the button (48 wide, a column of three bars with a 5px gap) that the nav's burger part is read at.
function run( { share = true, align = 'center' } = {} ) {
	const skeleton = [ { name: 'sgs/nav-bar-menu', draftRef: { tpl: 'R/2#0' }, attributes: {}, draftSlots: { [ BTN ]: { tpl: 'R/4#0' }, [ BAR( 1 ) ]: { tpl: 'R/5#0' }, [ BAR( 2 ) ]: { tpl: 'R/6#0' }, [ BAR( 3 ) ]: { tpl: 'R/7#0' } } } ];
	const nodes = skeletonNodes( skeleton );
	deriveSlotTargets( { nodes, calFor: () => cal, m: share ? DRAFT : inv( [] ) } );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'header' );
	const id = ( slot ) => nodes[ 0 ].targets.find( ( t ) => t.slot === slot )?.id;
	const column = { ...BOX, display: 'flex', 'flex-direction': 'column', width: '48px', 'row-gap': '5px', 'column-gap': '5px', 'align-items': align, 'flex-wrap': 'nowrap' };
	const widths = Object.fromEntries( WIDTHS.map( ( w ) => [ w, Object.fromEntries( [ [ '', BOX ], [ BTN, { ...column } ], [ ICON, { ...column } ], [ BAR( 1 ), BOX ], [ BAR( 2 ), BOX ], [ BAR( 3 ), BOX ] ].filter( ( [ s ] ) => id( s ) ).map( ( [ s, st ] ) => [ id( s ), snap( st ) ] ) ) ] ) );
	// The button's hover look (it scales), read at the one element the stack shares with it.
	const hover = () => [ { states: [ 'hover' ], declared: { transform: 'scale(1.07)', 'align-items': 'center' }, rendered: { transform: 'matrix(1.07, 0, 0, 1.07, 0, 0)' } } ];
	const states = { 375: { looks: Object.fromEntries( [ BTN, ICON ].filter( id ).map( ( s ) => [ id( s ), hover() ] ) ) } };
	const reads = { widths, declared: {}, sweep: {}, states, origin: 'http://127.0.0.1:1' };
	dropSharedReads( reads, nodes );
	const out = fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: () => cal, fixtures: null, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return { out, nodes, reads };
}
const wrote = ( out, attr ) => out.writes.filter( ( w ) => attr === w.attr );

test( 'MUST FAIL before shared holders: the button\'s read gives the bars\' layout up, and the stack reads the layout and how it is laid out, nothing else', () => {
	const { nodes, reads } = run();
	const stack = nodes[ 0 ].targets.find( ( t ) => ICON === t.slot );
	const button = nodes[ 0 ].targets.find( ( t ) => BTN === t.slot );
	const at = ( t ) => Object.keys( reads.widths[ 375 ][ t.id ].styles ).sort();
	assert.deepEqual( at( stack ), [ 'align-items', 'column-gap', 'display', 'flex-direction', 'flex-wrap', 'row-gap' ], 'the stack\'s width and padding are the button\'s, never read as the stack\'s' );
	assert.deepEqual( at( button ), [ 'display', 'flex-direction', 'flex-wrap', 'margin-left', 'padding-top', 'width' ], 'the button keeps its box and loses the bars\' gap and alignment' );
} );

test( 'the stack\'s display is the button\'s: its row says who holds it and writes no setting row of its own', () => {
	const { out } = run();
	assert.deepEqual( out.unmapped.filter( ( u ) => ICON === u.slot ), [], 'no no-setting row for the stack\'s display' );
	assert.ok( ( out.settled || [] ).some( ( s ) => ICON === s.slot && 'display' === s.property && 'part-held' === s.reason ), 'the part holds it' );
	assert.deepEqual( wrote( out, 'burgerIconWidth' ), [] );
} );

test( 'negative control: with no inventory the stack is not derived and the button reads and writes its gap as before', () => {
	const { out, nodes, reads } = run( { share: false } );
	assert.equal( nodes[ 0 ].targets.find( ( t ) => t.slot === ICON ), undefined );
	assert.ok( wrote( out, 'burgerTextGap' ).length );
	assert.ok( Object.keys( reads.widths[ 375 ][ nodes[ 0 ].targets.find( ( t ) => BTN === t.slot ).id ].styles ).includes( 'row-gap' ) );
	assert.deepEqual( wrote( out, 'burgerBarGap' ), [] );
} );

test( 'MUST FAIL before the holder keeps its layout context: the stack\'s flex-end is the list\'s end, as in a flex column that does not wrap', () => {
	const { out } = run( { align: 'flex-end' } );
	assert.deepEqual( wrote( out, 'burgerBarGap' ).map( ( w ) => w.after ), [ { desktop: '5px' } ], 'the bars\' gap is the bar stack\'s setting' );
	assert.deepEqual( wrote( out, 'burgerBarAlign' ).map( ( w ) => w.after ), [ 'end' ], 'flex-end is written as the list\'s end, not left to a width rule' );
	assert.deepEqual( wrote( out, 'burgerTextGap' ), [], 'the button\'s text gap is not the bars\' gap' );
	assert.deepEqual( wrote( out, 'sgsCustomCss' ), [] );
} );

test( 'MUST FAIL before layout-only reads: the stack takes no state look, so the button\'s hover scale is not laid on the bars a second time', () => {
	const { nodes, reads } = run();
	const [ stack, button ] = [ ICON, BTN ].map( ( slot ) => nodes[ 0 ].targets.find( ( t ) => t.slot === slot ) );
	assert.deepEqual( reads.states[ 375 ].looks[ stack.id ], [], 'the stack has no hover look' );
	assert.equal( reads.states[ 375 ].looks[ button.id ][ 0 ].declared.transform, 'scale(1.07)', 'the button keeps its own' );
} );

