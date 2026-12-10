// EC-023: the basket block draws two drawings, the button's icon (in flow) and the close cross of its panel (the panel is
// positioned out of flow). The draft's button holds one drawing, and a graphic slot reads "the one drawing the node's element
// holds" (lib/fill-derived-slots.mjs::graphicIn), so both slots read the button's icon: the close cross took the icon's
// resting colour and its hover colour, which Fill then held onto the drawer's text. A drawing beneath a part drawn out of flow
// is derived only where the block has no drawing in flow to claim the node's one. Planted look, no site.
// Run: node scripts/computed-route/tools/run-tests.mjs tests/fill-derived-competing-drawings.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { deriveSlotTargets, outOfFlowSlot } from '../lib/fill-derived-slots.mjs';

const WIDTHS = [ 375, 768, 1440 ];
const at = ( position ) => Object.fromEntries( WIDTHS.map( ( w ) => [ w, { position, display: 'block' } ] ) );
const set = ( slot, property ) => ( { slot, property } );
const ICON = '.bag__trigger > .bag__icon > svg';
const CLOSE = '.bag__panel > .bag__inner > .bag__close > svg';
const cal = ( { panel = 'absolute', icon = true, close = true, closeOwn = null } = {} ) => ( {
	settings: { ...( icon ? { iconSize: set( ICON, 'width' ) } : {} ), ...( close ? { closeSize: set( CLOSE, 'width' ) } : {} ) },
	elements: {
		'': at( 'relative' ), '.bag__trigger': at( 'static' ), '.bag__trigger > .bag__icon': at( 'static' ), [ ICON ]: at( 'static' ),
		'.bag__panel': at( panel ), '.bag__panel > .bag__inner': at( 'static' ), '.bag__panel > .bag__inner > .bag__close': at( 'static' ), [ CLOSE ]: closeOwn ? at( closeOwn ) : at( 'static' ),
	},
} );
const nodes = () => [ { index: 0, name: 'sgs/bag', children: [], targets: [ { id: '0:', index: 0, slot: '', finder: { tpl: 'Root/1#0' }, scoped: false } ] } ];
const derivedSlots = ( c ) => deriveSlotTargets( { nodes: nodes(), calFor: () => c } ).derived.map( ( d ) => d.slot );

test( 'MUST FAIL: the close cross beneath the out-of-flow panel is not derived while the button\'s icon is in flow', () => {
	assert.deepEqual( derivedSlots( cal() ), [ ICON ] );
	// Negative controls: with no drawing in flow the panel's drawing is the node's only one; a panel in flow, or a part that is
	// only out of flow at some width, claims as before.
	assert.deepEqual( derivedSlots( cal( { icon: false } ) ), [ CLOSE ] );
	assert.deepEqual( derivedSlots( cal( { panel: 'static' } ) ).sort(), [ CLOSE, ICON ].sort() );
	const some = cal();
	some.elements[ '.bag__panel' ][ 375 ].position = 'static';
	assert.deepEqual( derivedSlots( some ).sort(), [ CLOSE, ICON ].sort() );
} );

test( 'a slot is out of flow by an ancestor part, never by its own position or the root\'s', () => {
	assert.equal( outOfFlowSlot( cal(), CLOSE ), true );
	assert.equal( outOfFlowSlot( cal(), ICON ), false );
	assert.equal( outOfFlowSlot( cal( { panel: 'fixed' } ), CLOSE ), true );
	assert.equal( outOfFlowSlot( cal( { panel: 'static', closeOwn: 'absolute' } ), CLOSE ), false, 'a drawing positioned itself is still drawn in its parent' );
	assert.equal( outOfFlowSlot( cal(), '.bag__panel' ), false, 'the panel itself has no out-of-flow ancestor' );
	assert.equal( outOfFlowSlot( { elements: {} }, CLOSE ), false, 'no look read, no claim' );
} );
