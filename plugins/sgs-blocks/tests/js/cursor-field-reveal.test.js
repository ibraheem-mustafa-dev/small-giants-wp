/**
 * Cursor-field `image-reveal` ring writer and reveal-mode emitter (Spec 38A FR-38A-34, FR-38A-47; build unit M5.11).
 *
 * The module boots on import, so each case mounts its DOM and then loads `fx-cursor-field.js` in isolation. The painted
 * radius, wash and ring are CSS; the live probe (scripts/motion-qa/probe-cursor-field.mjs --local) measures them in real
 * engines. This file proves what the scripts write: pixel positions on the ring layer, the resting point, the last position kept on leave, no opacity toggling
 * and no participants in reveal mode, and silence under reduced motion.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

const LIVE = 'data-sgs-ring-live';
const REDUCED = '(prefers-reduced-motion: reduce)';
const FINE = '(hover: hover) and (pointer: fine)';

let reduced;
let listeners;
let queue;
let nextId;

const flush = () => {
	const run = [ ...queue.values() ];
	queue.clear();
	run.forEach( ( fn ) => fn() );
};

function installMatchMedia() {
	listeners = [];
	window.matchMedia = jest.fn( ( query ) => ( {
		get matches() {
			return FINE === query || ( REDUCED === query && reduced );
		},
		addEventListener: ( type, fn ) => listeners.push( fn ),
		removeEventListener: ( type, fn ) => {
			listeners = listeners.filter( ( l ) => l !== fn );
		},
	} ) );
}

const BOX = { left: 0, top: 0, width: 400, height: 200, right: 400, bottom: 200 };
const RING = '<span class="sgs-motion-layer" data-sgs-layer="cursor-field-ring" aria-hidden="true"></span>';

function mount( type = 'image-reveal', box = BOX, ring = RING, attrs = '' ) {
	document.body.innerHTML = `<div id="t" ${ attrs } data-sgs-fx="cursor-field" data-sgs-cursor-field="${ type }"><p>Body</p>${ ring }</div>`;
	const el = document.getElementById( 't' );
	el.getBoundingClientRect = () => box;
	Object.defineProperty( el, 'offsetWidth', { value: 400, configurable: true } );
	Object.defineProperty( el, 'offsetHeight', { value: 200 } );
	jest.isolateModules( () => require( '../../src/shared/effects/fx-cursor-field.js' ) );
	return { el, layer: el.querySelector( '.sgs-motion-layer' ) };
}

// The box an entrance's 0.96 scale draws while the layout size stays 400 by 200.
const SCALED = { left: 8, top: 4, width: 384, height: 192, right: 392, bottom: 196 };
const REST = 'data-sgs-fx-cursor-field-rest-x="25" data-sgs-fx-cursor-field-rest-y="10"';
// SCALED is centred on 200, 100, the middle of a layout box that starts at 0, 0.
const restLocal = () => [ `${ Math.round( window.innerWidth * 0.25 ) }px`, `${ Math.round( window.innerHeight * 0.1 ) }px` ];
const local = ( el ) => [ 'x', 'y' ].map( ( axis ) => el.style.getPropertyValue( `--sgs-cursor-local-${ axis }` ) );

function pointer( el, type, x, y ) {
	const event = new MouseEvent( type, { clientX: x, clientY: y, bubbles: true } );
	Object.defineProperty( event, 'pointerType', { value: 'mouse' } );
	el.dispatchEvent( event );
}

beforeEach( () => {
	reduced = false;
	installMatchMedia();
	queue = new Map();
	nextId = 1;
	window.requestAnimationFrame = ( fn ) => {
		queue.set( nextId, fn );
		return nextId++;
	};
	window.cancelAnimationFrame = ( id ) => queue.delete( id );
} );

describe( 'cursor-field ring writer', () => {
	it( 'writes the pointer position in pixels inside the element, at three positions', () => {
		const { el, layer } = mount();
		[ [ 100, 25 ], [ 200, 150 ], [ 300, 50 ] ].forEach( ( [ x, y ] ) => {
			pointer( el, 'pointermove', x, y );
			flush();
			expect( layer.style.getPropertyValue( '--sgs-ring-x' ) ).toBe( `${ x }.0px` );
			expect( layer.style.getPropertyValue( '--sgs-ring-y' ) ).toBe( `${ y }.0px` );
		} );
	} );

	it( 'rests at the middle of the layout size under an entrance scale, then eases every move, the first included', () => {
		const { el, layer } = mount( 'image-reveal', SCALED );
		expect( local( el ) ).toEqual( [ '200px', '100px' ] );
		expect( layer.getAttribute( 'style' ) ).toBeNull();
		expect( layer.hasAttribute( LIVE ) ).toBe( false );
		flush();
		expect( layer.hasAttribute( LIVE ) ).toBe( true );
		expect( el.hasAttribute( LIVE ) ).toBe( true );
	} );

	it( 'keeps a stored rest point with a ring, measured in the layout box under an entrance scale', () => {
		const { el, layer } = mount( 'image-reveal', SCALED, RING, REST );
		expect( local( el ) ).toEqual( restLocal() );
		expect( layer.getAttribute( 'style' ) ).toBeNull();
		flush();
		expect( local( el ) ).toEqual( restLocal() );
	} );

	it( 'a field with no ring rests at the same points', () => {
		expect( local( mount( 'spotlight-mask', SCALED, '' ).el ) ).toEqual( [ '200px', '100px' ] );
		expect( local( mount( 'spotlight-mask', SCALED, '', REST ).el ) ).toEqual( restLocal() );
	} );

	it( 'the stylesheet stands the ring on the circle until the pointer moves', () => {
		const css = readFileSync( join( __dirname, '../../assets/css/fx-cursor-field.css' ), 'utf8' );
		const [ , rule ] = /^\.sgs-motion-layer\[data-sgs-layer="cursor-field-ring"\] \{([^}]*)\}/m.exec( css );
		expect( rule ).toContain( '--sgs-ring-x: var(--sgs-cursor-local-x);' );
		expect( rule ).toContain( '--sgs-ring-y: var(--sgs-cursor-local-y);' );
	} );

	it( 'on leave keeps ring and circle at the last position, still eased, so the next entry slides on from there', () => {
		const { el, layer } = mount();
		flush();
		el.dispatchEvent( new MouseEvent( 'mouseenter', { clientX: 100, clientY: 50 } ) );
		pointer( el, 'mousemove', 100, 50 );
		pointer( el, 'pointermove', 100, 50 );
		flush();
		el.dispatchEvent( new MouseEvent( 'pointerleave', { clientX: 210, clientY: 199 } ) );
		el.dispatchEvent( new MouseEvent( 'mouseleave', { clientX: 210, clientY: 199 } ) );
		flush();
		flush();
		expect( el.style.getPropertyValue( '--sgs-cursor-local-x' ) ).toBe( '100px' );
		expect( el.style.getPropertyValue( '--sgs-cursor-local-y' ) ).toBe( '50px' );
		expect( layer.style.getPropertyValue( '--sgs-ring-x' ) ).toBe( '100.0px' );
		expect( layer.hasAttribute( LIVE ) ).toBe( true );
		expect( el.hasAttribute( LIVE ) ).toBe( true );
	} );

	it( 'control: a glow with no ring leaves with the pointer', () => {
		const { el } = mount( 'glow', undefined, '' );
		el.dispatchEvent( new MouseEvent( 'mouseenter', { clientX: 100, clientY: 50 } ) );
		flush();
		el.dispatchEvent( new MouseEvent( 'mouseleave', { clientX: 210, clientY: 199 } ) );
		flush();
		expect( el.style.getPropertyValue( '--sgs-cursor-local-x' ) ).toBe( '210px' );
		expect( el.style.getPropertyValue( '--sgs-cursor-field-opacity' ) ).toBe( '0' );
	} );

	it( 'a resize before the first move writes the resting point again, one after it does not', () => {
		let report;
		window.ResizeObserver = class {
			constructor( fn ) {
				report = fn;
			}
			observe() {}
			disconnect() {
				report = () => {};
			}
		};
		const { el } = mount();
		const viewport = el.style.getPropertyValue( '--sgs-cursor-x' );
		delete window.ResizeObserver;
		Object.defineProperty( el, 'offsetWidth', { value: 300 } );
		report();
		expect( local( el ) ).toEqual( [ '150px', '100px' ] );
		expect( el.style.getPropertyValue( '--sgs-cursor-x' ) ).toBe( viewport );
		pointer( el, 'mousemove', 40, 50 );
		flush();
		report();
		expect( local( el ) ).toEqual( [ '40px', '50px' ] );
	} );

	it( 'ring and circle move with the easing they grow with, over the ring lag', () => {
		const css = readFileSync( join( __dirname, '../../assets/css/fx-cursor-field.css' ), 'utf8' );
		const easing = 'var(--sgs-cursor-field-radius-easing, cubic-bezier(0.16, 0.84, 0.32, 1))';
		[ '--sgs-reveal-x', '--sgs-reveal-y', '--sgs-ring-x', '--sgs-ring-y' ].forEach( ( name ) => {
			const [ , value ] = new RegExp( String.raw`^\s*${ name } var\(--sgs-cursor-field-ring-lag, \d+ms\) (.*?)[,;]$`, 'm' ).exec( css );
			expect( value ).toBe( easing );
		} );
	} );

	it( 'writes only custom properties on the layer', () => {
		const { el, layer } = mount();
		pointer( el, 'pointermove', 100, 50 );
		flush();
		const names = layer.getAttribute( 'style' ).split( ';' ).map( ( d ) => d.split( ':' )[ 0 ].trim() ).filter( Boolean );
		expect( names.length ).toBeGreaterThan( 0 );
		expect( names.every( ( n ) => n.startsWith( '--' ) ) ).toBe( true );
	} );

	it( 'writes nothing under reduced motion', () => {
		reduced = true;
		const { el, layer } = mount();
		pointer( el, 'pointermove', 100, 50 );
		flush();
		expect( layer.getAttribute( 'style' ) ).toBeNull();
	} );

	it( 'does nothing on an element with no ring layer', () => {
		document.body.innerHTML = '<div id="t" data-sgs-cursor-field="image-reveal"></div>';
		const el = document.getElementById( 't' );
		jest.isolateModules( () => require( '../../src/shared/effects/fx-cursor-field.js' ) );
		pointer( el, 'pointermove', 10, 10 );
		flush();
		expect( el.querySelector( '.sgs-motion-layer' ) ).toBeNull();
	} );
} );

describe( 'cursor-field reveal mode emitter', () => {
	it( 'never toggles the opacity property that the other field types hide with', () => {
		const { el } = mount();
		el.dispatchEvent( new MouseEvent( 'mouseenter', { clientX: 10, clientY: 10 } ) );
		el.dispatchEvent( new MouseEvent( 'mouseleave', { clientX: 10, clientY: 10 } ) );
		flush();
		expect( el.style.getPropertyValue( '--sgs-cursor-field-opacity' ) ).toBe( '' );
	} );

	it( 'control: a glow field is hidden at rest through that opacity property', () => {
		const { el } = mount( 'glow' );
		expect( el.style.getPropertyValue( '--sgs-cursor-field-opacity' ) ).toBe( '0' );
	} );

	it( 'marks no participants', () => {
		const { el } = mount();
		expect( el.querySelector( '[data-sgs-cursor-participant]' ) ).toBeNull();
	} );
} );
