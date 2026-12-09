// The space between a block's leading mark and the words it leads (Spec 48 FR-48-6). The draft spaces them with its host's
// flex gap (`<div style="display:flex;gap:12px"><span class="dash"></span>Our heritage</div>`); the block draws the mark on its
// root's `::before` and spaces it with the mark's own inline-end margin (a label's dotGap: margin-inline-end on the `::before`).
// So the mark's read at the leading layer takes the host's gap as its right margin, per width, where the host lays its
// children out in a row (display flex or inline-flex, not a column), its column gap is a length above zero, and the mark has
// no right margin of its own. Every other read is kept as it is.

const PX = /^(\d*\.?\d+)px$/;

// mark, host: { width: read } (lib/fill-resolve-state.mjs::snapsOf) of the mark's element and the host's own element. Returns
// the mark's reads with the gap added where it applies.
export function leadingGap( mark = {}, host = {} ) {
	return Object.fromEntries( Object.entries( mark ).map( ( [ w, s ] ) => {
		const h = host?.[ w ];
		const display = String( h?.layoutDisplay || h?.styles?.display || '' );
		const row = /flex$/.test( display ) && ! /column/.test( String( h?.styles?.[ 'flex-direction' ] ?? '' ) );
		const gap = PX.exec( String( h?.styles?.[ 'column-gap' ] ?? '' ).trim() );
		const own = parseFloat( String( s?.styles?.[ 'margin-right' ] ?? '0' ) ) || 0;
		return [ w, row && gap && Number( gap[ 1 ] ) > 0 && 0 === own ? { ...s, styles: { ...s.styles, 'margin-right': `${ gap[ 1 ] }px` } } : s ];
	} ) );
}
