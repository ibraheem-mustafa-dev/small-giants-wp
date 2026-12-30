/**
 * A bound product card pins its action group (the add-to-cart link or button, the first element of the group) to the
 * card bottom in ANY parent: a card grid, the Woo product template, or a plain container grid holding explicit cards.
 * The pin is `margin-top: auto` on `.product-card__add-to-cart`; the card body (`.product-card-body`) is the flex
 * column the margin pushes against, and the card itself is a full-height flex column whatever its parent.
 * Real input: the markup of Mama's Gifts cards, trimmed from the clone (a card directly in a `.sgs-container` grid).
 */
const fs = require( 'fs' );
const path = require( 'path' );

const CSS = fs
	.readFileSync( path.join( __dirname, '../../src/blocks/product-card/style.css' ), 'utf8' )
	.replace( /\/\*[\s\S]*?\*\//g, '' );

/** The declarations of every rule whose selector list reaches `el`, as `{ prop: value }` merged in source order. */
function declared( el ) {
	const out = {};
	const re = /([^{}]+)\{([^{}]*)\}/g;
	let m;
	while ( ( m = re.exec( CSS ) ) !== null ) {
		// Split on the list's own commas only, not those inside :not() / :has() / :is().
		const hit = m[ 1 ].split( /,(?![^()]*(?:\([^()]*\))?[^()]*\))/ ).map( ( s ) => s.trim() ).some( ( s ) => {
			try {
				return el.matches( s );
			} catch ( e ) {
				return false;
			}
		} );
		if ( hit ) {
			m[ 2 ].split( ';' ).map( ( d ) => d.trim() ).filter( Boolean ).forEach( ( d ) => {
				const i = d.indexOf( ':' );
				out[ d.slice( 0, i ).trim() ] = d.slice( i + 1 ).trim();
			} );
		}
	}
	return out;
}

const CARD = '<div class="product-card"><div class="product-card-body sgs-product-card__body"><h3 class="sgs-product-card__title"><a class="product-card__title-link" href="/p/">Zookies</a></h3><div class="price-row"></div><a class="sgs-button sgs-button--primary product-card__add-to-cart sgs-product-card__cta--primary" href="/p/">Pick flavours</a></div></div>';
const add = ( parentHtml ) => {
	document.body.innerHTML = parentHtml.replace( '%CARD%', CARD );
	return document.querySelector( '.product-card__add-to-cart' );
};

describe( 'a bound product card pins its action group in any parent', () => {
	it.each( [
		[ 'the card grid', '<div class="sgs-card-grid">%CARD%</div>' ],
		[ 'the Woo product template', '<ul class="wc-block-product-template"><li class="wc-block-product">%CARD%</li></ul>' ],
		[ 'a plain container grid (Mama\'s Gifts)', '<div class="wp-block-sgs-container sgs-container sgs-container--grid"><div class="sgs-container__inner">%CARD%</div></div>' ],
		[ 'a container with the card nested two levels down', '<section><div class="wp-block-sgs-container sgs-container"><div>%CARD%</div></div></section>' ],
		[ 'a bare card with no known parent', '<div>%CARD%</div>' ],
	] )( '%s: the action link has margin-top auto', ( name, html ) => {
		expect( declared( add( html ) )[ 'margin-top' ] ).toBe( 'auto' );
	} );

	it( 'the card fills its cell as a flex column and its body is the column the pin pushes against', () => {
		add( '<div class="wp-block-sgs-container sgs-container">%CARD%</div>' );
		const card = declared( document.querySelector( '.product-card' ) );
		expect( [ card.display, card[ 'flex-direction' ], card.height ] ).toEqual( [ 'flex', 'column', '100%' ] );
		const body = declared( document.querySelector( '.product-card-body' ) );
		expect( [ body.display, body[ 'flex-direction' ], body.flex ] ).toEqual( [ 'flex', 'column', '1' ] );
	} );

	it( 'controls: nothing else in the card is pinned, and a link outside a card is not', () => {
		add( '<div class="sgs-container">%CARD%</div>' );
		[ '.product-card__title-link', '.price-row', '.product-card-body', '.product-card' ].forEach( ( s ) => {
			expect( declared( document.querySelector( s ) )[ 'margin-top' ] ).toBeUndefined();
		} );
		document.body.innerHTML = '<div class="sgs-container"><a class="product-card__add-to-cart" href="/"></a></div>';
		expect( declared( document.querySelector( 'a' ) )[ 'margin-top' ] ).toBeUndefined();
	} );
} );
