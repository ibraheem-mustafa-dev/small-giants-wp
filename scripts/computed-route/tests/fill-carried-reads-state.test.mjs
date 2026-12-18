// A part drawn only below its block's own breakpoint is read at the widths up to the one holding it (lib/fill-width-gate.mjs::
// belowBreakpointReads), and the draft's declared reads go with the carried snaps. fillElement uses those declared reads as a LOCAL value:
// the run's state object `st` is never replaced by a derived copy, because what fillElement records on `st` for the passes after it
// (`st.shownColour`, `st.hopRows`, `st.sweeps`, `st.autoMargins`: each `st.x ??= new Map()`) would land on the copy and be lost.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeState, snapsOf } from '../lib/fill-resolve-state.mjs';
import { nodeCalFor } from '../lib/fill-resolve.mjs';
import { fillElement } from '../lib/fill-resolve-element.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs, refOf } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const FIVE = [ 375, 768, 1024, 1440, 1920 ];
const THREE = [ 375, 768, 1440 ];
const BURGER = '.sgs-nav-bar-menu__toggle-wrap > .sgs-nav-bar-menu__burger';
const DEFAULT = { display: 'flex', color: 'rgb(20, 20, 20)', 'font-size': '16px', 'line-height': '24px', 'padding-top': '0px', 'padding-right': '0px', 'padding-bottom': '0px', 'padding-left': '0px' };
const cal = { block: 'sgs/nav-bar-menu', elements: { '': Object.fromEntries( THREE.map( ( w ) => [ w, { ...DEFAULT } ] ) ), [ BURGER ]: Object.fromEntries( THREE.map( ( w ) => [ w, { ...DEFAULT } ] ) ) }, settings: {} };
const read = ( styles, rect ) => ( { styles: { ...DEFAULT, ...styles }, pseudo: {}, rect, inFlow: true, words: '', href: null } );

// One fillElement call on the burger, drawn at 375 and 768 only, with a collapse at 1060 (so its read is carried to 1024 and above).
function setup( { collapsePoint = 1060 } = {} ) {
	const sk = [ { name: 'sgs/nav-bar-menu', draftRef: '.nav', draftSlots: { [ BURGER ]: '.burger' }, attributes: { collapsePoint } } ];
	const tree = cleanTree( sk );
	addRefs( tree, 'fx' );
	const id = `0:${ BURGER }`;
	const widths = Object.fromEntries( FIVE.map( ( w ) => [ w, { '0:': read( {}, { x: 0, y: 0, w: 900, h: 60 } ), [ id ]: w <= 768 ? read( { color: 'rgb(200, 0, 0)' }, { x: 0, y: 0, w: 44, h: 44 } ) : { missing: true } } ] ) );
	const declared = Object.fromEntries( FIVE.map( ( w ) => [ w, { [ id ]: { color: 'rgb(200, 0, 0)' } } ] ) );
	const nodes = skeletonNodes( sk );
	const reads = { widths, declared, sweep: {}, origin: 'http://127.0.0.1:1' };
	const st = makeState( { ledger: [], ledgerStates: [], origin: '', fixtures: null, tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, calFor: nodeCalFor( { raw: ( b ) => ( 'sgs/nav-bar-menu' === b ? cal : null ), flatOf: () => st.flat, fixtures: null, draft: { nodes, reads } } ), snaps: [] } );
	const rec = st.nodes[ 0 ];
	const target = rec.targets.find( ( t ) => BURGER === t.slot );
	return { st, rec, target, run: () => fillElement( st, rec, refOf( st.flat[ 0 ] ), st.calFor( rec.name, rec ), target, snapsOf( st, target.id ) ) };
}

test( 'MUST FAIL: what fillElement records on the run state while it reads a carried width stays on the state (the text colour the element shows)', () => {
	const { st, run } = setup();
	const state = st;
	run();
	assert.ok( st === state, 'the state object is the same one' );
	assert.ok( st.shownColour instanceof Map, `st.shownColour is set on the state the caller holds: ${ Object.keys( st ).join( ', ' ) }` );
	assert.ok( st.shownColour.has( `0|${ BURGER }` ), [ ...st.shownColour.keys() ].join( ', ' ) );
} );

test( 'control: a read with nothing carried (a collapse at the tablet edge) records the same on the same state', () => {
	const { st, run } = setup( { collapsePoint: 1024 } );
	run();
	assert.ok( st.shownColour?.has( `0|${ BURGER }` ) );
} );
