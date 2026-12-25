/**
 * The testimonial slider's Endless loop switch (view.js). On, the row has clones and one dot per slide. Off, it stops at its ends:
 * one dot per resting position, Next returns to the first from the last, Previous stays on the first.
 *
 * jsdom lays nothing out, so the track and slide widths are stubbed: 300px slides, no gap, a track that holds `shown`.
 */

/**
 * @param {Object}  options
 * @param {boolean} options.loop  Whether the slider loops.
 * @param {number}  options.shown Slides the track holds.
 * @param {number}  options.total Slides there are.
 */
function build( { loop, shown, total = 6 } ) {
	const slide = ( i ) =>
		`<div class="sgs-testimonial-slider__slide" id="s${ i }">Quote ${ i }</div>`;
	const list = Array.from( { length: total }, ( _, i ) => i );
	document.body.innerHTML = `<div class="sgs-testimonial-slider" data-slides="${ shown }" data-autoplay="false"${ loop ? '' : ' data-loop="false"' }>
		<button class="sgs-testimonial-slider__arrow sgs-testimonial-slider__arrow--prev"></button>
		<div class="sgs-testimonial-slider__track">${ list.map( slide ).join( '' ) }</div>
		<button class="sgs-testimonial-slider__arrow sgs-testimonial-slider__arrow--next"></button>
		<div class="sgs-testimonial-slider__controls"><div class="sgs-testimonial-slider__dots">${ list
			.map( () => '<button class="sgs-testimonial-slider__dot"></button>' )
			.join( '' ) }</div></div>
	</div>`;
	Object.defineProperty(
		document.querySelector( '.sgs-testimonial-slider__track' ),
		'clientWidth',
		{ value: shown * 300 }
	);
	window.HTMLElement.prototype.getBoundingClientRect = () => ( {
		width: 300,
		height: 100,
		left: 0,
		right: 300,
		top: 0,
		bottom: 100,
	} );
	window.matchMedia = () => ( {
		matches: false,
		addEventListener() {},
		addListener() {},
	} );
	jest.isolateModules( () => {
		require( '../../src/blocks/testimonial-slider/view.js' );
	} );
}

const next = () =>
	document.querySelector( '.sgs-testimonial-slider__arrow--next' ).click();
const prev = () =>
	document.querySelector( '.sgs-testimonial-slider__arrow--prev' ).click();
const dots = () => [
	...document.querySelectorAll( '.sgs-testimonial-slider__dot' ),
];
const shownDots = () => dots().filter( ( d ) => ! d.hidden ).length;
const active = () =>
	dots().findIndex( ( d ) =>
		d.classList.contains( 'sgs-testimonial-slider__dot--active' )
	);
const offset = () =>
	document
		.querySelector( '.sgs-testimonial-slider__list' )
		.style.getPropertyValue( '--sgs-slider-offset' );
const clones = () => document.querySelectorAll( '[data-clone]' ).length;

test( 'off: three in view of six gives four dots, no clones, and Next goes back to the first after the last position', () => {
	build( { loop: false, shown: 3 } );
	expect( clones() ).toBe( 0 );
	expect( shownDots() ).toBe( 4 );
	next();
	next();
	next();
	expect( active() ).toBe( 3 );
	expect( offset() ).toBe( '-900px' );
	next();
	expect( active() ).toBe( 0 );
	expect( offset() ).toBe( '0px' );
} );

test( 'off: Previous stays on the first; two in view gives five dots and one in view six', () => {
	build( { loop: false, shown: 2 } );
	expect( shownDots() ).toBe( 5 );
	prev();
	expect( active() ).toBe( 0 );
	build( { loop: false, shown: 1 } );
	expect( shownDots() ).toBe( 6 );
} );

test( 'off: a row that shows every slide has one position', () => {
	build( { loop: false, shown: 3, total: 3 } );
	expect( shownDots() ).toBe( 1 );
	next();
	expect( offset() ).toBe( '0px' );
} );

test( 'on (the default): clones at both ends, a dot per slide, and Previous wraps to the last', () => {
	build( { loop: true, shown: 3 } );
	expect( clones() ).toBe( 6 );
	expect( shownDots() ).toBe( 6 );
	prev();
	expect( active() ).toBe( 5 );
} );
