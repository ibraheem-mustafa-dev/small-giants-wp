// A block above a node that paints the node's draft element's padding on one of its own parts (an accordion's answer padding,
// `contentPadding`, round the answer's sgs/text) holds that padding; the node writing it again on its root put the text twice
// as far in. Real case, Mama's Home and Contact FAQ 2026-12-09: the draft's answer text sits 22px from the item edge, the clone's
// sat 42px. lib/fill-shared-element.mjs::ancestorPartHolds; run against the real framework DB and resolver, with synthetic
// calibrations. Run: node tools/run-tests.mjs tests/fill-ancestor-part-padding.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { ancestorPartHolds } from '../lib/fill-shared-element.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const PART = '.sgs-form__inner > .sgs-form-field:nth-of-type(2) > .sgs-form-field__input';
const SIDES = [ 'top', 'right', 'bottom', 'left' ].map( ( s ) => `padding-${ s }` );
const NONE = Object.fromEntries( SIDES.map( ( p ) => [ p, '0px' ] ) );
const PADDED = { 'padding-top': '0px', 'padding-right': '20px', 'padding-bottom': '20px', 'padding-left': '20px' };
const paint = ( styles ) => Object.fromEntries( THREE.map( ( w ) => [ w, { display: 'block', ...styles } ] ) );
const at = ( slots, property ) => ( { slot: slots[ 0 ], slots, property, state: null, forms: [ 'hex', 'slug' ], transform: null, reachedAt: THREE, effects: [], variants: [ 0 ] } );
const HOST = ( holds ) => ( { block: 'sgs/form', elements: { '': paint( {} ), [ PART ]: paint( NONE ) }, settings: holds ? { fieldPadding: at( [ PART ], 'padding' ) } : {}, discovered: {} } );
const TEXT = { block: 'sgs/text', elements: { '': paint( NONE ) }, settings: { padding: at( [ '' ], 'padding' ) }, discovered: {} };
const snap = ( styles ) => ( { styles: { display: 'block', ...styles }, pseudo: {}, rect: { x: 0, y: 0, w: 300, h: 40 }, inFlow: true, words: '', href: null } );

// A form whose part `PART` reads draft element `.answer` (unless `elsewhere`), holding an sgs/text that reads `.answer` as its root.
function run( { holds = true, elsewhere = false } = {} ) {
	const skeleton = [ { name: 'sgs/form', draftRef: 'form', draftSlots: { [ PART ]: elsewhere ? '.question' : '.answer' }, attributes: {}, innerBlocks: [ { name: 'sgs/text', draftRef: '.answer', attributes: { text: 'x' } } ] } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'ap' );
	const widths = Object.fromEntries( [ 375, 768, 1024, 1440, 1920 ].map( ( w ) => [ w, { '0:': snap( {} ), [ `0:${ PART }` ]: snap( PADDED ), '1:': snap( PADDED ) } ] ) );
	const reads = { widths, declared: Object.fromEntries( Object.keys( widths ).map( ( w ) => [ w, {} ] ) ), sweep: {}, origin: 'http://127.0.0.1:1' };
	const out = fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: ( b ) => ( 'sgs/form' === b ? HOST( holds ) : TEXT ), ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	const text = ( rows, key ) => rows.filter( ( r ) => 'sgs/text' === r.block && /^padding/.test( String( r[ key ] ) ) );
	return { tree, out, textWrites: text( out.writes, 'prop' ), textHeld: text( out.settled || [], 'property' ).filter( ( s ) => 'parent-held' === s.reason ) };
}

test( 'MUST FAIL: the padding a block above wrote on its part round the element is not written again on the inner block', () => {
	const { tree, out, textWrites, textHeld } = run();
	assert.ok( tree[ 0 ].attributes.fieldPadding, `the part keeps the padding: ${ JSON.stringify( out.writes.filter( ( w ) => 'sgs/form' === w.block ) ) }` );
	assert.deepEqual( textWrites, [], 'the text block writes no padding of its own' );
	assert.equal( tree[ 0 ].innerBlocks[ 0 ].attributes.padding, undefined );
	assert.ok( textHeld.length > 0 && textHeld.every( ( s ) => /fieldPadding/.test( s.detail ) && /sgs\/form/.test( s.detail ) ), JSON.stringify( textHeld ) );
} );

test( 'negative control: a part reading another element leaves the inner block its padding', () => {
	const { textWrites, textHeld } = run( { elsewhere: true } );
	assert.ok( textWrites.length > 0, 'the text writes its own padding' );
	assert.deepEqual( textHeld, [] );
} );

test( 'negative control: a part with no padding setting written leaves the inner block its padding', () => {
	const { textWrites, textHeld } = run( { holds: false } );
	assert.ok( textWrites.length > 0 );
	assert.deepEqual( textHeld, [] );
} );

// A fake Fill state: node 0 an ancestor with a part read at `finder`, node 1 between, node 2 the inner block.
const state = ( writes, finder = '.answer' ) => ( {
	nodes: [ { name: 'sgs/accordion', parent: null, targets: [ { id: '0:', slot: '', finder: '.list' }, { id: '0:p', slot: '.part', finder } ] }, { name: 'sgs/accordion-item', parent: 0, targets: [] }, { name: 'sgs/text', parent: 1, targets: [ { id: '2:', slot: '', finder: '.answer' } ] } ],
	flat: [ 0, 1, 2 ].map( ( i ) => ( { attributes: { className: `cr-ref-ap-${ i }` } } ) ),
	out: { writes },
} );

test( 'ancestorPartHolds: the padding sides a grandparent wrote on its part at the node\'s root element, and nothing else', () => {
	const ref0 = 'cr-ref-ap-0';
	const w = ( prop, slot = '.part', extra = {} ) => ( { node: ref0, slot, prop, attr: 'contentPadding', ...extra } );
	const st = state( [ w( 'padding-left' ), w( 'padding-bottom' ), w( 'background-color' ), w( 'padding-top', '.other' ), w( 'padding-right', '.band', { readSlot: '.part' } ) ] );
	const got = ancestorPartHolds( st, st.nodes[ 2 ], st.nodes[ 2 ].targets[ 0 ] );
	assert.deepEqual( [ ...got.keys() ].sort(), [ 'padding-bottom', 'padding-left', 'padding-right' ] );
	assert.equal( got.get( 'padding-left' ).attr, 'contentPadding' );
	assert.equal( ancestorPartHolds( st, st.nodes[ 2 ], { id: '2:x', slot: '.x', finder: '.answer' } ).size, 0, 'a part of the node is not its root' );
	const other = state( [ w( 'padding-left' ) ], '.question' );
	assert.equal( ancestorPartHolds( other, other.nodes[ 2 ], other.nodes[ 2 ].targets[ 0 ] ).size, 0, 'a part read at another element' );
	const rootOnly = state( [ w( 'padding-left', '' ) ] );
	assert.equal( ancestorPartHolds( rootOnly, rootOnly.nodes[ 2 ], rootOnly.nodes[ 2 ].targets[ 0 ] ).size, 0, 'the ancestor\'s root is parentDrawsBox\'s case' );
	const otherNode = state( [ { ...w( 'padding-left' ), node: 'cr-ref-ap-2' } ] );
	assert.equal( ancestorPartHolds( otherNode, otherNode.nodes[ 2 ], otherNode.nodes[ 2 ].targets[ 0 ] ).size, 0, 'a write of another node' );
} );

test( 'MUST FAIL: a part every child draws, read at one copy of a repeated element, holds the other copies\' padding too', () => {
	const part = '.sgs-accordion-item__content';
	const st = ( slot ) => ( {
		nodes: [ { name: 'sgs/accordion', parent: null, targets: [ { id: '0:p', slot, finder: { tpl: 'Root/5#0' } } ] }, { name: 'sgs/accordion-item', parent: 0, targets: [] }, { name: 'sgs/text', parent: 1, targets: [ { id: '2:', slot: '', finder: { tpl: 'Root/5#2' } } ] } ],
		flat: [ 0, 1, 2 ].map( ( i ) => ( { attributes: { className: `cr-ref-ap-${ i }` } } ) ),
		out: { writes: [ { node: 'cr-ref-ap-0', slot, prop: 'padding-bottom', attr: 'contentPadding' } ] },
	} );
	const every = st( part );
	assert.deepEqual( [ ...ancestorPartHolds( every, every.nodes[ 2 ], every.nodes[ 2 ].targets[ 0 ] ).keys() ], [ 'padding-bottom' ] );
	const own = st( '.sgs-accordion__panel' );
	assert.equal( ancestorPartHolds( own, own.nodes[ 2 ], own.nodes[ 2 ].targets[ 0 ] ).size, 0, 'a part drawn once holds only the copy it is read at' );
	const other = st( part );
	other.nodes[ 2 ].targets[ 0 ].finder = { tpl: 'Root/6#2' };
	assert.equal( ancestorPartHolds( other, other.nodes[ 2 ], other.nodes[ 2 ].targets[ 0 ] ).size, 0, 'another template element' );
} );
