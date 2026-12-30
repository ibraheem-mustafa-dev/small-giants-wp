/**
 * The step markers of `sgs/form`: a marker later than the current step is a disabled button with the plain cursor,
 * because `goToStep` only goes to the current step or an earlier one. The current and passed markers stay pressable,
 * and after going back the later ones close again.
 */

const fs = require( 'fs' );
const path = require( 'path' );

let mockStoreDef = null;
let mockCtx = null;

jest.mock(
	'@wordpress/interactivity',
	() => ( {
		store: ( name, def ) => {
			mockStoreDef = def;
			return def;
		},
		getContext: () => mockCtx,
		getElement: () => ( { ref: null } ),
		withSyncEvent: ( fn ) => fn,
	} ),
	{ virtual: true }
);
jest.mock( '@sgs/motion-state', () => ( {} ), { virtual: true } );

const form = path.resolve( __dirname, '../../src/blocks/form' );
const read = ( file ) => fs.readFileSync( path.join( form, file ), 'utf8' );

test( 'only a step later than the current one is locked, and going back locks it again', () => {
	require( path.join( form, 'view.js' ) );
	const locked = ( currentStep ) =>
		[ 0, 1, 2 ].map( ( stepIndex ) => {
			mockCtx = { stepIndex, currentStep };
			return mockStoreDef.state.isStepLocked;
		} );
	expect( locked( 0 ) ).toEqual( [ false, true, true ] );
	expect( locked( 2 ) ).toEqual( [ false, false, false ] );
	expect( locked( 1 ) ).toEqual( [ false, false, true ] );
} );

test( 'the marker button is bound to that state and takes the plain cursor while disabled', () => {
	const button = /<button[^<]*?class="sgs-form__progress-step"[\s\S]*?<\/button>/.exec(
		read( 'render.php' ).replace( /<\?php[\s\S]*?\?>/g, '' )
	);
	expect( button[ 0 ] ).toContain(
		'data-wp-bind--disabled="state.isStepLocked"'
	);
	expect( read( 'style.css' ) ).toMatch(
		/\.sgs-form__progress-step:disabled\s*\{[^}]*cursor:\s*default;/
	);
} );
