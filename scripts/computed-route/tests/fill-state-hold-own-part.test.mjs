// A hold never lands on a part another target of the node reads on its own element (Spec 48 FR-48-81). The nav bar's root
// rests at opacity 1; its caret (a part the draft reads on its own element) rests at 0.6 through submenuCaretOpacity. The root's
// hold of its own opacity used to reach the caret's hover setting through the carried resting setting's slot and write 1 there,
// so the caret brightened on hover where the draft keeps it at 0.6 (the caret's own target then met "already holds 1").
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { fillStates } from '../lib/fill-state.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const W = [ 375, 768, 1440 ];
const BLOCK = 'sgs/nav-bar-menu';
const CARET = '.sgs-nav-bar-menu__bar > .sgs-nav-bar-menu__item > .sgs-nav-bar-menu__mega > .sgs-nav-bar-menu__link > .sgs-nav-bar-menu__caret';
const setting = ( property, extra = {} ) => ( { slot: CARET, slots: [ CARET ], property, state: null, forms: [], transform: null, reachedAt: W, effects: [], variants: [ 0 ], ...extra } );
const cal = () => ( { elements: { '': {}, [ CARET ]: {} }, settings: {
	submenuCaretOpacity: setting( 'opacity' ),
	submenuCaretOpacityHover: setting( 'opacity', { state: 'hover', look: { [ CARET ]: { opacity: Object.fromEntries( W.map( ( w ) => [ w, '0.37' ] ) ) } } } ),
} } );
const styles = ( opacity ) => ( { opacity: String( opacity ), color: 'rgb(30, 42, 60)' } );
const run = ( targets ) => {
	const reads = { widths: Object.fromEntries( W.map( ( w ) => [ w, Object.fromEntries( targets.map( ( t ) => [ t.id, { tag: 'a', styles: styles( t.opacity ) } ] ) ) ] ) ), states: {} };
	const tree = [ { name: BLOCK, attributes: { className: 'cr-ref-x-0', submenuCaretOpacity: 0.6 }, innerBlocks: [] } ];
	const r = fillStates( { tree, nodes: [ { index: 0, name: BLOCK, targets: targets.map( ( { id, slot } ) => ( { id, slot } ) ) } ], reads, calFor: () => cal(), db, snapshot } );
	return { ...r, attrs: tree[ 0 ].attributes };
};
const ROOT = { id: 'root', slot: '', opacity: 1 };
const CARET_TARGET = { id: 'caret', slot: CARET, opacity: 0.6 };

test( 'MUST FAIL: the root\'s hold of its own opacity never reaches the caret\'s hover setting, which the caret\'s own element holds at 0.6', () => {
	const r = run( [ ROOT, CARET_TARGET ] );
	const writes = r.writes.filter( ( w ) => 'submenuCaretOpacityHover' === w.attr );
	assert.deepEqual( writes.map( ( w ) => [ w.slot, w.after ] ), [ [ CARET, 0.6 ] ], 'one write, from the caret\'s own element, at its own resting opacity' );
	assert.equal( r.attrs.submenuCaretOpacityHover, 0.6 );
	assert.ok( ! r.unmapped.some( ( u ) => /submenuCaretOpacityHover already holds/.test( u.reason ) ), 'no conflict row: the root never took the setting' );
} );

test( 'negative control: with no target on the caret, the carried slot still takes the root\'s hold (an icon\'s ground on its shape)', () => {
	const r = run( [ ROOT ] );
	assert.deepEqual( r.writes.filter( ( w ) => 'submenuCaretOpacityHover' === w.attr ).map( ( w ) => w.after ), [ 1 ] );
} );
