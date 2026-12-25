// A slider's arrows and dots are found by the handlers they call, not by where they sit (lib/skeleton-widgets.mjs finds them; here
// they are read). Mama's product reviews: the draft's two 52px arrows sit in the section's header row, outside the track the slider
// node is paired to, and call the slider's step handlers (onClick prev / next, which scroll trackRef). The skeleton gave the slider node
// no draftSlots for them, so Fill read none of the arrow looks (arrowSize 52, border, radius) and the block drew its default 44px
// arrows beside the track (MM-061, MM-062). The slider's arrow part is now read at those buttons, at the slots of every setting the
// framework DB places on the arrow part (lib/skeleton-current-slide.mjs::controlSlots). The arrow's placement (a header row, absolute)
// has no setting and is not written; the stage the block draws is not read from a header row.
// Inputs: a synthetic draft (tests/fixtures/skeleton-widgets/build.mjs) and Mama's real sgs/testimonial-slider record.
import test from 'node:test';
import assert from 'node:assert/strict';
import { N, find } from './fixtures/skeleton-widgets/build.mjs';
import { runWidgets } from './fix-skeleton-helper.mjs';
import { loadCalibration } from '../lib/cache.mjs';
import { controlSlots } from '../lib/skeleton-current-slide.mjs';
import { FIXTURE_RECORDS } from '../tools/record-fixtures.mjs';

const SLIDER = 'sgs/testimonial-slider';
const ARROW = '.sgs-testimonial-slider__stage > .sgs-testimonial-slider__arrow';
const LOGIC = `class Component {
	state = { rev: 0 };
	trackRef = React.createRef();
	step( dir ) { const t = this.trackRef.current; if ( ! t ) return; t.scrollTo( { left: t.scrollLeft + dir * 300 } ); }
	go( i ) { const t = this.trackRef.current; if ( ! t ) return; t.scrollTo( { left: i * 300 } ); }
	renderVals() {
		return {
			trackRef: this.trackRef,
			reviews: [ { text: 'Lovely cookies.', name: 'Ann' }, { text: 'Soft and filling.', name: 'Bo' }, { text: 'A kind gift.', name: 'Cy' } ],
			dots: [ 1, 2, 3 ],
			prev: () => this.step( -1 ),
			next: () => this.step( 1 ),
			goTo: () => this.go( 0 ),
		};
	}
}`;
const slides = N( 'article', { loop: { list: 'reviews', as: 'r', copies: 3 } }, [ N( 'p', { words: ( c ) => `text ${ c }`, text: 'r.text' } ), N( 'b', { words: ( c ) => `name ${ c }`, text: 'r.name' } ) ] );
const arrows = () => [ N( 'button', { click: 'prev', attrs: { 'aria-label': 'Previous' }, words: '←' } ), N( 'button', { click: 'next', attrs: { 'aria-label': 'Next' }, words: '→' } ) ];
// Header row: the title and the two arrows; the track below holds the slides; the dots sit below the track.
const page = ( { dots = false, arrowsInHeader = true } = {} ) => N( 'section', {}, [
	N( 'div', { style: 'display:flex' }, [ N( 'h2', { words: 'What mums say' } ), ...( arrowsInHeader ? [ N( 'div', { style: 'display:flex' }, arrows() ) ] : [] ) ] ),
	N( 'div', { ref: 'trackRef' }, [ slides ] ),
	...( arrowsInHeader ? [] : [ N( 'div', {}, arrows() ) ] ),
	...( dots ? [ N( 'div', { style: 'display:flex' }, [ N( 'button', { loop: { list: 'dots', as: 'd', copies: 3 }, click: 'goTo', attrs: { 'aria-label': 'Go to slide' } } ) ] ) ] : [] ),
] );
const real = loadCalibration( FIXTURE_RECORDS, SLIDER, 'mamas-munches-redesign' );
const CAL_SETTINGS = ( slug ) => ( SLIDER === slug ? real.settings : {} );
const run = ( root ) => {
	const r = runWidgets( root, LOGIC, { calSettings: CAL_SETTINGS } );
	const slider = find( r.skeleton, ( n ) => SLIDER === n.name )[ 0 ];
	return { r, slider, slots: slider?.draftSlots ?? {}, buttons: r.proposal.rows.filter( ( x ) => 'button' === x.tag ).map( ( x ) => x.key ) };
};

test( 'the arrows in the header row, outside the track, are the slider\'s arrow slots, read at the buttons that call the step handlers', () => {
	const { slider, slots, buttons } = run( page() );
	assert.ok( slider, 'no sgs/testimonial-slider node' );
	assert.equal( buttons.length, 2 );
	assert.deepEqual( slots[ `${ ARROW }:nth-of-type(1)` ], { tpl: buttons[ 0 ] }, 'the first arrow is the previous button' );
	assert.deepEqual( slots[ `${ ARROW }:nth-of-type(2)` ], { tpl: buttons[ 1 ] }, 'the second is the next button' );
} );

test( 'only the arrow elements are slots: nothing for the icon inside an arrow, and no row read from the header', () => {
	const { slots } = run( page() );
	assert.ok( Object.keys( slots ).every( ( p ) => ! /arrow-icon/.test( p ) ), JSON.stringify( Object.keys( slots ) ) );
	assert.equal( slots[ '.sgs-testimonial-slider__stage' ], undefined, 'the header row is not the slider\'s stage' );
} );

test( 'wherever the arrows sit they are found by what they call: beside the track they are the same slots', () => {
	const header = run( page() );
	const beside = run( page( { arrowsInHeader: false } ) );
	assert.deepEqual( Object.keys( beside.slots ).sort(), Object.keys( header.slots ).sort() );
	assert.deepEqual( beside.slots[ `${ ARROW }:nth-of-type(1)` ], { tpl: beside.buttons[ 0 ] } );
} );

test( 'the dots a loop copies are the slider\'s dot slots, the arrows stay the arrows', () => {
	const { slots, buttons } = run( page( { dots: true } ) );
	assert.ok( buttons.length >= 3 );
	const arrowKeys = Object.entries( slots ).filter( ( [ p ] ) => p.startsWith( ARROW ) ).map( ( [ , f ] ) => f.tpl );
	assert.equal( arrowKeys.length, 2, 'two arrows' );
	const dotSlots = Object.keys( slots ).filter( ( p ) => /__dots/.test( p ) );
	assert.ok( dotSlots.length > 0, `no dot slot: ${ JSON.stringify( Object.keys( slots ) ) }` );
	assert.ok( dotSlots.some( ( p ) => /::before$/.test( p ) && slots[ p ].js ), 'the dot is read as its layer, at the dot found by where the walker reads it' );
	assert.ok( Object.keys( slots ).includes( '.sgs-testimonial-slider__controls > .sgs-testimonial-slider__dots' ), 'the row holding the dots is the dots part' );
} );

test( 'control: a slider whose draft has no controls gets no control slots', () => {
	const bare = N( 'section', {}, [ N( 'div', { ref: 'trackRef' }, [ slides ] ) ] );
	const r = runWidgets( bare, LOGIC, { calSettings: CAL_SETTINGS } );
	const slider = find( r.skeleton, ( n ) => SLIDER === n.name )[ 0 ];
	assert.ok( ! slider || Object.keys( slider.draftSlots ?? {} ).every( ( p ) => ! p.startsWith( ARROW ) ) );
} );

test( 'an arrow the named setting does not place is read at the slot another setting of the arrow part places', () => {
	const arrow = ( key ) => ( { key, tag: 'button', parentKey: 'row', membership: [] } );
	const row = { key: 'row', tag: 'div', parentKey: 'slider' };
	const slider = { key: 'slider', tag: 'section', parentKey: null };
	const byKey = { row, slider };
	const m = { kids: () => [], byKey, isPart: () => false };
	const settings = {
		arrowColourBorder: { slot: '.s__stage > .s__arrow:nth-of-type(1)' },
		arrowSize: { slots: [ '.s__stage > .s__arrow:nth-of-type(1)', '.s__stage > .s__arrow:nth-of-type(2)' ] },
	};
	const finder = ( x ) => ( { js: x.key } );
	const read = ( partSettings ) => controlSlots( { cfg: { arrow: 'arrowColourBorder' }, e: slider, card: null, m, finder, settings, controls: [ arrow( 'a1' ), arrow( 'a2' ) ], partSettings } ).slots;
	assert.deepEqual( Object.keys( read( () => [ 'arrowSize' ] ) ).sort(), [ '.s__stage > .s__arrow:nth-of-type(1)', '.s__stage > .s__arrow:nth-of-type(2)' ] );
	assert.deepEqual( Object.keys( read( null ) ), [ '.s__stage > .s__arrow:nth-of-type(1)' ], 'control: the named setting alone places one arrow' );
} );

test( 'MUST FAIL: a track its controls scroll stops at its ends, so the block\'s endless loop is written off; a track a state key moves keeps it', () => {
	// The switch is filed under an effect (`fx:loop`), so the skeleton carries it among the settings it decided.
	assert.equal( run( page() ).slider.decided?.loopCarousel, false );
	const moved = LOGIC.replace( /step\( dir \) \{[^\n]*\n\tgo\( i \) \{[^\n]*\n/, 'step( dir ) { this.setState( { rev: ( this.state.rev + dir + 3 ) % 3 } ); }\n\tgo( i ) { this.setState( { rev: i } ); }\n' )
		.replace( 'trackRef: this.trackRef,', 'trackRef: this.trackRef,\n\t\t\tshift: `translateX(${ this.state.rev * -100 }%)`,' );
	assert.notEqual( moved, LOGIC );
	const root = page();
	const track = root.kids.find( ( k ) => 'trackRef' === k.o.ref );
	track.o.style = 'transform:{{ shift }}';
	track.o.holes = [ { id: 1, where: 'style:transform', expr: 'shift', path: 'shift' } ];
	const still = find( runWidgets( root, moved, { calSettings: CAL_SETTINGS } ).skeleton, ( n ) => SLIDER === n.name )[ 0 ];
	assert.ok( still, 'the state-moved track is still the slider' );
	assert.equal( { ...still.attributes, ...still.decided }.loopCarousel, undefined );
} );
