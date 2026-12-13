/**
 * The close-offset shape in the editor (src/components/CloseOffsetControl.js): the same per-tier resolve and clamp the PHP
 * render uses (includes/helpers-close-offset.php::sgs_close_offset_resolve), so the canvas and the page agree.
 */
import { closeOffsetAt, closeOffsetTransform } from '../../src/components/CloseOffsetControl';

describe( 'closeOffsetAt', () => {
	const value = {
		desktop: { x: 8, y: 4 },
		mobile: { x: 100, y: -100 },
	};

	it( 'reads each tier, a blank tier taking the tier above', () => {
		expect( closeOffsetAt( value, 'desktop' ) ).toEqual( { x: 8, y: 4 } );
		expect( closeOffsetAt( value, 'tablet' ) ).toEqual( { x: 8, y: 4 } );
	} );

	it( 'clamps to -40..40', () => {
		expect( closeOffsetAt( value, 'mobile' ) ).toEqual( { x: 40, y: -40 } );
	} );

	it( 'reads anything that is not a number as 0', () => {
		expect( closeOffsetAt( { desktop: { x: 'wide', y: null } } ) ).toEqual( { x: 0, y: 0 } );
		expect( closeOffsetAt( 'junk' ) ).toEqual( { x: 0, y: 0 } );
		expect( closeOffsetAt( undefined ) ).toEqual( { x: 0, y: 0 } );
	} );
} );

describe( 'closeOffsetTransform', () => {
	it( 'is the translate() the render prints, and empty at 0,0', () => {
		expect( closeOffsetTransform( { desktop: { x: 8, y: 4 } }, 'desktop' ) ).toBe( 'translate(8px,4px)' );
		expect( closeOffsetTransform( { desktop: { x: 0, y: 0 } }, 'desktop' ) ).toBe( '' );
		expect( closeOffsetTransform( {}, 'mobile' ) ).toBe( '' );
	} );
} );
