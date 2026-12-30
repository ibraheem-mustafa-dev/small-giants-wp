// An accordion's search box and topic chips drawn inside the section above it (Spec 48 FR-48-8; a help page whose coloured title
// section ends with the search box and the chips, the answers following in the next section). The accordion prints its own filter at
// its top, so the clone would draw the box and the chips below that section's colour. The accordion's band settings (`filterBand*`)
// paint the filter as a strip of the section's own look across the whole screen, so the section above and the band read as one area:
//   the band      takes the section's fill and bottom line and the room below the filter as its bottom padding, with no top padding;
//   the section   keeps the room between its last own content and the filter as its bottom padding (at the first block's foot, so
//                 letters that hang below their line are not cut by a section that clips), and gives up its bottom line to the band;
//   the accordion's own section gives up its top padding, so the band meets the section above; the room that padding made is the
//                 margin above the count line, the first thing the draft draws there (scoped Custom CSS: the line has no margin setting).
// It applies where the draft draws every part of the filter's bar (the search box, the chips) inside the section directly before the
// accordion's own at every width read, and that section paints a fill; any other accordion is left as it is. The values that no
// longer equal the draft's are named in the divergence ledger, so Solve keeps them and the walker does not raise them.
import { setAttr } from './tree.mjs';
import { mediaRule, scopedCssPuts, TIER_RANGES } from './fill-width-gate.mjs';
import { nextId } from './ledger.mjs';
import { templateKey } from './fact-key.mjs';

export const HOW = 'filter-band';
const TIERS = [ [ 'desktop', 1440 ], [ 'tablet', 768 ], [ 'mobile', 375 ] ];
// The band's own spacing in the framework's stylesheet (assets/css/accordion-filter.css): the gap between the search box and the chips,
// and the margin under the bar.
export const BAR_GAP = 12;
export const BAR_MARGIN = 16;
const PX_TOL = 0.5;

const px = ( n ) => `${ Math.round( n * 100 ) / 100 }px`;
const num = ( v ) => ( Number.isFinite( parseFloat( v ) ) ? parseFloat( v ) : 0 );
const bottom = ( r ) => r.y + r.h;
const rootOf = ( rec ) => rec.targets.find( ( t ) => '' === ( t.slot ?? '' ) );
const CLEAR = /^(?:|transparent|rgba\(0, 0, 0, 0\))$/;

// A box setting's value at a tier: its own tier box, else the next wider one's (a flat box is every tier's).
const boxAt = ( value, tier ) => {
	const order = [ 'desktop', 'tablet', 'mobile' ];
	const flat = value && ! order.some( ( k ) => k in value );
	return flat ? value : order.slice( 0, order.indexOf( tier ) + 1 ).reduce( ( box, k ) => ( { ...box, ...( value?.[ k ] || {} ) } ), {} );
};

// The accordion's filter field is printed as a search-type input, for which some browsers draw their own clear cross. Where the
// draft's field is not a search-type input it draws none, so the rule that hides the browser's cross goes to the block's Custom CSS.
// facts: the draft's facts (lib/fact-record.mjs); rootComponent: the draft component a `Root` reference stands for.
export const CLEAR_CROSS_CSS = '& input[type=search]::-webkit-search-cancel-button{-webkit-appearance:none;appearance:none;display:none}';
export function filterClearCrossWrites( { nodes, flat, refOf, facts, rootComponent } ) {
	const out = { writes: [] };
	for ( const rec of nodes ) {
		const ref = rec.node?.draftFilter?.[ 'accordion-filter-search' ];
		const dc = 'Root' === ref?.dc ? rootComponent : ref?.dc;
		const field = ref ? facts?.elements?.[ templateKey( { dc, tpl: ref.tpl } ) ]?.template : null;
		if ( 'input' !== field?.tag || 'search' === String( field.attrs?.type ?? '' ).toLowerCase() ) {
			continue;
		}
		for ( const w of scopedCssPuts( flat[ rec.index ], { css: CLEAR_CROSS_CSS, label: 'No browser clear cross in the filter box', index: rec.index, why: 'filter field' } ) ) {
			const { before, after } = setAttr( flat[ rec.index ], { attr: w.attr, value: w.value, merge: 'replace' } );
			out.writes.push( { node: refOf( flat[ rec.index ] ), index: rec.index, block: rec.name, slot: '', prop: w.prop, attr: w.attr, before, after, widths: TIERS.map( ( [ , width ] ) => width ), how: HOW } );
		}
	}
	return out;
}

// The place the draft's layout rule gives a box: the `align-items` of the innermost read column (a flex box that stacks its children)
// round it, as a filterSearchAlign value. Null where no column is read round it or its rule names no side.
const PLACES = { start: 'left', 'flex-start': 'left', center: 'center', end: 'right', 'flex-end': 'right' };
function statedPlace( snaps, b ) {
	const round = ( { rect } ) => b.x >= rect.x - PX_TOL && b.x + b.w <= rect.x + rect.w + PX_TOL && b.y >= rect.y - PX_TOL && bottom( b ) <= bottom( rect ) + PX_TOL;
	const columns = snaps.filter( ( s ) => s && round( s ) && 'flex' === s.styles?.display && /^column/.test( s.styles[ 'flex-direction' ] ?? '' ) );
	const inner = columns.sort( ( x, y ) => x.rect.w * x.rect.h - y.rect.w * y.rect.h )[ 0 ];
	return PLACES[ inner?.styles[ 'align-items' ] ] ?? null;
}

// nodes: Fill's records; flat: the tree's nodes by index; refOf( node ); reads: Fill's draft reads; filter: { node, located } the
// accordion whose filter part-look read and its parts' draft boxes ({ part: { width: [ { box } ] } }), or null; scope: the surface;
// entries: the divergence ledger's; date. Returns { writes, notes, ledger }.
export function filterBandWrites( { nodes, flat, refOf, reads, filter, scope, entries = [], date = new Date().toISOString().slice( 0, 10 ) } ) {
	const out = { writes: [], notes: [], ledger: [] };
	const acc = filter && nodes.find( ( r ) => r.index === filter.node );
	if ( ! acc ) {
		return out;
	}
	const snap = ( rec, w ) => {
		const root = rec && rootOf( rec );
		const s = root ? reads.widths?.[ w ]?.[ root.id ] : null;
		return s && ! s.missing && s.rect ? s : null;
	};
	const box = ( part, w ) => {
		const b = filter.located?.[ part ]?.[ w ]?.[ 0 ]?.box;
		return b && b.w > 0 && b.h > 0 ? b : null;
	};
	const bar = ( w ) => [ box( 'searchwrap', w ) ?? box( 'search', w ), box( 'chips', w ) ].filter( Boolean );
	const holds = ( rect, b ) => b.y >= rect.y - PX_TOL && bottom( b ) <= bottom( rect ) + PX_TOL;
	// The accordion's own section and the one directly before it: the nearest ancestor with a section before it that holds the bar.
	const parentOf = ( rec ) => nodes.find( ( r ) => r.index === rec.parent ) ?? null;
	const before = ( rec ) => ( parentOf( rec ) ? nodes.filter( ( r ) => r.parent === rec.parent && r.index < rec.index ).at( -1 ) ?? null : null );
	const holdsBar = ( rec ) => !! rec && TIERS.every( ( [ , w ] ) => snap( rec, w ) && bar( w ).length && bar( w ).every( ( b ) => holds( snap( rec, w ).rect, b ) ) );
	let own = acc;
	while ( own && ! holdsBar( before( own ) ) ) {
		own = parentOf( own );
	}
	const above = own ? before( own ) : null;
	const fill = above ? flat[ above.index ].attributes?.backgroundColour : null;
	if ( ! above || ! fill || CLEAR.test( String( snap( above, 1440 ).styles?.[ 'background-color' ] ?? '' ) ) ) {
		return out;
	}
	const below = ( rec ) => nodes.filter( ( r ) => r.parent === rec.index ).flatMap( ( r ) => [ r, ...below( r ) ] );
	const leaves = below( above ).filter( ( r ) => ! nodes.some( ( k ) => k.parent === r.index ) );
	const m = {};
	for ( const [ tier, w ] of TIERS ) {
		const a = snap( above, w );
		const parts = bar( w );
		const top = Math.min( ...parts.map( ( b ) => b.y ) );
		const ends = leaves.map( ( r ) => snap( r, w )?.rect ).filter( ( r ) => r && r.h > 0 ).map( bottom );
		const line = num( a.styles?.[ 'border-bottom-width' ] );
		const search = box( 'searchwrap', w ) ?? box( 'search', w );
		const chips = box( 'chips', w );
		const count = box( 'count', w );
		const items = nodes.filter( ( r ) => r.parent === acc.index ).map( ( r ) => snap( r, w )?.rect ).filter( Boolean );
		m[ tier ] = {
			w, line, search, chips, count,
			top: ends.length ? top - Math.max( ...ends ) : null,
			bottom: bottom( a.rect ) - line - Math.max( ...parts.map( bottom ) ),
			between: search && chips ? chips.y - bottom( search ) - BAR_GAP : 0,
			rest: count ? count.y - bottom( a.rect ) : null,
			after: count && items.length ? Math.min( ...items.map( ( r ) => r.y ) ) - bottom( count ) : null,
			gap: num( snap( acc, w )?.styles?.[ 'row-gap' ] ),
		};
	}
	const ref = refOf( flat[ acc.index ] );
	if ( TIERS.some( ( [ t ] ) => null === m[ t ].top || m[ t ].top < -PX_TOL || m[ t ].bottom < -PX_TOL ) ) {
		out.notes.push( `${ ref } ${ acc.name }: the draft draws its search box and chips inside ${ refOf( flat[ above.index ] ) }, but other content of that section stands beside or below them, so no band is written` );
		return out;
	}
	const put = ( rec, attr, value, prop ) => {
		const { before, after } = setAttr( flat[ rec.index ], { attr, value, merge: 'replace' } );
		out.writes.push( { node: refOf( flat[ rec.index ] ), index: rec.index, block: rec.name, slot: '', prop, attr, before, after, widths: TIERS.map( ( [ , w ] ) => w ), how: HOW } );
	};
	const tiers = ( of ) => Object.fromEntries( TIERS.map( ( [ t ] ) => [ t, of( m[ t ], t ) ] ) );
	const look = flat[ above.index ].attributes;
	put( acc, 'filterBandBackground', fill, 'background-color' );
	put( acc, 'filterBandFullWidth', true, 'width' );
	put( acc, 'filterBandPadding', tiers( ( t ) => ( { top: '0px', right: '0px', bottom: px( Math.max( 0, t.bottom ) ), left: '0px' } ) ), 'padding' );
	if ( m.desktop.line > 0 ) {
		put( acc, 'filterBandBorderWidth', { top: '0px', right: '0px', bottom: px( m.desktop.line ), left: '0px' }, 'border-width' );
		look.borderColour && put( acc, 'filterBandBorderColour', look.borderColour, 'border-color' );
	}
	// The room between the search box and the chips beyond the bar's own gap is the chip row's top padding.
	if ( TIERS.some( ( [ t ] ) => m[ t ].between > PX_TOL ) ) {
		const had = flat[ acc.index ].attributes.filterChipsPadding;
		put( acc, 'filterChipsPadding', tiers( ( t, name ) => {
			const b = { top: '0px', right: '0px', bottom: '0px', left: '0px', ...boxAt( had, name ) };
			return { ...b, top: px( num( b.top ) + Math.max( 0, t.between ) ) };
		} ), 'padding-top' );
	}
	// A search box narrower than the chip row and centred over it.
	const centred = tiers( ( t ) => !! t.search && !! t.chips && t.search.w < t.chips.w - 1 && Math.abs( t.search.x + t.search.w / 2 - t.chips.x - t.chips.w / 2 ) <= 1 );
	if ( centred.desktop && undefined === flat[ acc.index ].attributes.filterSearchAlign ) {
		const align = { desktop: 'center' };
		let shown = 'center';
		for ( const [ tier, w ] of TIERS.slice( 1 ) ) {
			// A box as wide as its row stands the same however it is aligned, so its place is the one the draft's own layout rule gives it.
			const place = m[ tier ].search && m[ tier ].chips && m[ tier ].search.w >= m[ tier ].chips.w - 1 ? statedPlace( [ above, ...below( above ) ].map( ( r ) => snap( r, w ) ), m[ tier ].search ) : null;
			if ( place && place !== shown ) {
				align[ tier ] = shown = place;
			}
		}
		put( acc, 'filterSearchAlign', align, 'margin' );
	}
	const setSide = ( rec, side, value ) => {
		const had = flat[ rec.index ].attributes?.padding;
		put( rec, 'padding', tiers( ( t, name ) => ( { ...boxAt( had, name ), [ side ]: value( t ) } ) ), `padding-${ side }` );
	};
	// The room above the filter is the foot of the section, so the band starts where the section ends.
	const room = ( t ) => px( Math.max( 0, t.top ) );
	setSide( above, 'bottom', room );
	// The line goes at every device the section's own border is held for: a box saved per device keeps its devices.
	const ownBorder = look.borderWidth || {};
	m.desktop.line > 0 && put( above, 'borderWidth', TIERS.some( ( [ t ] ) => t in ownBorder )
		? Object.fromEntries( Object.entries( ownBorder ).map( ( [ t, b ] ) => [ t, { ...b, bottom: '0px' } ] ) )
		: { ...ownBorder, bottom: '0px' }, 'border-bottom-width' );
	// The section's bottom padding per width it differs at (one entry for all of them where it does not).
	const rooms = [ ...new Set( TIERS.map( ( [ t ] ) => room( m[ t ] ) ) ) ];
	const held = [
		...rooms.map( ( value ) => [ above, 'padding-bottom', value, rooms.length > 1 ? TIERS.filter( ( [ t ] ) => room( m[ t ] ) === value ).map( ( [ , w ] ) => w ) : null ] ),
		...( m.desktop.line > 0 ? [ [ above, 'border-bottom-width', '0px' ] ] : [] ),
	];
	// The count line takes the room the accordion's section made above it; without one that section keeps its padding.
	if ( own !== acc && TIERS.every( ( [ t ] ) => null !== m[ t ].rest ) ) {
		setSide( own, 'top', () => '0px' );
		held.push( [ own, 'padding-top', '0px' ] );
		const size = ( t ) => filter.sizes?.count?.[ m[ t ].w ];
		const rules = TIERS.map( ( [ t ] ) => [ t, [
			`margin-top: ${ px( m[ t ].rest - BAR_MARGIN - m[ t ].gap ) }`,
			...( null === m[ t ].after ? [] : [ `margin-bottom: ${ px( m[ t ].after - m[ t ].gap ) }` ] ),
			...( size( t ) ? [ `font-size: ${ px( size( t ) ) }` ] : [] ),
		].join( '; ' ) ] );
		const css = rules.map( ( [ t, body ] ) => mediaRule( TIER_RANGES[ t ], `& .sgs-accordion__count { ${ body }; }` ) ).join( ' ' );
		for ( const w of scopedCssPuts( flat[ acc.index ], { css, label: 'Count line under the filter band', index: acc.index, why: 'filter band' } ) ) {
			put( acc, w.attr, w.value, w.prop );
		}
	}
	const reason = `the search box and chips the draft draws at the foot of ${ refOf( flat[ above.index ] ) } are ${ ref }'s filter band, which paints that section's fill, bottom room and line`;
	for ( const [ rec, property, value, widths ] of held ) {
		const entry = { id: nextId( [ ...entries, ...out.ledger ] ), scope, node: refOf( flat[ rec.index ] ), state: '*', property, expected: { value }, reason, decided: `${ date } FR-48-8`, ...( widths ? { widths } : {} ) };
		entries.some( ( e ) => e.node === entry.node && e.property === property && e.reason === reason && String( e.widths ?? '' ) === String( widths ?? '' ) ) || out.ledger.push( entry );
	}
	out.notes.push( `${ ref } ${ acc.name }: ${ reason }` );
	return out;
}
