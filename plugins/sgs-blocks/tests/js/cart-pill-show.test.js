import {
	pillIconOn,
	pillIconObject,
	pillWordOn,
} from '../../src/blocks/cart/pill-show';

describe( 'cart pill icon and word per device', () => {
	it( 'reads a saved boolean icon as every device', () => {
		expect( pillIconOn( true, 'mobile' ) ).toBe( true );
		expect( pillIconOn( false, 'desktop' ) ).toBe( false );
		expect( pillIconOn( undefined, 'tablet' ) ).toBe( false );
	} );
	it( 'inherits an object icon up through the tiers', () => {
		const v = { desktop: true, mobile: false };
		expect( pillIconOn( v, 'tablet' ) ).toBe( true );
		expect( pillIconOn( v, 'mobile' ) ).toBe( false );
		expect( pillIconOn( { mobile: true }, 'desktop' ) ).toBe( false );
	} );
	it( 'keeps a saved boolean meaning when a device is edited', () => {
		expect( pillIconObject( true ) ).toEqual( { desktop: true } );
		expect( pillIconObject( { mobile: true } ) ).toEqual( { mobile: true } );
	} );
	it( 'shows the word unless a device hides it', () => {
		expect( pillWordOn( {}, 'mobile' ) ).toBe( true );
		expect( pillWordOn( undefined, 'desktop' ) ).toBe( true );
		expect( pillWordOn( { mobile: false }, 'mobile' ) ).toBe( false );
		expect( pillWordOn( { mobile: false }, 'tablet' ) ).toBe( true );
	} );
} );
