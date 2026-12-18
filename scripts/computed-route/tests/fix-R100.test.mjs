// R100: a carousel's dot buttons are sized to the draft. With a 'dotLayer' decision the slider's dots are read at the
// setting's slots that end in a pseudo-element (the painted dot, ::before), so the button's own box (the block's fixed 44px
// tap target) has no finder and nothing writes its width and height. The change makes controlSlots also emit the button's
// own slot (the same slot with the pseudo stripped) at the same draft dot.
import test from 'node:test';
import assert from 'node:assert/strict';
import { controlSlots } from '../lib/skeleton-current-slide.mjs';

const loop = [ { kind: 'sc-for' } ];
const dot = ( key, style ) => ( { key, tag: 'button', parentKey: 'row', membership: loop, attrs: { style } } );
const kids = {
	e: [ { key: 'row' } ],
	row: [ dot( 'Root/9#0', 'width:28px;background:#D8CA50' ), dot( 'Root/9#1', 'width:8px;background:#ccc' ), dot( 'Root/9#2', 'width:8px;background:#ccc' ) ],
};
const m = { kids: ( x ) => kids[ x.key ] || [], isPart: () => false, byKey: { row: { key: 'row' } } };
const slots = ( p ) => ( { slot: p } );
const run = ( cfg ) => controlSlots( {
	cfg,
	e: { key: 'e' },
	card: { key: 'card' },
	m,
	finder: ( x ) => ( { tpl: x.key } ),
	settings: {
		dotColourActive: { slots: [ '.sgs-testimonial-slider__dots > .sgs-testimonial-slider__dot:nth-of-type(1)::before', '.sgs-testimonial-slider__dots > .sgs-testimonial-slider__dot:nth-of-type(2)::before' ] },
		dotColour: slots( '.sgs-testimonial-slider__dots > .sgs-testimonial-slider__dot:nth-of-type(1)::before' ),
	},
} );

test( 'R100: with a dot layer, the draft dot is also read at the dot button\'s own slot (the pseudo left off)', () => {
	const out = run( { dot: 'dotColourActive', dotLayer: 'current' } );
	const ownSlot = '.sgs-testimonial-slider__dots > .sgs-testimonial-slider__dot:nth-of-type(1)';
	assert.ok( Object.keys( out.slots ).some( ( k ) => k.endsWith( '::before' ) ), 'control: the painted-dot (::before) slots are still read' );
	assert.ok( ownSlot in out.slots, `expected the button's own slot ${ ownSlot } to be read at the draft dot (the 44px button has no finder), got slots: ${ Object.keys( out.slots ).join( ' | ' ) }` );
	// IN-079 (MUST FAIL before): the box is one size for every dot, so it is read at a resting dot, never the wider current one.
	assert.equal( out.slots[ ownSlot ].js, out.slots[ '.sgs-testimonial-slider__dots > .sgs-testimonial-slider__dot:nth-of-type(2)::before' ].js, 'the button box is read at the resting dot the second layer is read at' );
	assert.notEqual( out.slots[ ownSlot ].js, out.slots[ `${ ownSlot }::before` ].js, 'not at the current dot its first layer is read at' );
	assert.equal( out.states[ ownSlot ], undefined, 'and in no state: the box is the same in every state' );
	assert.ok( ! ( ownSlot in out.layers ), 'the button is an element, never read as a layer' );
	assert.ok( ! ( '.sgs-testimonial-slider__dots > .sgs-testimonial-slider__dot:nth-of-type(2)' in out.slots ), 'only the first dot has its button read' );
} );

test( 'R100 negative control: with no dot layer the single own slot is read exactly as before', () => {
	const out = run( { dot: 'dotColour' } );
	assert.deepEqual( Object.keys( out.slots ), [ '.sgs-testimonial-slider__dots > .sgs-testimonial-slider__dot:nth-of-type(1)' ] );
} );

test( 'IN-079 fallback: with only the current dot named (one slot), the box is read at the current dot in its state, as before', () => {
	const only = controlSlots( { cfg: { dot: 'dotColour', dotLayer: 'current' }, e: { key: 'e' }, card: { key: 'card' }, m, finder: ( x ) => ( { tpl: x.key } ), settings: { dotColour: slots( '.d > .x:nth-of-type(1)::before' ) } } );
	assert.deepEqual( only.slots[ '.d > .x:nth-of-type(1)' ], only.slots[ '.d > .x:nth-of-type(1)::before' ] );
	assert.equal( only.states[ '.d > .x:nth-of-type(1)' ], 'current' );
} );
