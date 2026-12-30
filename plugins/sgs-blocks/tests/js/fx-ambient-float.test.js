/**
 * Ambient float (Spec 38A FR-38A-37): a Web Animations loop built from the computed custom properties and run through
 * the shared loop control. `@sgs/loop-control` is a webpack external with no jest mapping, so it is mapped virtually
 * onto the real source.
 */

jest.mock(
	'@sgs/loop-control',
	() => jest.requireActual( '../../src/shared/effects/loop-control' ),
	{ virtual: true }
);

const TABLET = '(max-width: 1023.98px)';
const MOBILE = '(max-width: 767.98px)';

let animations;
let observers;
let queries;
let reduced;
let props;
let style;

class FakeObserver {
	constructor( callback ) {
		this.callback = callback;
		observers.push( this );
	}

	observe() {}

	unobserve() {}

	report( el, isIntersecting ) {
		this.callback( [ { target: el, isIntersecting } ] );
	}
}

function fakeAnimation( keyframes, options ) {
	const animation = {
		keyframes,
		options,
		playState: 'running',
		pause: jest.fn( () => {
			animation.playState = 'paused';
		} ),
		play: jest.fn( () => {
			animation.playState = 'running';
		} ),
		cancel: jest.fn( () => {
			animation.playState = 'idle';
		} ),
	};
	animations.push( animation );
	return animation;
}

function query( text ) {
	if ( ! queries[ text ] ) {
		const q = {
			listeners: [],
			get matches() {
				return text.includes( 'reduced-motion' ) ? reduced : false;
			},
			addEventListener: ( type, listener ) =>
				q.listeners.push( listener ),
			removeEventListener: ( type, listener ) => {
				q.listeners = q.listeners.filter(
					( item ) => item !== listener
				);
			},
			fire: () =>
				q.listeners.slice().forEach( ( listener ) => listener() ),
		};
		queries[ text ] = q;
	}
	return queries[ text ];
}

/** One compositor frame: the transform the float animates, as `loop-transform.js` writes it. */
const tf = ( x, y, scale = 1, base = '' ) => ( {
	transform: `translate(${ x }, ${ y }) scale(${ scale })${
		base ? ` ${ base }` : ''
	}`,
} );

function mount( { effectToken = 'ambient-float', attrs = '' } = {} ) {
	document.body.innerHTML = `<div class="wp-block-sgs-container"><span data-sgs-fx="${ effectToken }" ${ attrs }></span><a href="#x">link</a></div>`;
	const root = document.body.firstElementChild;
	const el = root.querySelector( '[data-sgs-fx]' );
	el.animate = jest.fn( fakeAnimation );
	return { root, el };
}

const live = () => animations.filter( ( a ) => a.playState !== 'idle' );

beforeEach( () => {
	animations = [];
	observers = [];
	queries = {};
	reduced = false;
	props = {};
	style = { transform: 'none', scale: 'none' };
	window.IntersectionObserver = FakeObserver;
	window.matchMedia = jest.fn( query );
	window.getComputedStyle = jest.fn( () => ( {
		...style,
		getPropertyValue: ( name ) => props[ name ] || '',
	} ) );
	document.body.innerHTML = '';
} );

function boot() {
	// The module boots on import when the document is ready; run it again against the mounted DOM.
	jest.resetModules();
	require( '../../src/shared/effects/fx-ambient-float' );
}

describe( 'ambient float animation', () => {
	test( 'options come from the computed properties, with the phase as a negative delay', () => {
		props = {
			'--sgs-float-period': '6s',
			'--sgs-float-phase': '1500ms',
			'--sgs-float-easing': 'linear',
			'--sgs-float-direction': 'normal',
			'--sgs-float-travel': '20px',
		};
		const { el } = mount();
		boot();
		expect( el.animate ).toHaveBeenCalledTimes( 1 );
		const [ keyframes, options ] = el.animate.mock.calls[ 0 ];
		expect( options ).toEqual( {
			duration: 6000,
			delay: -1500,
			iterations: Infinity,
			direction: 'normal',
			easing: 'linear',
			fill: 'both',
		} );
		expect( keyframes ).toEqual( [
			tf( '0px', '0px' ),
			tf( '0px', '20px' ),
		] );
	} );

	test( 'empty properties fall back to the defaults, axis y', () => {
		const { el } = mount();
		boot();
		const [ keyframes, options ] = el.animate.mock.calls[ 0 ];
		expect( options.duration ).toBe( 4200 );
		expect( options.delay ).toBe( -0 );
		expect( options.easing ).toBe( 'ease-in-out' );
		expect( options.direction ).toBe( 'alternate' );
		expect( keyframes[ 1 ] ).toEqual( tf( '0px', '12px' ) );
	} );

	test( 'axis x animates only the x property', () => {
		const { el } = mount( {
			attrs: 'data-sgs-fx-ambient-float-axis="x"',
		} );
		boot();
		expect( el.animate.mock.calls[ 0 ][ 0 ] ).toEqual( [
			tf( '0px', '0px' ),
			tf( '12px', '0px' ),
		] );
	} );

	test( 'axis both builds ONE animation with both properties and a travel-y', () => {
		props = {
			'--sgs-float-travel': '10px',
			'--sgs-float-travel-y': '24px',
		};
		const { el } = mount( {
			attrs: 'data-sgs-fx-ambient-float-axis="both"',
		} );
		boot();
		expect( el.animate ).toHaveBeenCalledTimes( 1 );
		expect( el.animate.mock.calls[ 0 ][ 0 ] ).toEqual( [
			tf( '0px', '0px' ),
			tf( '10px', '24px' ),
		] );
	} );

	test( 'a scale range adds --sgs-float-s to the same animation; equal or absent values add nothing', () => {
		props = {
			'--sgs-float-travel': '10px',
			'--sgs-float-scale-from': '1',
			'--sgs-float-scale-to': '1.088',
		};
		const { el } = mount( {} );
		boot();
		expect( el.animate ).toHaveBeenCalledTimes( 1 );
		expect( el.animate.mock.calls[ 0 ][ 0 ] ).toEqual( [
			tf( '0px', '0px', 1 ),
			tf( '0px', '10px', 1.088 ),
		] );
	} );

	test( 'NEGATIVE CONTROL: no scale values means no --sgs-float-s', () => {
		props = { '--sgs-float-travel': '10px' };
		const { el } = mount( {} );
		boot();
		expect( el.animate.mock.calls[ 0 ][ 0 ] ).toEqual( [
			tf( '0px', '0px' ),
			tf( '0px', '10px' ),
		] );
	} );

	test( 'axis both with no travel-y uses the travel for y', () => {
		props = { '--sgs-float-travel': '10px' };
		const { el } = mount( {
			attrs: 'data-sgs-fx-ambient-float-axis="both"',
		} );
		boot();
		expect( el.animate.mock.calls[ 0 ][ 0 ][ 1 ] ).toEqual(
			tf( '10px', '10px' )
		);
	} );

	test( 'an authored transform that nothing animates is written after the float, so the float stays outside it', () => {
		props = { '--sgs-float-travel': '10px' };
		style.transform = 'matrix(0.97, 0.2, -0.2, 0.97, 0, 0)';
		const { el } = mount();
		boot();
		expect( el.animate.mock.calls[ 0 ][ 0 ] ).toEqual( [
			tf( '0px', '0px', 1, style.transform ),
			tf( '0px', '10px', 1, style.transform ),
		] );
	} );

	test( 'an element holding the motion transform channel keeps the registered-property run', () => {
		props = { '--sgs-float-travel': '10px' };
		style.transform = 'matrix(1, 0, 0, 1, 0, 0)';
		const { el } = mount( { attrs: 'data-sgs-mc="translate transform"' } );
		boot();
		expect( el.animate.mock.calls[ 0 ][ 0 ] ).toEqual( [
			{ '--sgs-float-y': '0px' },
			{ '--sgs-float-y': '10px' },
		] );
	} );

	test( 'the movement is divided by the scale the element already has, so it keeps its size', () => {
		props = { '--sgs-float-travel': '20px' };
		style.scale = '1.25';
		const { el } = mount();
		boot();
		expect( el.animate.mock.calls[ 0 ][ 0 ][ 1 ] ).toEqual(
			tf( '0px', '16px' )
		);
	} );

	test( 'built while the entrance still holds the element smaller, the movement is the stored travel at rest', () => {
		props = { '--sgs-float-travel': '12px', '--sgs-me-s': '0.8' };
		style.scale = '0.8';
		const { el } = mount();
		boot();
		expect( el.animate.mock.calls[ 0 ][ 0 ] ).toEqual( [
			tf( '0px', '0px' ),
			tf( '0px', '12px' ),
		] );
	} );

	test( 'a turned element floats straight along the screen axis', () => {
		props = { '--sgs-float-travel': '-10px' };
		style.rotate = '12deg';
		const { el } = mount();
		boot();
		expect( el.animate.mock.calls[ 0 ][ 0 ] ).toEqual( [
			{
				transform:
					'rotate(-12deg) translate(0px, 0px) rotate(12deg) scale(1)',
			},
			{
				transform:
					'rotate(-12deg) translate(0px, -10px) rotate(12deg) scale(1)',
			},
		] );
	} );

	test( 'NEGATIVE CONTROL: an element without ambient-float in data-sgs-fx is never animated', () => {
		const { el } = mount( { effectToken: 'sheen magnet' } );
		boot();
		expect( el.animate ).not.toHaveBeenCalled();
		expect( animations ).toHaveLength( 0 );
	} );

	test( 'a token list that includes ambient-float is animated', () => {
		const { el } = mount( { effectToken: 'sheen ambient-float' } );
		boot();
		expect( el.animate ).toHaveBeenCalledTimes( 1 );
	} );
} );

describe( 'pausing', () => {
	test( 'pauses and plays with focus inside the block', () => {
		const { root } = mount();
		boot();
		const [ animation ] = animations;
		root.querySelector( 'a' ).dispatchEvent(
			new FocusEvent( 'focusin', { bubbles: true } )
		);
		expect( animation.pause ).toHaveBeenCalledTimes( 1 );
		root.querySelector( 'a' ).dispatchEvent(
			new FocusEvent( 'focusout', { bubbles: true } )
		);
		expect( animation.play ).toHaveBeenCalledTimes( 1 );
	} );

	test( 'pauses off screen and plays on return', () => {
		const { el } = mount();
		boot();
		const [ animation ] = animations;
		observers[ observers.length - 1 ].report( el, false );
		expect( animation.playState ).toBe( 'paused' );
		expect( el.hasAttribute( 'data-sgs-loop-paused' ) ).toBe( true );
		observers[ observers.length - 1 ].report( el, true );
		expect( animation.playState ).toBe( 'running' );
	} );

	test( 'the pause button pauses and plays', () => {
		const { root } = mount( {
			attrs: 'data-sgs-fx-ambient-float-pause-control="true"',
		} );
		boot();
		const [ animation ] = animations;
		const button = root.querySelector( 'button.sgs-motion-pause' );
		button.click();
		expect( animation.playState ).toBe( 'paused' );
		button.click();
		expect( animation.playState ).toBe( 'running' );
	} );

	test( 'NEGATIVE CONTROL: no button without the pause-control attribute', () => {
		const { root } = mount();
		boot();
		expect( root.querySelector( 'button' ) ).toBeNull();
	} );
} );

describe( 'reduced motion and breakpoints', () => {
	test( 'reduced motion cancels the animation and clearing it rebuilds', () => {
		mount();
		boot();
		const [ first ] = animations;
		reduced = true;
		query( '(prefers-reduced-motion: reduce)' ).fire();
		expect( first.cancel ).toHaveBeenCalled();
		expect( live() ).toHaveLength( 0 );
		reduced = false;
		query( '(prefers-reduced-motion: reduce)' ).fire();
		expect( live() ).toHaveLength( 1 );
	} );

	test( 'does not animate at all when reduced motion is already on', () => {
		reduced = true;
		const { el } = mount();
		boot();
		expect( el.animate ).not.toHaveBeenCalled();
	} );

	test.each( [ TABLET, MOBILE ] )(
		'a change at %s rebuilds with the new period, keeping the phase',
		( breakpoint ) => {
			props = {
				'--sgs-float-period': '6000ms',
				'--sgs-float-phase': '900ms',
			};
			const { el } = mount();
			boot();
			const [ first ] = animations;
			props = {
				'--sgs-float-period': '3000ms',
				'--sgs-float-phase': '900ms',
			};
			query( breakpoint ).fire();
			expect( first.cancel ).toHaveBeenCalled();
			expect( el.animate ).toHaveBeenCalledTimes( 2 );
			expect( live() ).toHaveLength( 1 );
			expect( live()[ 0 ].options.duration ).toBe( 3000 );
			expect( live()[ 0 ].options.delay ).toBe( -900 );
		}
	);

	test( 'a rebuild while paused starts paused', () => {
		const { el } = mount();
		boot();
		observers[ observers.length - 1 ].report( el, false );
		query( TABLET ).fire();
		expect( live()[ 0 ].pause ).toHaveBeenCalled();
	} );
} );

describe( 'parsers', () => {
	test( 'time and length parsing', () => {
		const loop = require( '../../src/shared/effects/loop-control' );
		expect( loop.parseTime( '4200ms', 1 ) ).toBe( 4200 );
		expect( loop.parseTime( ' 4.2s ', 1 ) ).toBe( 4200 );
		expect( loop.parseTime( '', 7 ) ).toBe( 7 );
		expect( loop.parseTime( 'calc(1px)', 7 ) ).toBe( 7 );
		expect( loop.parseLength( '12px', '1px' ) ).toBe( '12px' );
		expect( loop.parseLength( 'url(x)', '1px' ) ).toBe( '1px' );
	} );
} );
