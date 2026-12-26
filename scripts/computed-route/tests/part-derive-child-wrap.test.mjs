// The wrapper a block draws round each child (lib/part-derive.mjs `child-wrap`): where the draft draws none, its padding is read
// at the block's own element, so the block's default padding round each child is not left in place.
import test from 'node:test';
import assert from 'node:assert/strict';
import { childWrapper, deriveSlotTargets } from '../lib/part-derive.mjs';
import { longhandsOf } from '../lib/css-families.mjs';
import { inventoryModel } from '../lib/skeleton-model.mjs';

const isBlock = ( slug ) => [ 'sgs/container', 'sgs/tabs', 'sgs/tab' ].includes( slug );
const PANEL = '.sgs-tabs__panels > .sgs-tabs__panel:nth-of-type(1)';
const TABS = {
	settings: { panelPadding: { slot: PANEL, property: 'padding' } },
	elements: { '': {}, [ PANEL ]: {}, [ `${ PANEL } > .sgs-container` ]: {}, '.sgs-tabs__panels > .sgs-tabs__panel:nth-of-type(2)': {}, '.sgs-tabs__panels > .sgs-tabs__panel:nth-of-type(2) > .sgs-container': {} },
};
const inv = ( pairs, padded = [] ) => inventoryModel( { elements: pairs.map( ( [ key, parentKey ] ) => ( { key, parentKey, tag: 'div', attrs: {}, resolved: { 375: { 'padding-top': padded.includes( key ) ? '12px' : '0px' } } } ) ) } );
const node = ( index, name, finder, children = [] ) => ( { index, name, children, targets: [ { id: `${ index }:`, index, slot: '', finder, scoped: false } ] } );
// The second tab's content is shown only once pressed, so the skeleton names no element for it.
const tree = () => [ node( 0, 'sgs/tabs', { tpl: 'Root/1#0' }, [ 1, 2 ] ), node( 1, 'sgs/tab', { tpl: 'Root/3#0' } ), node( 2, 'sgs/tab', null ) ];
const run = ( m, cal = TABS ) => {
	const nodes = tree();
	const { derived } = deriveSlotTargets( { nodes, calFor: ( b ) => ( 'sgs/tabs' === b ? cal : null ), m, isBlock } );
	return { derived: derived.filter( ( d ) => 'child-wrap' === d.kind ), target: nodes[ 0 ].targets.find( ( t ) => 'child-wrap' === t.derived ) };
};
const FLAT = [ [ 'Root/1#0', null ], [ 'Root/2#0', 'Root/1#0' ], [ 'Root/3#0', 'Root/1#0' ] ];

test( 'MUST FAIL before child wrappers: a wrapper the draft does not draw is read at the block\'s own element for its padding alone', () => {
	const { derived, target } = run( inv( FLAT ) );
	assert.deepEqual( derived, [ { index: 0, block: 'sgs/tabs', slot: PANEL, kind: 'child-wrap' } ] );
	assert.deepEqual( target.finder, { tpl: 'Root/1#0' } );
	assert.deepEqual( target.only, longhandsOf( 'padding' ) );
} );

test( 'a wrapper the draft draws, or an own element with padding, is left alone', () => {
	const wrapped = inv( [ [ 'Root/1#0', null ], [ 'Root/2#0', 'Root/1#0' ], [ 'Root/3#0', 'Root/2#0' ] ] );
	assert.deepEqual( run( wrapped ).derived, [] );
	assert.deepEqual( run( inv( FLAT, [ 'Root/1#0' ] ) ).derived, [] );
} );

test( 'a wrapper is one path drawn once per child; one host, or two different hosts, are not', () => {
	assert.equal( childWrapper( TABS, 'sgs/tabs', isBlock ), PANEL );
	assert.equal( childWrapper( { elements: { '.a > .sgs-container': {} } }, 'sgs/tabs', isBlock ), null );
	assert.equal( childWrapper( { elements: { '.a:nth-of-type(1) > .sgs-container': {}, '.b:nth-of-type(2) > .sgs-container': {} } }, 'sgs/tabs', isBlock ), null );
} );

test( 'MUST FAIL: a child shown only once pressed, which the reading does not hold, leaves the others\' evidence standing', () => {
	const nodes = [ node( 0, 'sgs/tabs', { tpl: 'Root/1#0' }, [ 1, 2 ] ), node( 1, 'sgs/tab', { tpl: 'Root/3#0' } ), node( 2, 'sgs/tab', { tpl: 'Root/9#0' } ) ];
	const { derived } = deriveSlotTargets( { nodes, calFor: ( b ) => ( 'sgs/tabs' === b ? TABS : null ), m: inv( FLAT ), isBlock } );
	assert.deepEqual( derived.map( ( d ) => d.kind ).filter( ( k ) => 'child-wrap' === k ), [ 'child-wrap' ] );
} );
