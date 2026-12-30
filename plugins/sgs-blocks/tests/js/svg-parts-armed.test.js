/**
 * svg-parts.js sets `data-sgs-svg-armed` in the tick it applies an entrance's from-states.
 */
import { bootSvgParts } from '../../src/shared/svg-parts/svg-parts';

const DOC = ( trigger ) =>
	JSON.stringify( {
		trigger,
		parts: [ { target: 'mark', fromOpacity: 0, duration: 300 } ],
	} );

function mount( trigger ) {
	document.body.innerHTML = `<span data-sgs-svg-parts='${ DOC(
		trigger
	) }'><svg><g id="mark"></g></svg></span>`;
	return document.querySelector( '[data-sgs-svg-parts]' );
}

describe( 'svg-parts armed attribute', () => {
	beforeEach( () => {
		window.matchMedia = jest.fn( () => ( { matches: false } ) );
		Element.prototype.animate = jest.fn( () => ( { cancel: jest.fn() } ) );
	} );

	it( 'arms with the first animate() on a load trigger', () => {
		const root = mount( 'load' );
		bootSvgParts();
		expect( root.hasAttribute( 'data-sgs-svg-armed' ) ).toBe( true );
		expect( Element.prototype.animate ).toHaveBeenCalled();
	} );

	it( 'on a visible trigger, stays unarmed (held hidden) until it scrolls into view, then arms as it plays', () => {
		let callback;
		window.IntersectionObserver = jest.fn( ( cb ) => {
			callback = cb;
			return { observe: jest.fn(), disconnect: jest.fn() };
		} );
		const root = mount( 'visible' );
		bootSvgParts();
		expect( root.hasAttribute( 'data-sgs-svg-parts-booted' ) ).toBe( true );
		expect( root.hasAttribute( 'data-sgs-svg-armed' ) ).toBe( false );
		// negative control: a logo below the fold is not revealed by the observer's first, off-screen delivery
		callback( [ { isIntersecting: false } ] );
		expect( root.hasAttribute( 'data-sgs-svg-armed' ) ).toBe( false );
		callback( [ { isIntersecting: true } ] );
		expect( root.hasAttribute( 'data-sgs-svg-armed' ) ).toBe( true );
	} );

	it( 'does not arm under reduced motion (the finished logo is never hidden)', () => {
		window.matchMedia = jest.fn( () => ( { matches: true } ) );
		const root = mount( 'load' );
		bootSvgParts();
		expect( root.hasAttribute( 'data-sgs-svg-armed' ) ).toBe( false );
	} );
} );

describe( 'svg-parts on an element holding several drawings', () => {
	const PARTS = JSON.stringify( {
		trigger: 'load',
		parts: [
			{
				target: 'mark',
				eachChild: true,
				stagger: 100,
				fromOpacity: 0,
				duration: 300,
				toFill: 'rgb(231, 215, 104)',
			},
			{ target: 'glow', copyShapeFrom: 'line', fromOpacity: 0 },
		],
	} );
	// Three drawings as a background saves them (one per device size), the middle one with a nested svg, and one
	// drawing that holds no named part.
	const drawing = ( prefix, shape, extra = '' ) =>
		`<svg><g id="${ prefix }-mark"><path></path><path></path></g><path id="${ prefix }-line" d="${ shape }"></path><path id="${ prefix }-glow"></path>${ extra }</svg>`;

	function mountDrawings() {
		document.body.innerHTML = `<div data-sgs-svg-parts='${ PARTS }'><div>${ drawing(
			'a',
			'M0 0'
		) }</div>${ drawing(
			'b',
			'M1 1',
			'<svg><g id="nested-mark"><path></path></g></svg>'
		) }${ drawing(
			'c',
			'M2 2'
		) }<svg><g id="other"><path></path></g></svg></div>`;
	}
	const fills = ( id ) =>
		Array.from( document.getElementById( id ).children ).map(
			( el ) => el.style.fill
		);
	const shape = ( id ) => document.getElementById( id ).getAttribute( 'd' );

	it( 'plays each part in every drawing, staggered within its own drawing, with the drawing\'s own shape', () => {
		window.matchMedia = jest.fn( () => ( { matches: false } ) );
		const calls = [];
		Element.prototype.animate = jest.fn( function ( frames, options ) {
			calls.push( { el: this, delay: options.delay } );
			return { cancel: jest.fn() };
		} );
		mountDrawings();
		bootSvgParts();
		[ 'a', 'b', 'c' ].forEach( ( prefix ) => {
			const marks = Array.from(
				document.getElementById( `${ prefix }-mark` ).children
			);
			expect(
				marks.map(
					( el ) => calls.find( ( call ) => call.el === el )?.delay
				)
			).toEqual( [ 0, 100 ] );
		} );
		expect( shape( 'a-glow' ) ).toBe( 'M0 0' );
		expect( shape( 'b-glow' ) ).toBe( 'M1 1' );
		expect( shape( 'c-glow' ) ).toBe( 'M2 2' );
		// The nested svg belongs to its outer drawing: its path is played once, not again as a drawing of its own.
		const nested = document.querySelector( '#nested-mark path' );
		expect( calls.filter( ( call ) => call.el === nested ) ).toHaveLength(
			1
		);
		// Two marks and one glow in each of the three drawings, and that nested path; the unrelated drawing is left alone.
		expect( calls ).toHaveLength( 10 );
	} );

	it( 'gives every drawing the end look under reduced motion', () => {
		window.matchMedia = jest.fn( () => ( { matches: true } ) );
		mountDrawings();
		bootSvgParts();
		[ 'a-mark', 'b-mark', 'c-mark' ].forEach( ( id ) =>
			expect( fills( id ) ).toEqual( [
				'rgb(231, 215, 104)',
				'rgb(231, 215, 104)',
			] )
		);
		expect( fills( 'other' ) ).toEqual( [ '' ] );
		expect( shape( 'c-glow' ) ).toBe( 'M2 2' );
	} );
} );
