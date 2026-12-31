// Which inline children of a draft element are part of its text, and which are pieces of their own (Spec 48 FR-48-97). A
// worded child belongs to its parent's text only when it flows in the line at every width it shows at, is no painted pill and
// is no click control. The displays that flow in a line are data (decisions structural.inlineText.flowDisplays): a child of a
// flex or grid parent computes to a box, so it never does.
//
// makeInlineFlow( { m, view, siteLink, flowDisplays } ) -> {
//   pill( e )     it paints a box of its own: a border, or a fill with padding round the words;
//   control( e )  a click on it does something other than go to a page: a button, or a handler that reaches no one page;
//   apart( e )    it is either, or leaves the line at some width;
//   inLine( e )   it flows in the line at every width it shows at;
//   leadsInOwnType( e )  it flows in the line, is the first worded child of its parent, its words come before the parent's own, and it declares a font size, weight or colour (ownTypeProps) the parent's rich text cannot carry (a heading's coloured section number);
//   trailsInOwnType( e )  it stands on a line of its own at the end of its parent's words (a line break before it) and declares a font size, weight or colour of its own (a delivery price's smaller note);
//   piece( e, test )  whether `e`, or a worded element anywhere under it, passes `test`; a wordless element is a piece only when it is a mark (it leaves the line and paints a box or holds an svg), under the default `apart` test;
// }
import { judgedWidth } from './per-width.mjs';
import { handlerOf, ownHandler } from './draft-link.mjs';
import { countRowDecided, pieceMargins } from './template-piece-woo-layout.mjs';
import { paintsBox } from './skeleton-paint-conservation.mjs';
import { pxOf } from './element-facts.mjs';
import { declared as styleAttr } from './skeleton-rules.mjs';
import { mediaRule } from './fill-width-gate.mjs';
import { SGS_TIERS } from './sgs-breakpoints.mjs';

const ZERO = /^(?:0(?:px|r?em|%)?|auto)$/;
const NOWHERE = /^#?$/;
const SIDES = [ 'top', 'right', 'bottom', 'left' ];
export function makeInlineFlow( { m, view, siteLink, flowDisplays = [], ownTypeProps = [] } ) {
	const worded = ( e ) => !! String( e.allText ?? m.words( e ) ).trim();
	const declared = ( e ) => view?.declared?.( e ) ?? {};
	const padded = ( e ) => Object.entries( declared( e ) ).some( ( [ p, v ] ) => /^padding(?:-|$)/.test( p ) && String( v ).split( /\s+/ ).some( ( x ) => ! ZERO.test( x ) ) );
	const pill = ( e ) => !! view?.has?.( e ) && ( view.ownBorder( e ) || ( view.ownPaint( e ) && padded( e ) ) );
	const control = ( e ) => {
		const href = String( e.attrs?.href ?? '' ).trim();
		return 'button' === e.tag || ( NOWHERE.test( href ) && !! handlerOf( ownHandler( e ) ?? view?.entry?.( e )?.template.attrs.onClick ) && 'address' !== siteLink?.( href, e )?.kind );
	};
	const inLine = ( e ) => m.shownAt( e ).every( ( w ) => flowDisplays.includes( e.displayAt?.[ w ] ?? e.display ) );
	const apart = ( e ) => ! inLine( e ) || pill( e ) || control( e );
	// A bold weight on a child of lighter words is a format the rich text carries; any other weight, a size or a colour of its own is not.
	const BOLD = 600;
	const own = ( v ) => null != v && ! /^(?:inherit|unset|currentcolor)$/i.test( String( v ) );
	const wordsOf = ( x ) => String( x.allText ?? m.words( x ) ).replace( /\s+/g, ' ' ).trim();
	const typesItself = ( e, parent ) => {
		const was = { ...declared( parent ), ...styleAttr( parent ) };
		const now = { ...declared( e ), ...styleAttr( e ) };
		return ownTypeProps.some( ( p ) => own( now[ p ] ) && now[ p ] !== was[ p ] && ! ( 'font-weight' === p && Number.parseInt( now[ p ], 10 ) >= BOLD && ! ( Number.parseInt( was[ p ], 10 ) >= BOLD ) ) );
	};
	// `e` flows in the line and its parent holds words of its own besides it.
	const besideWords = ( e, parent ) => !! parent && inLine( e ) && !! m.words( parent ) && wordsOf( parent ) !== wordsOf( e );
	const leadsInOwnType = ( e ) => {
		const parent = m.byKey[ e.parentKey ];
		return besideWords( e, parent ) && m.kids( parent ).find( worded ) === e && wordsOf( parent ).startsWith( wordsOf( e ) ) && typesItself( e, parent );
	};
	const trailsInOwnType = ( e ) => {
		const parent = m.byKey[ e.parentKey ];
		if ( ! besideWords( e, parent ) || ! worded( e ) ) {
			return false;
		}
		const kids = m.kids( parent );
		return 'br' === kids[ kids.indexOf( e ) - 1 ]?.tag && wordsOf( parent ).endsWith( wordsOf( e ) ) && typesItself( e, parent );
	};
	// A wordless element is a mark of its own beside words when it leaves the line (a flex or grid item, a block) and paints a box (a
	// fill, a shadow, or a border on two or more sides: a tick circle) or holds an svg. A wordless element that flows in the line (an
	// inline-block dot, a spacer), a rule (a border on one side) and an svg set straight in the text stay in the text.
	const under = ( e ) => m.kids( e ).flatMap( ( k ) => [ k, ...under( k ) ] );
	const borderBox = ( e ) => Object.values( e.resolved ?? {} ).some( ( r ) => SIDES.filter( ( s ) => ( pxOf( r?.[ `border-${ s }-width` ] ) ?? 0 ) > 0 && ! [ 'none', 'hidden' ].includes( String( r[ `border-${ s }-style` ] ?? 'solid' ).toLowerCase() ) ).length >= 2 );
	const paints = ( e ) => {
		const looks = paintsBox( e, { declared: declared( e ), parent: m.byKey[ e.parentKey ] ?? null, children: m.kids( e ).length, uaPadding: m.uaPadding } );
		return !! ( looks.background || looks.shadow ) || borderBox( e );
	};
	const mark = ( e ) => ! worded( e ) && ! inLine( e ) && ( paints( e ) || ( 'svg' !== e.tag && under( e ).some( ( k ) => 'svg' === k.tag ) ) );
	const piece = ( e, test = apart ) => ( worded( e ) ? test( e ) || m.kids( e ).some( ( k ) => piece( k, test ) ) : test === apart && mark( e ) );
	return { worded, inLine, pill, control, apart, leadsInOwnType, trailsInOwnType, piece };
}

// Words as a text setting holds them elsewhere in the skeleton: only the angle brackets escaped.
export const escText = ( x ) => String( x ).replace( /</g, '&lt;' ).replace( />/g, '&gt;' );

const HEADING = /^h[1-6]$/;
// The children of a wrapper built for an element whose own words sit beside blocks of their own, in document order: each run
// of words one text child (rules.wrappedWords' block) holding its inline children as rich text, each other child the block it
// is. Returns the child nodes, or null when the words cannot be read in order.
//
// The wrapper reads the element's look and a text child inherits its type from it, so that child names no draft element. A
// heading's words are the heading block, which draws its own type: it reads the heading, and the wrapper, which would read the
// same element, reads none. Pieces that flow in the words' line sit in one wrapping row, as a line of text does, a word space
// apart where the draft has one.
// o: { ctx (the writer's context), e, node (the wrapper's node), row (its proposal row), block, textOf( block ) (its words' setting), cite (the key of a
// quote's cite, its attribution: no piece among the words; the quote's body text then reads the quote's element, as rules.wrappedWords' does) }
// A split heading's row whose pieces were one run of words in the draft flows as text, so the heading's words wrap beside a
// piece instead of dropping under it: the row is a block in the heading's size and line height, the pieces are inline, and each
// piece keeps its own type. The line height is a ratio, so every piece takes its own share of it as the draft's child does.
// The page prints a line break between two blocks, which shows as a word space: where the draft writes its pieces with none
// (`joined`), the row's own words have no size, and a piece that states no size takes the heading's.
function flowingRowCss( e, align, joined ) {
	const typeAt = ( width ) => {
		const size = pxOf( e.resolved?.[ width ]?.[ 'font-size' ] );
		const line = pxOf( e.resolved?.[ width ]?.[ 'line-height' ] );
		return size ? [ `font-size: ${ size }px;`, line ? `line-height: ${ Math.round( ( line / size ) * 1000 ) / 1000 };` : null ].filter( Boolean ).join( ' ' ) : '';
	};
	const [ tabletFrom, desktopFrom ] = SGS_TIERS;
	const base = typeAt( judgedWidth( e ) );
	// A heading whose size was not read cannot give it to its pieces, so its row keeps its own.
	const tight = joined && !! base;
	const tablet = typeAt( 768 );
	const mobile = typeAt( 375 );
	const pieces = ':where(&) > :not(.sgs-container__inner), :where(& > .sgs-container__inner) > *';
	const rule = ( type ) => `${ tight ? pieces : '&, & > .sgs-container__inner' } { ${ type } }`;
	const row = ( type ) => `&, & > .sgs-container__inner { ${ type } }`;
	return [
		row( [ 'display: block;', tight ? 'font-size: 0; line-height: 0;' : base, align ? `text-align: ${ align };` : '' ].filter( Boolean ).join( ' ' ) ),
		'& > :not(.sgs-container__inner), & > .sgs-container__inner > * { display: inline; }',
		tight ? rule( base ) : null,
		tablet && tablet !== base ? mediaRule( [ 0, desktopFrom ], rule( tablet ) ) : null,
		mobile && mobile !== ( tablet || base ) ? mediaRule( [ 0, tabletFrom ], rule( mobile ) ) : null,
	].filter( Boolean ).join( '\n' );
}

export function wordChildren( { ctx, e, node, row, block, textOf, cite = null } ) {
	const { m, facts, cls, R, view, w, base } = ctx;
	const own = facts.tagMap[ e.tag ]?.core_block_slug;
	const heading = HEADING.test( e.tag ) && cls.headingSplits( e ) ? facts.replacedBy?.[ own ] ?? own : null;
	const held = heading ?? R.wrappedWords?.block;
	const text = held ? textOf( held ) : null;
	const runs = text && ! m.widthKids( e ).length ? w.wordRuns( e, ( k ) => k.key === cite || cls.wordBoundary( e )( k ) ) : null;
	if ( ! runs?.some( ( x ) => x.html ) ) {
		return null;
	}
	const declared = ( x ) => view?.declared?.( x ) ?? {};
	const pieces = runs.filter( ( x ) => x.key && x.key !== cite ).map( ( x ) => m.byKey[ x.key ] );
	// An item of a flex or grid element computes to a box, so a draft's own row is never replaced. A last line set in its own
	// type starts below the words, so it makes no row.
	const inRow = pieces.length > 0 && pieces.every( ( k ) => cls.inLine( k ) && ! cls.trailsInOwnType( k ) );
	if ( heading ) {
		delete node.draftRef;
		delete node.draftFingerprint;
	}
	// Where the draft draws the pieces on the words' line, as their own margins (lib/template-piece-woo-layout.mjs::pieceMargins).
	const margins = inRow ? pieceMargins( { hostEl: e, pieceEls: pieces, wordsKeepMargin: !! heading } ) : null;
	// One run of words: every piece of a split heading is words, never a box of its own (a chip) or a control.
	const flows = inRow && !! heading && pieces.every( ( k ) => ! cls.pill( k ) && ! cls.control( k ) );
	const spaced = runs.some( ( x ) => x.spaced );
	if ( inRow ) {
		let at = e;
		while ( at && ! declared( at )[ 'text-align' ] ) {
			at = m.byKey[ at.parentKey ];
		}
		const set = at ? declared( at )[ 'text-align' ] : '';
		const align = { center: 'center', right: 'flex-end', end: 'flex-end' }[ set ];
		if ( flows ) {
			node.attributes.sgsCustomCss = flowingRowCss( e, { center: 'center', right: 'right', end: 'right' }[ set ], ! spaced );
			node.attributes.sgsCustomCssNote = 'The number and the heading flow as one run of words';
		}
		// The word space and the piece's place on the line, as a basket count's row reads them; a piece that states no place sits on
		// the baseline, and a word space whose font size was not read is listed for the review.
		const line = countRowDecided( { hostEl: e, chipEl: pieces[ 0 ], rule: R.commerceRegion } );
		const { gap, alignItems = { desktop: 'baseline' } } = line.decided;
		if ( ! flows ) {
			node.attributes.layout = 'flex';
			node.decided = { ...node.decided, layout: 'flex', alignItems, ...( spaced && gap ? { gap } : {} ), ...( align ? { justifyContent: { desktop: align } } : {} ) };
		}
		const unread = spaced && ! flows ? line.missing.filter( ( x ) => 'gap' === x.property ) : [];
		unread.length && ( node.unmapped = unread.map( ( x ) => ( { property: x.property, reason: `${ pieces[ 0 ].key } sits a word space from the words of ${ e.key }: the row's gap is not set (${ x.why }); set it to match` } ) ) );
	} else if ( heading && declared( e ).gap ) {
		node.decided = { ...node.decided, gap: { desktop: declared( e ).gap } };
	}
	const why = `the element's own words and its inline children are one ${ held }`;
	const out = [];
	let list = [];
	const flush = () => {
		list.length && out.push( ...w.buildChildren( e, block, list ) );
		list = [];
	};
	for ( const run of runs ) {
		if ( run.key ) {
			list.push( m.byKey[ run.key ] );
			continue;
		}
		flush();
		const attributes = { [ text ]: run.html, ...w.timeTextAttrs( held, e, run.html ), ...w.weightAttrs( run.weightCss, `${ e.key } ${ out.length }` ) };
		out.push( { ...( heading || cite ? base( e, held, attributes ) : { name: held, attributes, innerBlocks: [] } ), ...( run.filled.length + run.handover.length ? { handover: [ ...run.filled, ...run.handover ] } : {} ) } );
		run.kids.filter( ( k ) => ! m.isPart( k ) ).forEach( ( k ) => {
			ctx.w.record( k, { action: 'absorbed', reason: `drawn by ${ held }: ${ why }`, confidence: 1, candidates: [], rule: 'drawsChildren', into: e.key } );
			ctx.w.absorbSubtree( k, { block: held, key: e.key }, why, 'drawsChildren' );
		} );
		run.formats.forEach( ( f ) => ctx.rowOf[ f.key ] && ( ctx.rowOf[ f.key ].conserve = [ { kind: 'format', node: e.key, format: f.format, looks: [ 'text-decoration' ] } ] ) );
	}
	flush();
	const built = margins ? pieces.map( ( p ) => out.find( ( x ) => x.draftRef?.tpl === p.key ) ) : [];
	if ( built.length && built.every( Boolean ) ) {
		built.forEach( ( x, i ) => ( x.decided = { ...x.decided, margin: margins[ i ] } ) );
		flows || ( node.decided = { ...node.decided, alignItems: { desktop: 'flex-start' } } );
	}
	const n = runs.filter( ( x ) => x.html ).length;
	row.rowNote = [ row.rowNote, 1 === n ? `its own words are one ${ held } inside it` : `its own words are ${ n } ${ held } inside it, in the draft's order` ].filter( Boolean ).join( '; ' );
	return out;
}
