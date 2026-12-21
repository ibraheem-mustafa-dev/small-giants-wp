// Applier: a draft drawer that scrolls its middle and keeps its ends in place. The draft's panel is a fixed flex column: a header row
// that does not shrink, a middle region (`flex: 1; min-height: 0; overflow-y: auto`) that scrolls, and a footer band outside the
// region, so the footer stays at the bottom while the list scrolls. The block does this with two settings it already has:
//   - sgs/nav-drawer `chromeSticky`: the dialog stops scrolling and the body becomes the scrolling area, the top row stays above it;
//   - sgs/container `pinEdge` 'bottom' on the footer's container: it sticks to the bottom of that scrolling body.
// Both are read from the draft's own flow (`facts.flow`, lib/apply-read.mjs::factsOf), never from a position the draft declares
// (the footer is `position: relative`, pinned only by the column it sits in).

const TIER_OF = { 1440: 'desktop', 768: 'tablet', 375: 'mobile' };
const OUT_OF_FLOW = /^(?:absolute|fixed)$/;

// A child that scrolls inside a flex column: it grows into the free height and scrolls its own overflow.
export const scrolls = ( kid ) => !! kid && /^(?:auto|scroll)$/.test( kid.oy ?? '' ) && Number( kid.g ) > 0 && ! OUT_OF_FLOW.test( kid.pos ?? '' );

export const column = ( box ) => !! box && /flex/.test( box.display ?? '' ) && 'column' === box.fd;

const drawn = ( facts ) => !! facts?.flow && facts.box?.w > 0 && facts.box?.h > 0;

// The widths a read element is drawn at.
const drawnAt = ( reads ) => Object.keys( reads ?? {} ).filter( ( w ) => drawn( reads[ w ] ) );

// True when the element's own flex column has a scrolling region among its in-flow children.
export const holdsScrollRegion = ( facts ) => !! facts && column( facts.flow?.own ) && ( facts.flow.own.kids ?? [] ).some( scrolls );

// True when the element is a flex-column child of a fixed panel that comes after the panel's scrolling region and does not shrink
// away from it: the footer band of a drawer.
export function isFooterBand( facts ) {
	const parent = facts?.flow?.parent;
	if ( ! column( parent ) || 'fixed' !== parent.pos ) {
		return false;
	}
	const kids = parent.kids ?? [];
	const self = kids[ parent.index ];
	return !! self && ! OUT_OF_FLOW.test( self.pos ?? '' ) && ! scrolls( self ) && 0 === Number( self.s ) && kids.slice( 0, parent.index ).some( scrolls );
}

// The nav drawer's `chromeSticky` item for the draft panel read at `draft` ({ width: facts }): on when the panel scrolls a middle
// region, at every width it is drawn.
export function chromeStickyItem( { draft, saved, block } ) {
	if ( 'sgs/nav-drawer' !== block ) {
		return [];
	}
	const widths = drawnAt( draft );
	if ( ! widths.length || ! widths.every( ( w ) => holdsScrollRegion( draft[ w ] ) ) ) {
		return [];
	}
	if ( true === saved?.chromeSticky ) {
		return [ { status: 'equal', prop: 'chromeSticky', why: 'the drawer already scrolls its body and keeps its top row in place' } ];
	}
	return [ {
		status: 'op',
		prop: 'chromeSticky',
		why: `the draft's panel scrolls a middle region (flex-grow, overflow-y auto) between its header and footer at ${ widths.join( ', ' ) }, so the body scrolls and the top row stays`,
		writes: [ { attr: 'chromeSticky', value: true } ],
		checks: [],
	} ];
}

// The container's `pinEdge` item for a footer band the draft keeps at the bottom of its panel: 'bottom' at each width the band is
// drawn there and pinned by its column, 'none' at a drawn width where it is not.
export function footerPinItem( { target, draft, live, saved, block } ) {
	if ( 'sgs/container' !== block ) {
		return [];
	}
	const widths = drawnAt( draft ).filter( ( w ) => TIER_OF[ w ] );
	const at = widths.filter( ( w ) => isFooterBand( draft[ w ] ) );
	if ( ! at.length ) {
		return [];
	}
	if ( at.every( ( w ) => 'sticky' === live?.[ w ]?.styles?.position && /px$/.test( live[ w ].styles.bottom ?? '' ) ) ) {
		return [ { status: 'equal', prop: 'position', why: 'the live block pins its bottom band' } ];
	}
	const pinEdge = Object.fromEntries( widths.map( ( w ) => [ TIER_OF[ w ], at.includes( w ) ? 'bottom' : 'none' ] ) );
	return [ {
		status: 'op',
		prop: 'position',
		why: `${ target.tpl } is the footer band of a fixed panel whose middle region scrolls, so it pins to the bottom at ${ at.join( ', ' ) }`,
		writes: [ { attr: 'pinEdge', value: pinEdge } ],
		checks: at.map( ( w ) => ( { width: Number( w ), prop: 'position', want: 'sticky' } ) ),
	} ];
}
