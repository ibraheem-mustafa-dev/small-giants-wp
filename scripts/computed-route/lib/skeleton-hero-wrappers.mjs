// The wrappers a split hero's draft puts between its own element and its two columns (Spec 48 section 3.4): the grid wrapper
// that lays the content column and the picture side by side, and the media wrapper that holds the picture inside that grid. The
// hero block draws both columns itself, so the skeleton dissolves the wrappers (rules.heroInner) and names each one on the hero
// node (`draftHostWrappers`, lib/skeleton-write-slots.mjs::hostSlot), where Fill reads their layout and folds it onto the
// hero's own settings (lib/fill-host-wrappers.mjs). Pure: reads the inventory model only.

// The grid and media wrappers of the hero element `hero`: { grid, media } (inventory elements), `media` null when the picture
// itself is the grid's cell, or null when the hero's picture has no worded column beside it. The grid wrapper is the nearest
// grid or flex row above the picture that also holds a worded element outside the picture's branch (the content column); the media
// wrapper is the grid's child that holds the picture, when that child is no picture. `m` is the inventory model (blockKids,
// words, byKey), `desc` an element's descendants, `isMedia` whether an element is the hero's own picture.
export function splitWrappers( { hero, m, desc, isMedia } ) {
	const shown = ( x ) => ! x.visible || Object.values( x.visible ).some( Boolean );
	const picture = desc( hero ).filter( ( k ) => isMedia( k ) ).find( shown ) ?? null;
	if ( ! picture ) {
		return null;
	}
	// A grid, or a flex row: an element that lays its children out side by side where it is drawn wide (a flex column or a plain block
	// stacks them).
	const lays = ( x ) => /grid/.test( x.display ?? '' ) || ( /flex/.test( x.display ?? '' ) && ! /column/.test( x.flexDirection ?? '' ) );
	const worded = ( x ) => [ x, ...desc( x ) ].some( ( k ) => m.words( k ) );
	for ( let branch = picture, up = m.byKey[ picture.parentKey ]; up && branch !== hero; branch = up, up = m.byKey[ up.parentKey ] ) {
		if ( up === hero ) {
			break;
		}
		if ( lays( up ) && m.blockKids( up ).some( ( s ) => s !== branch && shown( s ) && worded( s ) ) ) {
			return { grid: up, media: branch === picture ? null : branch };
		}
	}
	return null;
}
