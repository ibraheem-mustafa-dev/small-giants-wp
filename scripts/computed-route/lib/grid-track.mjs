// A draft's grid of cards read per device (Spec 48 FR-48-61, FR-48-96): the kind of grid it declares (a fixed column count, or
// repeat(auto-fill|auto-fit, minmax(<minimum>, 1fr)) cards of a minimum width) and, at the three widths the inventory holds
// (desktop 1440, tablet 768, mobile 375), how many cards a row holds, the gap between them and the minimum card width that gives that
// row. Read from the holder element's own style and the cards' measured boxes, never from a name, so the shop's product list
// (lib/site-build-shop-options.mjs, which writes the theme's per-device grid settings) and a product page's related products
// (lib/template-piece-related.mjs, which writes the collection's minimum card width) read a draft's grid the same way.
// Pure: `index` is lib/template-piece-draft.mjs::inventoryIndex over a skeleton inventory; `listing` is the holder element of the cards.
export const WIDE = 1440;
export const TABLET = 768;
export const PHONE = 375;
export const GRID_TIERS = [ [ 'Desktop', WIDE ], [ 'Tablet', TABLET ], [ 'Mobile', PHONE ] ];
// The range the theme's minimum card width setting holds, and the widest gap it takes.
export const CARD_MIN = 120;
export const CARD_MAX = 480;
export const GAP_MAX = 64;

const shownAt = ( e, w ) => Boolean( e?.visible?.[ w ] );
const styleOf = ( e, prop ) => new RegExp( `(?:^|;)\\s*${ prop }\\s*:\\s*([^;]+)`, 'i' ).exec( e?.attrs?.style || '' )?.[ 1 ]?.trim() ?? null;
const no = ( why ) => ( { why } );
const yes = ( value, evidence, columns ) => ( { value, evidence, columns } );

// { kind, template, declaredMin, fixedCount } of a holder's grid: kind 'fixed' (repeat(n, ...), `fixedCount` n), 'auto'
// (repeat(auto-fill|auto-fit, ...)) or null, with the template text and the minimum width the draft declares in px.
export function gridKind( listing ) {
	const template = styleOf( listing, 'grid-template-columns' ) || '';
	const fixed = /^repeat\(\s*(\d+)\s*,/i.exec( template );
	const kind = fixed ? 'fixed' : /^repeat\(\s*auto-(?:fill|fit)\s*,/i.test( template ) ? 'auto' : null;
	const declared = /minmax\(\s*(?:min\(\s*100%\s*,\s*)?(\d+(?:\.\d+)?)px/i.exec( template );
	return { kind, template, declaredMin: declared ? Number( declared[ 1 ] ) : null, fixedCount: fixed ? Number( fixed[ 1 ] ) : null };
}

// One width of the holder: { W, count, cards, cardW, colGap, rowGap } from the shown cards' boxes (the first row is the cards sharing
// the top-most y), or { why }. `cardW`: the first row's widest card.
export function gridAt( { index, listing }, width ) {
	const box = listing?.box?.[ width ];
	const cards = listing ? index.children( listing.key ).map( ( k ) => index.byKey.get( k ) ).filter( ( c ) => shownAt( c, width ) && c.box?.[ width ]?.w > 0 && c.box[ width ].h > 0 ) : [];
	if ( ! listing ) {
		return no( 'the draft shows no listing of products' );
	}
	if ( ! box || cards.length < 2 ) {
		return no( `the listing shows fewer than two cards at ${ width }, so no row is measured` );
	}
	const at = ( c ) => c.box[ width ];
	const top = Math.min( ...cards.map( ( c ) => at( c ).y ) );
	const first = cards.filter( ( c ) => Math.abs( at( c ).y - top ) < 2 ).sort( ( x, y ) => at( x ).x - at( y ).x );
	const rest = cards.filter( ( c ) => ! first.includes( c ) );
	return {
		W: Math.round( box.w ), count: first.length, cards: cards.length, cardW: Math.max( ...first.map( ( c ) => at( c ).w ) ),
		colGap: first.length >= 2 ? Math.round( at( first[ 1 ] ).x - ( at( first[ 0 ] ).x + at( first[ 0 ] ).w ) ) : null,
		rowGap: rest.length ? Math.round( Math.min( ...rest.map( ( c ) => at( c ).y ) ) - Math.max( ...first.map( ( c ) => at( c ).y + at( c ).h ) ) ) : null,
	};
}

// The grid of a holder: { ...gridKind, tiers: { Desktop, Tablet, Mobile: gridAt } }.
export const gridOf = ( ev ) => ( { ...( ev.listing ? gridKind( ev.listing ) : { kind: null, template: '', declaredMin: null, fixedCount: null } ), tiers: Object.fromEntries( GRID_TIERS.map( ( [ name, width ] ) => [ name, gridAt( ev, width ) ] ) ) } );

// The whole numbers a minimum card width may take for `count` columns in `W` px with `gap` px between them, inside the theme's range:
// floor((W + gap) / (m + gap)) = count, so m lies above (W + gap) / (count + 1) - gap and at most (W + gap) / count - gap.
export const minInterval = ( W, count, gap ) => [ Math.max( Math.floor( ( W + gap ) / ( count + 1 ) - gap ) + 1, CARD_MIN ), Math.min( Math.floor( ( W + gap ) / count - gap ), CARD_MAX ) ];

// The roundest width in [ lo, hi ]: a multiple of 50, else 25, 10, 5, nearest the middle (the lower on a tie), else the middle.
export function roundest( lo, hi ) {
	const mid = ( lo + hi ) / 2;
	for ( const step of [ 50, 25, 10, 5 ] ) {
		const options = [];
		for ( let m = Math.ceil( lo / step ) * step; m <= hi; m += step ) {
			options.push( m );
		}
		if ( options.length ) {
			return options.sort( ( x, y ) => Math.abs( x - mid ) - Math.abs( y - mid ) || x - y )[ 0 ];
		}
	}
	return Math.round( mid );
}

const firstRow = ( r, width ) => `at ${ width } the listing (${ r.W }px wide) shows ${ r.count } card${ 1 === r.count ? '' : 's' } a row`;

// How many columns a holder's grid has at one tier, whichever kind of grid it is, as { columns, how } or { why }. `g`: gridOf's result,
// `name` the tier ('Desktop', 'Tablet', 'Mobile'). A row that wraps is full, so its cards are its columns. Where every card sits in the
// first row the draft draws too few to count, so the columns are the track count the card's own width gives: the grid's cards share its
// tracks, so (W + gap) / (cardW + gap) tracks, which holds whether or not the row is full. Fewer tracks than cards in the row means the
// cards do not share the tracks evenly, and nothing is counted.
export function columnsAt( g, name ) {
	const r = g.tiers[ name ];
	if ( r.why ) {
		return no( r.why );
	}
	if ( r.cards > r.count ) {
		return { columns: r.count, how: `${ r.count } columns` };
	}
	const columns = Math.round( ( r.W + r.colGap ) / ( r.cardW + r.colGap ) );
	return columns < r.count
		? no( `${ r.cards } cards of ${ r.cardW }px with ${ r.colGap }px gaps do not share the tracks of a ${ r.W }px grid at ${ Object.fromEntries( GRID_TIERS )[ name ] }` )
		: { columns, how: `${ columns } columns (the ${ r.cards } cards are ${ r.cardW }px wide, ${ r.colGap }px apart, in ${ r.W }px)` };
}

// The minimum card width of an auto-fill grid at one tier, as { value, evidence } or { why }. `g`: gridOf's result, `name` the tier
// ('Desktop', 'Tablet', 'Mobile'). A listing whose cards all sit in the first row (the draft shows few cards) does not say how many
// columns the grid holds by counting them, so the shop (`sparse` false) leaves it undecided. A related list draws few cards by
// design, so with `sparse` the columns are the track count columnsAt reads from the card's own width.
export function minWidthAt( g, name, { sparse = false } = {} ) {
	const r = g.tiers[ name ];
	const width = Object.fromEntries( GRID_TIERS )[ name ];
	if ( r.why ) {
		return no( r.why );
	}
	if ( 'auto' !== g.kind ) {
		return no( 'fixed' === g.kind ? `the draft's grid fixes its column count ("${ g.template }"), so no minimum card width decides it` : `the listing's grid template ("${ g.template || 'none' }") is neither a fixed count nor an auto-fill` );
	}
	if ( null === r.colGap ) {
		return no( `one card a row at ${ width }: no gap between two cards to read, so the minimum card width is not decided` );
	}
	if ( r.cards <= r.count && ! sparse ) {
		return no( `every card sits in the first row at ${ width } (${ r.cards } cards), so more columns than cards may fit and the minimum is not decided` );
	}
	const { columns, how, why } = columnsAt( g, name );
	if ( why ) {
		return no( why );
	}
	const [ lo, hi ] = minInterval( r.W, columns, r.colGap );
	if ( lo > hi ) {
		return no( `shop-columns-unsatisfiable: ${ how } in ${ r.W }px with a ${ r.colGap }px gap need a minimum card width the theme cannot hold (${ CARD_MIN }px to ${ CARD_MAX }px)` );
	}
	if ( null !== g.declaredMin && g.declaredMin >= lo && g.declaredMin <= hi ) {
		return yes( Math.round( g.declaredMin ), `the draft's grid declares a ${ g.declaredMin }px minimum, which gives the ${ how } it draws at ${ width } (${ r.W }px wide, ${ r.colGap }px gap)`, columns );
	}
	return yes( roundest( lo, hi ), `${ how } in ${ r.W }px with a ${ r.colGap }px gap at ${ width } come from any minimum from ${ lo }px to ${ hi }px; the roundest is written`, columns );
}

export { firstRow };
