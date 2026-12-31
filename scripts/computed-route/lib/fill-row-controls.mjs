// The arrows and dots a scroll row's block draws itself (sgs/container's `scrollArrows` and `scrollDots`), where no look
// setting can hold what the draft draws. Their look settings are read by Fill's ordinary pass; this adds the rest:
//   the dot button takes the painted dot's size (`dotButtonSize`), so the button fits its own shape and the gap between dots is
//     the draft's. The dots are built by the block's front-end script, so no setting record can read what that size paints;
//   typed arrow characters (the draft's button holds a symbol and no drawing) replace the block's drawn icon, with the draft's
//     letter size, line height and font, in the block's Custom CSS (Spec 48 FR-48-109);
//   the bar follows the draft's layout in the same Custom CSS: dots before both arrows, arrows held at the far end, the space
//     between the two arrows, above the bar and at both of its ends;
//   the block's built-in hover growth of an arrow and a dot gives way to what the draft's control does under the pointer
//     (nothing, or the move it declares), and an arrow whose shadow the draft does not change under the pointer holds that
//     shadow as its hover shadow too (`arrowShadowHover`), in place of the block's built-in shadow lift;
//   the change of current dot moves at the draft's pace (width and colour, with the button's width around the painted dot),
//     off under reduced motion, in the same Custom CSS: no motion setting reaches a dot.
import { blockSchema } from './resolve.mjs';
import { setAttr } from './tree.mjs';
import { settled } from './fill-resolve-element.mjs';
import { mediaRule, scopedCssPuts, tierRanges } from './fill-width-gate.mjs';
import { transitionEntries } from './fill-timing.mjs';

const WIDTHS = [ 375, 768, 1440 ];
const PART = /__scroll-nav\b.*__arrow(?::nth-of-type\((\d+)\))?$/;
const DOTS = /__scroll-nav\b.*__dots$/;
const DOT = /__scroll-nav\b.*__dot(?::nth-of-type\(\d+\))?::before$/;
const DOT_SLOT = /__scroll-nav\b.*__dot(?::nth-of-type\(\d+\))?(?:::before)?$/;
// What differs between the current dot and the others, by the draft's transitioned property.
const EASED = { width: [ 'width', 'min-width' ], background: [ 'background-color' ], 'background-color': [ 'background-color' ] };
const SYMBOL = /^[^\p{L}\p{N}\s]{1,2}$/u;
const MOVES = [ 'transform', 'translate', 'scale' ];
// The block padding a sideways row takes back with an equal negative margin, to hold a focus ring
// (includes/container-scroll-row-css.php::sgs_container_scroll_row_css).
const ROW_CLEARANCE = 8;
const px = ( n ) => `${ Math.round( n * 100 ) / 100 }px`;

// The draft's elements at the row's control parts: its arrows in their order, the box holding its dots, and one dot that
// is not the current one (the dots read alike under the pointer).
function controls( rec ) {
	const arrows = {};
	for ( const t of rec.targets ) {
		const found = PART.exec( t.slot || '' );
		found && ( arrows[ found[ 1 ] ?? 1 ] = t );
	}
	const dots = rec.targets.find( ( t ) => DOTS.test( t.slot || '' ) );
	const dot = rec.targets.find( ( t ) => 'current' !== t.state && DOT.test( t.slot || '' ) );
	return { arrow: Object.values( arrows ), dots, dot };
}

// `css` for the widths in `widths`, of the `readAt` widths the draft was read at.
const atWidths = ( css, widths, readAt ) => ( widths.length === readAt.length ? css : tierRanges( widths ).map( ( range ) => mediaRule( range, css ) ).join( ' ' ) );

// Rules grouped by their text, so widths that read alike share one rule.
function grouped( byWidth, readAt ) {
	const groups = new Map();
	for ( const [ width, css ] of byWidth ) {
		css && groups.set( css, [ ...( groups.get( css ) || [] ), width ] );
	}
	return [ ...groups ].map( ( [ css, widths ] ) => atWidths( css, widths, readAt ) );
}

// The typed character's rules for arrow `n` at one width, or ''.
export function arrowGlyphCss( read, n ) {
	const words = ( read?.words ?? '' ).trim();
	if ( ! read?.rect?.w || read.glyphs || ! SYMBOL.test( words ) ) {
		return '';
	}
	const selector = `& .sgs-container__scroll-nav > .sgs-container__arrow:nth-of-type(${ n })`;
	const decls = [ `content: ${ JSON.stringify( words ) }`, ...[ 'font-family', 'font-size', 'line-height', 'font-weight' ].filter( ( p ) => read.styles?.[ p ] ).map( ( p ) => `${ p }: ${ read.styles[ p ] }` ) ];
	return `${ selector } svg { display: none; } ${ selector }::before { ${ decls.join( '; ' ) }; }`;
}

// The bar's layout at one width, from the boxes of the draft's row (`row`), its two arrows and the box holding its dots
// (`dots`, where it draws them); '' where the draft draws no bar of both arrows there.
export function barCss( row, arrows, dots ) {
	const boxes = [ ...arrows, ...( dots?.rect?.w ? [ dots ] : [] ) ].map( ( r ) => r?.rect );
	if ( 2 !== arrows.length || boxes.some( ( b ) => ! b?.w ) || ! row?.rect?.h ) {
		return '';
	}
	const [ prev, next ] = arrows.map( ( r ) => r.rect );
	const nav = '& .sgs-container__scroll-nav';
	const between = next.x - ( prev.x + prev.w );
	const decls = [];
	const rules = [];
	const above = Math.min( ...boxes.map( ( b ) => b.y ) ) - ( row.rect.y + row.rect.h );
	above >= 0 && decls.push( `margin-block-start: ${ px( above + ROW_CLEARANCE ) }` );
	// The bar spans the row, edge to edge: the draft's space at each end of it is the bar's own padding.
	for ( const [ side, space ] of [ [ 'start', Math.min( ...boxes.map( ( b ) => b.x ) ) - row.rect.x ], [ 'end', row.rect.x + row.rect.w - Math.max( ...boxes.map( ( b ) => b.x + b.w ) ) ] ] ) {
		space >= 1 && decls.push( `padding-inline-${ side }: ${ px( space ) }` );
	}
	between >= 0 && decls.push( `gap: ${ px( between ) }` );
	const dotsEnd = dots?.rect?.w ? dots.rect.x + dots.rect.w : null;
	if ( null !== dotsEnd && dotsEnd <= prev.x ) {
		// Room between the dots and the first arrow beyond the arrows' own spacing is the draft holding the two apart.
		const apart = prev.x - dotsEnd > Math.max( between, 0 ) + 8;
		rules.push( `${ nav } > .sgs-container__dots { order: -1;${ apart ? ' margin-inline-end: auto;' : '' } }` );
	}
	decls.length && rules.unshift( `${ nav }.is-ready { ${ decls.join( '; ' ) }; }` );
	return rules.join( ' ' );
}

// Whether the draft was read in its states at every width in `widths` and declares no `property` for `id` under the pointer.
export function unchangedOnHover( states, id, property, widths ) {
	return widths.length > 0 && widths.every( ( w ) => {
		const at = states?.[ w ];
		return at && ! ( at.unreached || [] ).some( ( u ) => id === u.id ) &&
			! ( at.looks?.[ id ] || [] ).some( ( l ) => ! l.pseudo && [ ...l.states ].join() === 'hover' && undefined !== l.declared?.[ property ] );
	} );
}

// What a control does under the pointer at one width, as a rule over the block's built-in growth; '' where the draft was
// not read in its states there.
export function hoverCss( states, id, selector ) {
	if ( ! states || ( states.unreached || [] ).some( ( u ) => id === u.id ) ) {
		return '';
	}
	const looks = ( states.looks?.[ id ] || [] ).filter( ( l ) => ! l.pseudo && [ ...l.states ].join() === 'hover' );
	const moves = Object.fromEntries( looks.flatMap( ( l ) => MOVES.filter( ( p ) => undefined !== l.declared?.[ p ] ).map( ( p ) => [ p, l.declared[ p ] ] ) ) );
	const decls = Object.entries( { transform: 'none', ...moves } ).map( ( [ p, v ] ) => `${ p }: ${ v }` );
	return `${ selector } { ${ decls.join( '; ' ) }; }`;
}

// The draft's ease of the change of current dot at one width, from a dot that is not the current one; '' where its dots
// change at once. Where the width is eased, the other dots' buttons hold their own width as a floor, so a button's width
// runs between the two dots' widths with the painted dot inside it.
export function dotEaseCss( read ) {
	if ( ! read?.rect?.w ) {
		return '';
	}
	const eased = new Map();
	for ( const e of transitionEntries( read.styles || {} ) ) {
		const duration = e[ 'transition-duration' ];
		const delay = parseFloat( e[ 'transition-delay' ] ) ? ` ${ e[ 'transition-delay' ] }` : '';
		const properties = 'all' === e.property ? [ ...EASED.width, ...EASED.background ] : EASED[ e.property ] || [];
		for ( const p of parseFloat( duration ) ? properties : [] ) {
			eased.set( p, `${ p } ${ duration } ${ e[ 'transition-timing-function' ] }${ delay }` );
		}
	}
	if ( ! eased.size ) {
		return '';
	}
	const dot = '& .sgs-container__scroll-nav .sgs-container__dot';
	const rules = [ `${ dot }::before { transition: ${ [ ...eased.values() ].join( ', ' ) }; }` ];
	eased.has( 'min-width' ) && rules.push( `${ dot } { transition: ${ eased.get( 'min-width' ) }; }`, `${ dot }:not(.sgs-container__dot--active) { min-width: ${ px( read.rect.w ) }; }` );
	return rules.join( ' ' );
}

// A grouped rule that applies only where the visitor has not asked for less motion.
const forMotion = ( css ) => ( css.startsWith( '@media ' ) ? css.replaceAll( '@media ', '@media (prefers-reduced-motion: no-preference) and ' ) : `@media (prefers-reduced-motion: no-preference) { ${ css } }` );

export function rowControls( st, rec, ref ) {
	const node = st.flat[ rec.index ];
	const { scrollArrows, scrollDots, dotSize, dotButtonSize } = node.attributes || {};
	if ( ! scrollArrows && ! scrollDots ) {
		return [];
	}
	const written = [];
	const write = ( attr, value, prop, widths, note ) => {
		const { before, after } = setAttr( node, { attr, value, merge: 'replace' } );
		st.out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop, attr, before, after, widths, how: 'scroll-row', note: `${ note } (lib/fill-row-controls.mjs)` } );
		written.push( attr );
	};
	const read = ( t, w ) => st.reads.widths?.[ w ]?.[ t?.id ];
	const readAt = WIDTHS.filter( ( w ) => rec.targets.some( ( t ) => read( t, w )?.styles ) );
	const { arrow, dots, dot } = controls( rec );
	if ( scrollDots && dotSize && ! dotButtonSize && blockSchema( rec.name )?.dotButtonSize ) {
		write( 'dotButtonSize', dotSize, 'width', readAt, "the dot's button takes the painted dot's size" );
	}
	const { arrowShadow, arrowShadowHover } = node.attributes || {};
	if ( scrollArrows && arrowShadow && ! arrowShadowHover && blockSchema( rec.name )?.arrowShadowHover && arrow.length && arrow.every( ( t ) => unchangedOnHover( st.reads.states, t.id, 'box-shadow', readAt.filter( ( w ) => read( t, w )?.rect?.w ) ) ) ) {
		write( 'arrowShadowHover', arrowShadow, 'box-shadow', readAt, "the draft's arrows keep their shadow under the pointer" );
	}
	const root = rec.targets.find( ( t ) => '' === t.slot );
	const glyphs = arrow.map( ( t, i ) => grouped( readAt.map( ( w ) => [ w, arrowGlyphCss( read( t, w ), i + 1 ) ] ), readAt ) );
	const bar = grouped( readAt.map( ( w ) => [ w, barCss( read( root, w ), arrow.map( ( t ) => read( t, w ) ), read( dots, w ) ) ] ), readAt );
	const nav = '& .sgs-container__scroll-nav';
	const hovers = [
		...arrow.map( ( t, i ) => [ t, `${ nav } > .sgs-container__arrow:nth-of-type(${ i + 1 }):hover:not(:disabled)` ] ),
		...( dot ? [ [ dot, `${ nav } .sgs-container__dot:hover::before` ] ] : [] ),
	].map( ( [ t, selector ] ) => grouped( readAt.filter( ( w ) => read( t, w )?.rect?.w ).map( ( w ) => [ w, hoverCss( st.reads.states?.[ w ], t.id, selector ) ] ), readAt ) );
	const eases = dot ? grouped( readAt.map( ( w ) => [ w, dotEaseCss( read( dot, w ) ) ] ), readAt ).map( forMotion ) : [];
	const css = [ ...glyphs.flat(), ...bar, ...hovers.flat(), ...eases ].join( ' ' );
	if ( ! css ) {
		return written;
	}
	for ( const { attr, value, prop } of scopedCssPuts( node, { css, label: "Row controls: the draft's typed arrows, the order and spacing of its bar, its hover and the pace of its dots", index: rec.index, why: 'row controls' } ) ) {
		write( attr, value, prop, readAt, "the draft's typed arrows, control bar, hover and dot pace" );
	}
	// The typed characters' letters and the dots' pace are answered by their rules.
	const answered = ( slot, properties, detail ) => {
		for ( let k = st.out.unmapped.length - 1; k >= 0; k-- ) {
			const u = st.out.unmapped[ k ];
			if ( u.node === ref && slot( u.slot ) && properties.test( u.property ) && ! u.state ) {
				st.out.unmapped.splice( k, 1 );
				settled( st, rec, ref, { slot: u.slot, property: u.property, value: u.value, widths: readAt, reason: 'residual-css', detail: `${ detail } (lib/fill-row-controls.mjs)` } );
			}
		}
	};
	for ( const [ i, t ] of arrow.entries() ) {
		glyphs[ i ].length && answered( ( slot ) => slot === t.slot, /^(?:font-size|line-height|font-family|font-weight)$/, "on the typed arrow character's own rule" );
	}
	eases.length && answered( ( slot ) => DOT_SLOT.test( slot ?? '' ), /^transition-(?:duration|timing-function|delay)$/, "on the dots' own pace rule" );
	return written;
}
