// Tabs built from a loop of controls (EC-122; lib/skeleton-widgets.mjs, the `tabs` rule): the draft draws its tab strip with
// `<sc-for list="{{ pdpTabs }}">` and each control writes `t[ 0 ]` of a row of the array the list maps, while the panels are
// `sc-if`s on booleans derived from the state key (`tabDesc: curTab === 'desc'`). The value a control writes is that row's own
// element, not the loop's position, so it can be matched with the value the shown panel compares. Tests marked MUST FAIL fail
// without the reading. Pure: a fixture inventory and the proposal it gets (tests/fixtures/skeleton-widgets/build.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { N, run, row, find } from './fixtures/skeleton-widgets/build.mjs';

// The logic: `defs` is the array the loop maps, `write` what each control writes, `shown` what the shown panel's boolean compares.
const LOGIC = ( o = {} ) => `class Component {
	state = { pdpTab: null };
	renderVals() {
		const S = this.state;
		const tabDefs = ${ o.defs ?? "[ [ 'desc', 'Description' ], [ 'details', 'Details' ], [ 'sizing', 'Sizing' ] ]" };
		const curTab = S.pdpTab || ${ o.rest ?? "'desc'" };
		const pdpTabs = ${ o.list ?? `tabDefs.map( ( t${ o.index ? ', n' : '' } ) => ( { pick: () => this.setState( { pdpTab: ${ o.write ?? 't[ 0 ]' } } ) } ) )` };
		return { pdpTabs, tabDesc: curTab === ${ o.compare ?? "'desc'" } };
	}
}`;
const page = () => N( 'section', {}, [ N( 'div', {}, [
	N( 'div', { style: 'display:flex' }, [ N( 'button', { loop: { list: 'pdpTabs', as: 't', copies: 3 }, click: 't.pick', words: ( c ) => [ 'Description', 'Details', 'Sizing' ][ c ] } ) ] ),
	N( 'div', { ifOn: '{{ tabDesc }}' }, [ N( 'p', { words: 'About this pair' } ) ] ),
] ) ] );
const tabsOf = ( r ) => find( r.skeleton, ( x ) => 'sgs/tabs' === x.name )[ 0 ];
const isTabs = ( r ) => r.proposal.rows.some( ( x ) => 'tabs' === x.rule );

test( 'MUST FAIL: controls from a loop writing a row\'s element of the array it maps are sgs/tabs, the panel shown at rest in the tab whose row it names', () => {
	const r = run( page(), LOGIC() );
	const tabs = tabsOf( r );
	assert.ok( tabs, 'the strip is the tabs block, not three buttons' );
	assert.deepEqual( tabs.innerBlocks.map( ( x ) => [ x.name, x.attributes.label, x.innerBlocks.length ] ), [ [ 'sgs/tab', 'Description', 1 ], [ 'sgs/tab', 'Details', 0 ], [ 'sgs/tab', 'Sizing', 0 ] ] );
	assert.deepEqual( [ row( r, 'Root/2#0' ).block, row( r, 'Root/2#0' ).rule ], [ 'sgs/tabs', 'tabs' ] );
} );

test( 'MUST FAIL: the same loop over rows that are objects (`t.key`), and the shown panel on any row, not only the first', () => {
	const byKey = run( page(), LOGIC( { defs: "[ { label: 'Description', key: 'desc' }, { label: 'Details', key: 'details' }, { label: 'Sizing', key: 'sizing' } ]", write: 't.key' } ) );
	assert.equal( isTabs( byKey ), true );
	const second = run( page(), LOGIC( { rest: "'details'", compare: "'details'" } ) );
	assert.equal( tabsOf( second ).innerBlocks.map( ( x ) => x.innerBlocks.length ).join(), '0,1,0', 'the panel shown is the second row\'s' );
} );

test( 'a control writing the loop\'s own position (the callback\'s index, or the item of a plain list of positions) is still tabs', () => {
	assert.equal( isTabs( run( page(), LOGIC( { index: true, write: 'n', rest: '0', compare: '0' } ) ) ), true, 'the index parameter' );
	assert.equal( isTabs( run( page(), LOGIC( { defs: '[ 0, 1, 2 ]', write: 't', rest: '0', compare: '0' } ) ) ), true, 'the item itself' );
	assert.equal( isTabs( run( page(), LOGIC( { list: 'window.TABS.map( ( t, n ) => ( { pick: () => this.setState( { pdpTab: n } ) } ) )', rest: '0', compare: '0' } ) ) ), true, 'an index over a list this cannot read' );
} );

test( 'NEGATIVE: a row whose value no panel compares, a list that is not the array mapped, a write this cannot read and a count that differs are not tabs', () => {
	assert.equal( isTabs( run( page(), LOGIC( { compare: "'other'" } ) ) ), false, 'no tab writes the value the shown panel compares' );
	assert.equal( isTabs( run( page(), LOGIC( { list: "tabDefs.filter( ( t ) => t[ 0 ] ).map( ( t ) => ( { pick: () => this.setState( { pdpTab: t[ 0 ] } ) } ) )" } ) ) ), false, 'a filtered list is not the array literal\'s rows' );
	assert.equal( isTabs( run( page(), LOGIC( { list: "window.TABS.map( ( t ) => ( { pick: () => this.setState( { pdpTab: t[ 0 ] } ) } ) )" } ) ) ), false, 'rows this cannot read' );
	assert.equal( isTabs( run( page(), LOGIC( { write: 'this.helper( t )' } ) ) ), false, 'a write that is no row element' );
	assert.equal( isTabs( run( page(), LOGIC( { defs: "[ [ 'desc', 'Description' ], [ 'details', 'Details' ] ]" } ) ) ), false, 'two rows for three controls' );
	assert.equal( isTabs( run( page(), LOGIC( { write: 't[ 1 ]' } ) ) ), false, 'the label is the written value: no tab writes "desc"' );
	assert.equal( isTabs( run( page(), LOGIC( { defs: "[ [ 'desc', 'Description' ], [ 'details', 'Details' ], [ 'sizing', 'Sizing' ], [ 'more', 'More' ] ]" } ) ) ), false, 'four rows for three controls' );
} );
