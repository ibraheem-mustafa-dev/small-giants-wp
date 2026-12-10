// The other tabs' panels (Spec 48 FR-48-6, lib/skeleton-widgets.mjs, lib/skeleton-propose.mjs): the draft shows only the chosen
// tab's panel, so the inventory reads each other tab's panel in the state that chooses it (`revealed`, lib/skeleton-reveal.mjs).
// A tab holds the blocks built from its own panel, each marked with the state that shows them (`draftReveal`, so Fill reads
// them with the draft in it); a tab whose panel was never read stays empty with a handover.
import test from 'node:test';
import assert from 'node:assert/strict';
import { N, build, run, find } from './fixtures/skeleton-widgets/build.mjs';

const LOGIC = `class Component {
	state = { tab: 'a' };
	renderVals() {
		const S = this.state;
		return {
			pickA: () => this.setState( { tab: 'a' } ),
			pickB: () => this.setState( { tab: 'b' } ),
			pickC: () => this.setState( { tab: 'c' } ),
			isA: S.tab === 'a',
			isB: S.tab === 'b',
			isC: S.tab === 'c',
		};
	}
}`;
// The page with the panel of tab `on` drawn; the other panels are in the template and not in this read.
const page = ( on ) => N( 'section', {}, [ N( 'div', {}, [
	N( 'div', { style: 'display:flex' }, [ 'A', 'B', 'C' ].map( ( w ) => N( 'button', { click: `pick${ w }`, words: `Tab ${ w }` } ) ) ),
	N( 'div', { ifOn: '{{ isA }}', shownIn: 'a' === on ? [ 0 ] : [] }, [ N( 'p', { words: 'Panel A' } ) ] ),
	N( 'div', { ifOn: '{{ isB }}', shownIn: 'b' === on ? [ 0 ] : [] }, [ N( 'p', { words: 'Panel B one' } ), N( 'p', { words: 'Panel B two' } ) ] ),
	N( 'div', { ifOn: '{{ isC }}', shownIn: 'c' === on ? [ 0 ] : [] }, [ N( 'p', { words: 'Panel C' } ) ] ),
] ) ] );
// The records of the panel a state shows: what its read holds that the opening read does not.
const revealedOf = ( tab ) => {
	const opening = new Set( build( page( 'a' ) ).inventory.elements.map( ( e ) => e.key ) );
	return build( page( tab ) ).inventory.elements.filter( ( e ) => ! opening.has( e.key ) ).map( ( e ) => ( { ...e, reveal: { component: 'Root', keys: { tab } } } ) );
};
const tabsOf = ( r ) => find( r.skeleton, ( x ) => 'sgs/tabs' === x.name )[ 0 ];
const shape = ( t ) => t.innerBlocks.map( ( x ) => [ x.attributes.label, find( x.innerBlocks, ( y ) => 'sgs/text' === y.name ).length, !! x.handover?.length ] );

test( 'MUST FAIL: a tab whose panel the inventory read in the state that chooses it holds that panel\'s blocks, marked with the state', () => {
	const r = run( page( 'a' ), LOGIC, { revealed: [ ...revealedOf( 'b' ), ...revealedOf( 'c' ) ] } );
	const tabs = tabsOf( r );
	assert.deepEqual( shape( tabs ), [ [ 'Tab A', 1, false ], [ 'Tab B', 2, false ], [ 'Tab C', 1, false ] ] );
	assert.deepEqual( find( tabs.innerBlocks[ 1 ].innerBlocks, () => true ).map( ( x ) => x.draftReveal?.keys ), Array( 3 ).fill( { tab: 'b' } ).slice( 0, find( tabs.innerBlocks[ 1 ].innerBlocks, () => true ).length ) );
	assert.ok( find( tabs.innerBlocks[ 0 ].innerBlocks, () => true ).every( ( x ) => ! x.draftReveal ), 'the shown panel is read as the page is' );
	assert.equal( tabs.innerBlocks[ 1 ].draftReveal.component, 'Root' );
	assert.deepEqual( r.problems.filter( ( p ) => /tabs on|draftReveal/.test( p ) ), [] );
} );

test( 'negative control: a tab with no panel read stays empty with its handover, and a panel whose keys the opening state holds is not built', () => {
	const none = run( page( 'a' ), LOGIC );
	assert.deepEqual( shape( tabsOf( none ) ), [ [ 'Tab A', 1, false ], [ 'Tab B', 0, true ], [ 'Tab C', 0, true ] ] );
	// A read whose keys the opening state already holds (every key renumbered into one of its elements) is no panel.
	const clash = revealedOf( 'b' ).map( ( e, i ) => ( 0 === i ? e : { ...e, key: 'Root/3#0' } ) );
	const r = run( page( 'a' ), LOGIC, { revealed: clash } );
	assert.deepEqual( shape( tabsOf( r ) ).map( ( x ) => x[ 1 ] ), [ 1, 0, 0 ] );
	assert.ok( r.problems.some( ( p ) => /panel of tab "Tab B" is not built: its elements share keys/.test( p ) ), 'the refusal is a proposal problem' );
} );

test( 'MUST FAIL: a panel whose top element is not under the tabs host is not built into the tab', () => {
	const own = revealedOf( 'b' );
	const have = new Set( own.map( ( e ) => e.key ) );
	const stray = own.map( ( e ) => ( have.has( e.parentKey ) ? e : { ...e, parentKey: 'Root/9999#0' } ) );
	const r = run( page( 'a' ), LOGIC, { revealed: stray } );
	assert.deepEqual( shape( tabsOf( r ) ).map( ( x ) => x[ 1 ] ), [ 1, 0, 0 ] );
	assert.ok( r.problems.some( ( p ) => /panel of tab "Tab B" is not built/.test( p ) ) );
} );
