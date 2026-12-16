// The in-page finders of derived slots (Spec 48 FR-48-6), each a `js` finder run with the node's draft element as `root`
// (lib/part-derive.mjs decides which slot takes which): the drawing a graphic slot stands for (`graphicIn`), the box that only
// sizes one (`wrapperIn`) and the mark beside a form field's label (`markIn`). Each is carried as source text in the finder, so
// the functions stand alone, importing nothing.
export const GRAPHIC_TAGS = [ 'svg', 'img' ];

// In-page (a `js` finder, run with the node's draft element as `root`): the drawing a graphic slot reads. `owner` is the node's
// index: a drawing inside another node's element (stamped data-fill-owner by the read) is that node's. `repeated`: the first
// drawing when every drawing is a copy of one template element (the nearest data-dc-tpl at or above it), else only a lone one.
// `tag`: what the slot's calibrated element is. A slot of `img` reads a picture, an img or the `image-slot` custom element a draft
// draws one as (lib/fill-list-items.mjs::IMAGE_TAGS), never the svg arrow in a text link; a slot of `svg` reads an svg where the
// element holds one (an img where it holds none); any other slot reads either.
export function graphicIn( root, owner, repeated, tag ) {
	const shown = ( e ) => e.getClientRects().length > 0 && 'hidden' !== getComputedStyle( e ).visibility;
	// The element above the drawing that a read stamped: a stamp on the drawing itself may be this very finder's.
	const ownerOf = ( e ) => e.parentElement?.closest( '[data-fill-owner]' )?.getAttribute( 'data-fill-owner' );
	const found = ( selector ) => [ ...root.querySelectorAll( selector ) ].filter( ( e ) => shown( e ) && ! e.parentElement?.closest( 'svg' ) && String( owner ) === ownerOf( e ) );
	const all = 'img' === tag ? found( 'img, image-slot' ) : 'svg' === tag && found( 'svg' ).length ? found( 'svg' ) : found( 'svg, img' );
	if ( 1 === all.length ) {
		return all[ 0 ];
	}
	if ( ! repeated || ! all.length ) {
		return null;
	}
	const tplOf = ( e ) => e.closest( '[data-dc-tpl]' )?.getAttribute( 'data-dc-tpl' ) ?? null;
	const first = tplOf( all[ 0 ] );
	return null !== first && all.every( ( e ) => tplOf( e ) === first ) ? all[ 0 ] : null;
}

// In-page (a `js` finder, run with the node's draft element as `root`): the first shown leaf element whose words match `words`
// (a regular expression source, case-insensitive) inside a label or beside a form control. A hidden mark is not found, so a width
// that hides it reads nothing there.
export function markIn( root, words ) {
	const re = new RegExp( words, 'i' );
	const text = ( n ) => ( n.textContent || '' ).replace( /\s+/g, ' ' ).trim();
	const shown = ( n ) => n.getClientRects().length > 0 && 'hidden' !== getComputedStyle( n ).visibility;
	return [ ...root.querySelectorAll( '*' ) ].find( ( n ) => ! n.children.length && re.test( text( n ) ) && shown( n ) && ( n.closest( 'label' ) || n.parentElement?.querySelector( 'input, select, textarea, label' ) ) ) ?? null;
}

// The `js` finder for a mark slot.
export const markFinder = ( words ) => ( { js: `( root ) => ( ${ markIn.toString() } )( root, ${ JSON.stringify( words ) } )` } );

// In-page: the element a wrapper slot reads, the parent of the drawing `find` (graphicIn) picks when it holds that drawing
// alone and lies inside the node's element.
export function wrapperIn( root, owner, repeated, find, tag ) {
	const d = find( root, owner, repeated, tag );
	const p = d?.parentElement;
	return p && p !== root && root.contains( p ) && 1 === p.children.length ? p : null;
}

// The `js` finder for a wrapper slot of node `owner`.
export const wrapperFinder = ( owner, repeated, tag = null ) => ( { js: `( root ) => ( ${ wrapperIn.toString() } )( root, ${ JSON.stringify( String( owner ) ) }, ${ !! repeated }, ${ graphicIn.toString() }, ${ JSON.stringify( tag ) } )` } );

// The `js` finder for a graphic slot of node `owner`.
export const graphicFinder = ( owner, repeated, tag = null ) => ( { js: `( root ) => ( ${ graphicIn.toString() } )( root, ${ JSON.stringify( String( owner ) ) }, ${ !! repeated }, ${ JSON.stringify( tag ) } )` } );
