// A list whose rows the draft spaces by their own padding and draws a line on, where the block spaces its rows by one gap and draws its
// lines through its Separators setting (data/part-look-modes.json, a block's `itemList`): the basket panel's lines. From the located
// rows and list:
//   - the gap setting is the list's own row gap (a flex or grid list) plus a row's bottom padding, bottom line and top padding, so two rows
//     stand as far apart as the draft draws them;
//   - the list's padding gains the first row's top padding, which no row of the block draws;
//   - the element that follows the rows (`follows`: its margin setting) keeps its distance from the last row, less the gap the list now
//     puts above it;
//   - every further element the draft places after the rows (`then`: its selector) keeps its own distance too, as a rule of the block's
//     Custom CSS (no setting spaces it): from the last row where it stands straight after the rows, and from the element before it where
//     that one is drawn, whose holding box (`follows.holder`) then takes no bottom padding of its own (`follows.holderPadding`);
//   - the line between rows is written to the Separators setting. The draft's rows each carry it, the last one too, so the setting also
//     takes its outer line at the end; where the block offers no outer-lines choice (supports.sgs.separators.<setting>.edges) that line is
//     a gap row.
// Rows with no padding of their own, rows that differ, or fewer than two rows write nothing. Pure: reads in, { writes, gaps, settings }
// out, in lib/part-look-modes.mjs::evaluateModes' shape, `rules` in lib/fill-part-layout.mjs::partLayouts' shape, and `used`: the row's sides these settings took, which no later writer states
// again (`unusedLooks`).
import { judgedCopies } from './per-width.mjs';
import { parseColour, snapColour, toHex } from './normalise.mjs';

const WIDTHS = [ 1440, 768, 375 ];
const TIERS = { 1440: 'desktop', 768: 'tablet', 375: 'mobile' };
const px = ( v ) => parseFloat( v ) || 0;
const text = ( n ) => `${ Math.round( n * 100 ) / 100 }px`;
const json = ( v ) => JSON.stringify( v );

// A tier object written only where a tier differs from the one above it.
const tiers = ( byWidth, form ) => {
	const out = {};
	let above = null;
	for ( const w of WIDTHS ) {
		if ( undefined !== byWidth[ w ] && json( byWidth[ w ] ) !== above ) {
			out[ TIERS[ w ] ] = form( byWidth[ w ] );
			above = json( byWidth[ w ] );
		}
	}
	return out;
};

// The block's Separators support for its lines setting (`supports.sgs.separators` in the framework DB), or null where it draws no row line.
const linesOf = ( db, block, attr ) => {
	const sgs = JSON.parse( db.prepare( "SELECT support_value FROM block_supports WHERE block_slug = ? AND support_name = 'sgs'" ).get( block )?.support_value ?? 'null' );
	const declared = sgs?.separators?.[ attr ];
	return declared?.axes?.includes( 'row' ) ? declared : null;
};

// One width's rows as one shape, or null where there are fewer than two, or their padding or line differ.
function shapeOf( rows ) {
	if ( rows.length < 2 ) {
		return null;
	}
	const each = rows.map( ( { styles: s } ) => {
		const width = 'none' === s[ 'border-bottom-style' ] ? 0 : px( s[ 'border-bottom-width' ] );
		return { top: px( s[ 'padding-top' ] ), bottom: px( s[ 'padding-bottom' ] ), line: width ? { width, style: s[ 'border-bottom-style' ], colour: s[ 'border-bottom-color' ] } : null };
	} );
	return each.every( ( e ) => json( e ) === json( each[ 0 ] ) ) ? each[ 0 ] : null;
}

// spec: { item, list, gap, padding, lines, follows: { part, margin, holder, holderPadding, holderWhen }, then: [ { part, selector } ] }. writes: the block's look writes (the list padding and the
// follower's margin they already hold are added to). db: the framework DB (for the outer-lines choice).
export function itemSpacing( { block, spec, reads, writes = [], snapshot = null, db } ) {
	const out = { writes: [], gaps: [], settings: {}, rules: [], used: null };
	if ( ! spec ) {
		return out;
	}
	const at = {};
	for ( const w of WIDTHS ) {
		const shape = shapeOf( reads[ spec.item ]?.[ w ] || [] );
		const list = reads[ spec.list ]?.[ w ]?.[ 0 ]?.styles;
		if ( shape && list && shape.top + shape.bottom > 0 ) {
			const flex = /flex|grid/.test( String( list.display ) );
			at[ w ] = { ...shape, gap: ( flex ? px( list[ 'row-gap' ] ) : 0 ) + shape.bottom + ( shape.line?.width ?? 0 ) + shape.top, listTop: px( list[ 'padding-top' ] ) + shape.top, listGap: flex ? px( list[ 'row-gap' ] ) : 0, after: px( reads[ spec.follows?.part ]?.[ w ]?.[ 0 ]?.styles?.[ 'margin-top' ] ), led: !! reads[ spec.follows?.part ]?.[ w ]?.[ 0 ], then: ( spec.then ?? [] ).map( ( t ) => { const s = reads[ t.part ]?.[ w ]?.[ 0 ]?.styles; return s ? px( s[ 'margin-top' ] ) : null; } ) };
		}
	}
	if ( ! Object.keys( at ).length ) {
		return out;
	}
	const held = ( attr ) => writes.find( ( x ) => x.attr === attr )?.value ?? {};
	const write = ( attr, value, evidence, extra = {} ) => {
		out.writes.push( { attr, value, part: null, property: '(content)', mode: true, evidence, draft: {}, ...extra } );
		out.settings[ attr ] = { code: 'written' };
	};
	const pick = ( key ) => Object.fromEntries( Object.entries( at ).map( ( [ w, a ] ) => [ w, a[ key ] ] ) );
	const said = `the draft's ${ spec.item } rows are padded and lined themselves`;
	write( spec.gap, tiers( pick( 'gap' ), text ), `${ said }, so the block's one gap between rows holds both paddings and the line` );
	const padding = { ...held( spec.padding ) };
	for ( const [ tier, top ] of Object.entries( tiers( pick( 'listTop' ), text ) ) ) {
		padding[ tier ] = { ...( padding[ tier ] ?? {} ), top };
	}
	write( spec.padding, padding, `${ said }: the first row's top padding is the list's` );
	if ( spec.follows && Object.values( at ).some( ( a ) => a.after ) ) {
		const margin = { ...held( spec.follows.margin ) };
		// Below the last row the draft has its padding, its line, the list's gap and the follower's own margin.
		const tops = Object.fromEntries( Object.entries( at ).map( ( [ w, a ] ) => [ w, Math.max( 0, a.after + a.listGap + a.bottom + ( a.line?.width ?? 0 ) - a.gap ) ] ) );
		for ( const [ tier, top ] of Object.entries( tiers( tops, text ) ) ) {
			margin[ tier ] = { ...( margin[ tier ] ?? {} ), top };
		}
		write( spec.follows.margin, margin, `${ said }: the ${ spec.follows.part } keeps its distance from the last row` );
	}
	// The element before a further one, where it is drawn: the box the block prints it in, and whether the draft draws it at a width.
	let ahead = spec.follows?.holder ? { box: spec.follows.holder, drawn: ( a ) => a.led, lead: true } : null;
	const rule = ( sel, byWidth ) => out.rules.push( { layout: 'item-list', sel, css: Object.fromEntries( Object.entries( byWidth ).map( ( [ w, v ] ) => [ w, { 'margin-top': text( v ) } ] ) ) } );
	for ( const [ i, t ] of ( spec.then ?? [] ).entries() ) {
		const drawn = Object.entries( at ).filter( ( [ , a ] ) => null !== a.then[ i ] );
		if ( ! drawn.length ) {
			continue;
		}
		const fromRows = Object.fromEntries( drawn.map( ( [ w, a ] ) => [ w, a.then[ i ] + a.listGap + a.bottom + ( a.line?.width ?? 0 ) - a.gap ] ) );
		Object.values( fromRows ).some( Boolean ) && rule( t.selector, fromRows );
		const fromAhead = Object.fromEntries( drawn.map( ( [ w, a ] ) => [ w, ahead?.drawn( a ) ? a.then[ i ] + a.listGap - a.gap : fromRows[ w ] ] ) );
		if ( ahead && json( fromAhead ) !== json( fromRows ) ) {
			rule( `${ ahead.box }:not([hidden]) + ${ t.selector }`, fromAhead );
			if ( ahead.lead && spec.follows.holderPadding ) {
				write( spec.follows.holderPadding, tiers( Object.fromEntries( Object.keys( at ).map( ( w ) => [ w, 0 ] ) ), ( v ) => ( { bottom: text( v ) } ) ), `${ said }: the ${ t.part } keeps its distance from the ${ spec.follows.part }, so the box holding that adds none below it`, { adds: true, when: spec.follows.holderWhen } );
			}
		}
		ahead = { box: t.selector, drawn: ( a ) => null !== a.then[ i ] };
	}
	const lined = Object.entries( at ).filter( ( [ , a ] ) => a.line );
	const set = linesOf( db, block, spec.lines );
	// The row's top and bottom padding are in the gap and the list's padding, and its bottom line in the Separators setting.
	out.used = { part: spec.item, padding: [ 'top', 'bottom' ], line: lined.length && set ? [ 'bottom' ] : null };
	if ( lined.length && set ) {
		const [ , first ] = lined[ 0 ];
		const c = parseColour( first.line.colour );
		const hex = c ? toHex( c ) : first.line.colour;
		const colour = snapshot ? snapColour( hex, snapshot, { log: [], where: spec.lines } )?.value ?? hex : hex;
		write( spec.lines, { row: { style: first.line.style, width: tiers( Object.fromEntries( lined.map( ( [ w, a ] ) => [ w, a.line.width ] ) ), text ), colour }, ...( set.edges ? { edges: 'end' } : {} ) }, `${ said } with a line on their bottom edge` );
		set.edges || out.gaps.push( { block, setting: spec.lines, what: 'the draft also draws the line under the last row, and the block offers no outer-lines choice for it (supports.sgs.separators edges)', evidence: `${ text( first.line.width ) } ${ first.line.style } ${ hex }` } );
	}
	return out;
}

const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const sided = ( v ) => ( v && 'object' === typeof v ? v : Object.fromEntries( SIDES.map( ( n ) => [ n, v ] ) ) );
const without = ( draft, taken ) => Object.fromEntries( Object.entries( draft ?? {} ).map( ( [ w, v ] ) => [ w, null === v || undefined === v ? v : { ...sided( v ), ...Object.fromEntries( taken.map( ( n ) => [ n, 0 ] ) ) } ] ) );
const nothingLeft = ( draft ) => Object.values( draft ).every( ( v ) => ! v || SIDES.every( ( n ) => ! px( v[ n ] ) ) );

// The part looks (lib/fill-part-look.mjs::cssLooksOf) less what a setting already took (`used`, from itemSpacing): a taken side is
// zero in the look, a look with no side left is marked `usedAll` (written only where the block's own stylesheet paints that side), and
// the colour and style of a line wholly taken are marked `used` (no line is left for them to paint).
//
// `taken` ([ { part, property: 'padding-bottom' } ]) lists the sides a box mode wrote into a setting of its own (lib/part-look-modes.mjs
// `from.sides`): each is zero in that box look of the part, and of any part read from the same draft elements (`reads`).
export function unusedLooks( looks, used, taken = [], reads = {} ) {
	const elements = ( part ) => json( judgedCopies( reads[ part ] ).map( ( i ) => i.key ) );
	const sameElement = ( a, b ) => a === b || ( !! judgedCopies( reads[ a ] ).length && elements( a ) === elements( b ) );
	looks = taken.length ? looks.map( ( l ) => {
		const sides = 'rest' === ( l.state ?? 'rest' ) ? taken.filter( ( t ) => t.property.startsWith( `${ l.property }-` ) && sameElement( l.part, t.part ) ).map( ( t ) => t.property.slice( l.property.length + 1 ) ).filter( ( n ) => SIDES.includes( n ) ) : [];
		if ( ! sides.length ) {
			return l;
		}
		const draft = without( l.draft, sides );
		return { ...l, draft, ...( nothingLeft( draft ) ? { usedAll: true } : {} ) };
	} ) : looks;
	if ( ! used ) {
		return looks;
	}
	const mine = ( l ) => l.part === used.part && 'rest' === ( l.state ?? 'rest' );
	const widthLeft = ! used.line || looks.some( ( l ) => mine( l ) && 'border-width' === l.property && ! nothingLeft( without( l.draft, used.line ) ) );
	return looks.map( ( l ) => {
		const taken = ! mine( l ) ? null : 'padding' === l.property ? used.padding : used.line && 'border-width' === l.property ? used.line : null;
		if ( taken ) {
			const draft = without( l.draft, taken );
			return { ...l, draft, ...( nothingLeft( draft ) ? { usedAll: true } : {} ) };
		}
		return mine( l ) && ! widthLeft && /^border-(style|color)$/.test( l.property ) ? { ...l, used: true } : l;
	} );
}
