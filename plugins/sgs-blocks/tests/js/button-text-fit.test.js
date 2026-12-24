/**
 * sgs/button's "Shrink to fit, smallest size" (src/shared/text-fit, booted by src/blocks/button/view.js) and its editor
 * control. jsdom lays nothing out, so the words' width is modelled: ten pixels of width per pixel of font size, in a box of
 * a set width.
 *
 * Negative controls: 'words that fit are left alone' fails if every button is shrunk; 'never below the smallest size' fails
 * if the floor is dropped; 'a button in a closed drawer' fails if a width of 0 shrinks the words; 'grows back' fails if the
 * fit is measured from the already-shrunk size; 'a button with the setting off' fails if the script boots every button.
 */

jest.mock( '../../src/components/DesignTokenPicker', () => ( {
	__esModule: true,
	default: () => null,
} ) );

const PER_PX = 10;
const CHOSEN = 16;

let boxes;
let frames;
let observers;
let realStyle;

const rect = ( width ) => ( { width } );

/** The label's font size as the stylesheet would resolve it: the fitted property, else the chosen size. */
function sizeOf( label ) {
	const own = label.hasAttribute( 'data-sgs-fitted' ) ? label.style.getPropertyValue( '--sgs-btn-fit-size' ) : '';
	if ( own.endsWith( 'rem' ) ) {
		return parseFloat( own ) * 16;
	}
	return own ? parseFloat( own ) : CHOSEN;
}

class FakeResizeObserver {
	constructor( callback ) {
		this.callback = callback;
		this.seen = new Set();
		observers.push( this );
	}
	observe( element ) {
		this.seen.add( element );
	}
	unobserve( element ) {
		this.seen.delete( element );
	}
}

const runFrames = () => {
	const due = frames;
	frames = [];
	due.forEach( ( fn ) => fn() );
};

/** Change the room every label has, and let the observer report it. */
function resize( width ) {
	document.querySelectorAll( '.sgs-button__label' ).forEach( ( label ) => boxes.set( label, width ) );
	observers.forEach( ( o ) =>
		o.callback( [ ...o.seen ].map( ( target ) => ( { target, contentRect: rect( width ) } ) ) )
	);
	runFrames();
}

beforeEach( () => {
	jest.resetModules();
	document.body.innerHTML = '';
	boxes = new Map();
	frames = [];
	observers = [];
	window.ResizeObserver = FakeResizeObserver;
	window.requestAnimationFrame = ( fn ) => frames.push( fn );
	realStyle = window.getComputedStyle.bind( window );
	jest.spyOn( window, 'getComputedStyle' ).mockImplementation( ( element, pseudo ) =>
		element.classList?.contains( 'sgs-button__label' )
			? { fontSize: `${ sizeOf( element ) }px`, position: element.dataset.position || 'static' }
			: realStyle( element, pseudo )
	);
	jest.spyOn( window.HTMLElement.prototype, 'getBoundingClientRect' ).mockImplementation( function () {
		return rect( boxes.get( this ) ?? 0 );
	} );
	window.Range.prototype.getBoundingClientRect = function () {
		const label = this.startContainer;
		// The model: the words take PER_PX times the font size, per 1 unit of `data-long`.
		return rect( sizeOf( label ) * PER_PX * Number( label.dataset.long || 1 ) );
	};
} );

afterEach( () => {
	jest.restoreAllMocks();
	delete window.Range.prototype.getBoundingClientRect;
} );

function button( { min = '14px', box = 200, long = 1, words = 'Become A Trade Customer', id = 'b' } = {} ) {
	const wrap = document.createElement( 'div' );
	wrap.innerHTML = `<a id="${ id }" class="sgs-button"${ min ? ` data-sgs-text-fit="${ min }"` : '' }><span class="sgs-button__label" data-long="${ long }">${ words }</span></a>`;
	document.body.appendChild( wrap );
	const element = wrap.firstChild;
	const label = element.firstChild;
	boxes.set( label, box );
	return { element, label };
}

const fitted = ( label ) => label.style.getPropertyValue( '--sgs-btn-fit-size' );

describe( 'fitting the words', () => {
	const load = () => require( '../../src/shared/text-fit' );

	it( 'leaves words that fit at their chosen size alone', () => {
		const { element, label } = button( { box: 160 } );
		load().watchTextFit( element );
		expect( label.hasAttribute( 'data-sgs-fitted' ) ).toBe( false );
		expect( fitted( label ) ).toBe( '' );
	} );

	it( 'shrinks just enough to fit', () => {
		const { element, label } = button( { box: 150 } );
		load().watchTextFit( element );
		expect( label.hasAttribute( 'data-sgs-fitted' ) ).toBe( true );
		expect( fitted( label ) ).toBe( '15px' );
	} );

	it( 'never goes below the smallest size, so longer words are left to be cut', () => {
		const { element, label } = button( { box: 100 } );
		load().watchTextFit( element );
		expect( fitted( label ) ).toBe( '14px' );
	} );

	it( 'takes the smallest size in any unit', () => {
		const { element, label } = button( { box: 100, min: '0.75rem' } );
		load().watchTextFit( element );
		expect( fitted( label ) ).toBe( '12px' );
	} );

	it( 'leaves words already at or under the smallest size alone', () => {
		const { element, label } = button( { box: 100, min: '18px' } );
		load().watchTextFit( element );
		expect( label.hasAttribute( 'data-sgs-fitted' ) ).toBe( false );
	} );

	it( 'leaves a label collapsed to the icon alone', () => {
		const { element, label } = button( { box: 1 } );
		label.dataset.position = 'absolute';
		load().watchTextFit( element );
		expect( label.hasAttribute( 'data-sgs-fitted' ) ).toBe( false );
	} );

	it( 'fits a button in a closed drawer when the drawer opens', () => {
		const { element, label } = button( { box: 0 } );
		load().watchTextFit( element );
		expect( label.hasAttribute( 'data-sgs-fitted' ) ).toBe( false );
		resize( 150 );
		expect( fitted( label ) ).toBe( '15px' );
	} );

	it( 'shrinks as room is lost and grows back as it returns, with one observer for every button', () => {
		const first = button( { box: 300, id: 'one' } );
		const second = button( { box: 300, id: 'two' } );
		const { watchTextFit } = load();
		watchTextFit( first.element );
		watchTextFit( second.element );
		expect( observers ).toHaveLength( 1 );
		resize( 150 );
		expect( [ fitted( first.label ), fitted( second.label ) ] ).toEqual( [ '15px', '15px' ] );
		resize( 155 );
		expect( fitted( first.label ) ).toBe( '15.5px' );
		resize( 300 );
		expect( first.label.hasAttribute( 'data-sgs-fitted' ) ).toBe( false );
		expect( fitted( second.label ) ).toBe( '' );
	} );

	it( 'refits when the words change', async () => {
		const { element, label } = button( { box: 160 } );
		load().watchTextFit( element );
		label.dataset.long = '2';
		label.textContent = 'A far longer set of words typed later';
		await Promise.resolve();
		runFrames();
		expect( fitted( label ) ).toBe( '14px' );
	} );

	it( 'gives the words back when it stops watching', () => {
		const { element, label } = button( { box: 150 } );
		const stop = load().watchTextFit( element );
		stop();
		expect( label.hasAttribute( 'data-sgs-fitted' ) ).toBe( false );
		expect( fitted( label ) ).toBe( '' );
	} );
} );

describe( 'the button view module', () => {
	it( 'fits a button that asks for it, and leaves a button with the setting off', () => {
		const on = button( { box: 150, id: 'on' } );
		const off = button( { box: 150, min: '', id: 'off' } );
		require( '../../src/blocks/button/view' );
		expect( fitted( on.label ) ).toBe( '15px' );
		expect( off.label.hasAttribute( 'data-sgs-fitted' ) ).toBe( false );
		expect( observers[ 0 ].seen.has( off.element ) ).toBe( false );
	} );
} );

describe( 'the editor control', () => {
	const render = ( extra ) => {
		// One registry's React for the whole render: each test starts with a reset registry.
		const React = require( 'react' );
		const { act } = React;
		const { createRoot } = require( 'react-dom/client' );
		const TypographyControls = require( '../../src/components/TypographyControls' ).default;
		const host = document.createElement( 'div' );
		const root = createRoot( host );
		act( () => {
			root.render(
				React.createElement( TypographyControls, {
					attributes: {},
					setAttributes: () => {},
					prefix: '',
					showSize: false,
					showWeight: false,
					showStyle: false,
					showLineHeight: false,
					showTextWrap: true,
					...extra,
				} )
			);
		} );
		const html = host.innerHTML;
		act( () => root.unmount() );
		return html;
	};

	it( 'appears beside Text wrap only for a block that opts in', () => {
		expect( render( { showTextShrink: true } ) ).toContain( 'Shrink to fit, smallest size' );
		expect( render( {} ) ).not.toContain( 'Shrink to fit, smallest size' );
	} );

	it( 'is opted into by the button, which declares the attribute', () => {
		const fs = require( 'fs' );
		const path = require( 'path' );
		const block = path.join( __dirname, '../../src/blocks/button' );
		const meta = JSON.parse( fs.readFileSync( path.join( block, 'block.json' ), 'utf8' ) );
		expect( meta.attributes.textShrinkMin ).toEqual( { type: 'string', default: '' } );
		expect( meta.supports.sgs.elements.button.attrMap[ 'input:text-shrink-min' ] ).toBe( 'textShrinkMin' );
		expect( fs.readFileSync( path.join( block, 'edit.js' ), 'utf8' ) ).toMatch( /\n\s+showTextShrink\n/ );
	} );
} );
