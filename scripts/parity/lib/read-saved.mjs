// The read of saved values on the walk's own live page (computed-route/lib/saved-shown.mjs names them; draft-live-walk.mjs
// `--read <file>` asks for them at its first state, at every width). Each wanted entry names a block by its ref class, an
// element inside it by its path (the block itself when empty, with a `::before` or `::after` layer) and one CSS property.
export const savedKey = ( w ) => `${ w.ref }|${ w.slot }|${ w.property }`;

// Runs in the page. wanted: [ { ref, slot, property, key } ]. Answers { key: { value, fontSize, ctx, inner } }; an element
// the page does not hold has no entry. Where the page holds the ref or the path more than once, the first one drawn is read.
// ctx: what decides how an alignment or spacing keyword paints. inner: for the block's own element, the property on the
// boxes the block draws inside it (its children and grandchildren that are no block of their own), since a composite block
// paints its box on an inner band.
export function readSavedInPage( wanted ) {
	const out = {};
	const block = /(?:^|\s)(?:cr-ref-|wp-block-sgs-)/;
	const own = ( e ) => [ ...e.children ].filter( ( c ) => ! block.test( c.getAttribute( 'class' ) ?? '' ) && c.getClientRects().length );
	const drawn = ( list ) => list.find( ( e ) => e.getClientRects().length ) ?? list[ 0 ] ?? null;
	for ( const w of wanted ) {
		const layer = /::(?:before|after)$/.exec( w.slot )?.[ 0 ] ?? null;
		const path = layer ? w.slot.slice( 0, -layer.length ) : w.slot;
		let found = [ ...document.getElementsByClassName( w.ref ) ];
		if ( path ) {
			found = found.flatMap( ( root ) => {
				try {
					return [ ...root.querySelectorAll( `:scope > ${ path }` ) ];
				} catch {
					return [];
				}
			} );
		}
		const el = drawn( found );
		if ( el ) {
			const styles = getComputedStyle( el, layer );
			const ctx = {};
			for ( const p of [ 'display', 'flex-wrap', 'flex-direction', 'direction' ] ) {
				ctx[ p ] = styles.getPropertyValue( p );
			}
			const inner = w.slot ? [] : own( el ).flatMap( ( c ) => [ c, ...own( c ) ] ).map( ( c ) => getComputedStyle( c ).getPropertyValue( w.property ) );
			out[ w.key ] = { value: styles.getPropertyValue( w.property ), fontSize: styles.fontSize, ctx, inner };
		}
	}
	return out;
}
