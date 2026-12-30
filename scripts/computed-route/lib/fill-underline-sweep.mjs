// The animated underline (Spec 48 FR-48-81; the "sweep" look of the three underline looks): a link drawn with no line of its own
// whose underline grows on hover, either a gradient background whose width grows (`background-size: 0 2px` to `100% 2px`) or a
// ::before or ::after line whose width or horizontal scale grows, with a transition on the property that grows. sgs/button and
// every block with a link underline setting hold it as `linkUnderline: sweep` (includes/helpers-link-underline.php::
// sgs_link_underline_css). The plain underline (`always`, `hover`) is read from text-decoration-line and the keyword underline
// of a wrapper from `textDecoration`; those go through the resolver's enum readings (lib/resolve-enum.mjs); a block whose draft underlines its links and not itself takes
// `linkUnderline: always` here (linkLineResult). A link the theme underlines where it stands, and the draft never does, takes
// `linkUnderline: none` (linkPlainResult).
import fs from 'node:fs';
import { LOOSE } from './resolve.mjs';
import { candidates } from './db.mjs';
import { enumValues } from './resolve-enum.mjs';
import { READ_WIDTHS } from './fill-read.mjs';
import { stateDrafts } from './fill-state-reach.mjs';

const ZERO = /^0(px|%|em|rem)?$/;
const firstToken = ( v ) => String( v ?? '' ).trim().split( /\s+/ )[ 0 ];
const isGradient = ( v ) => /gradient\(/.test( String( v ?? '' ) );
// A size that draws nothing: a zero width (the first value of a background-size, a layer's width).
export const sizeZero = ( v ) => ZERO.test( firstToken( v ) );
const sizeGrown = ( v ) => '' !== firstToken( v ) && ! sizeZero( v ) && 'auto' !== firstToken( v );
// The horizontal scale of a computed transform (`matrix(a, b, c, d, e, f)`), 1 when none is set.
export function scaleX( v ) {
	const m = /^matrix\(([^)]+)\)$/.exec( String( v ?? '' ).trim() );
	return m ? Math.hypot( ...m[ 1 ].split( ',' ).slice( 0, 2 ).map( Number ) ) : 'none' === String( v ?? 'none' ).trim() ? 1 : null;
}

// Whether a transition covers the property that grows: its transition-property names it (or `all`) and the duration is not zero.
export const transitions = ( styles, props ) => {
	const named = String( styles?.[ 'transition-property' ] ?? '' ).split( ',' ).map( ( s ) => s.trim() );
	const lasts = String( styles?.[ 'transition-duration' ] ?? '' ).split( ',' ).some( ( d ) => parseFloat( d ) > 0 );
	return lasts && named.some( ( n ) => 'all' === n || props.includes( n ) );
};

// One width: the look a link's reads give. rest: the link's resting styles; hover: { prop: value } its hover state declares;
// layers: { '::before': { rest: styles, hover: { prop: value } } }. Returns 'background', 'layer' or null.
export function sweepAt( { rest = {}, hover = {}, layers = {} } ) {
	if ( 'none' !== String( rest[ 'text-decoration-line' ] ?? 'none' ).trim() ) {
		return null;
	}
	if ( isGradient( rest[ 'background-image' ] ) && sizeZero( rest[ 'background-size' ] ) && sizeGrown( hover[ 'background-size' ] ) && transitions( rest, [ 'background-size', 'background-position' ] ) ) {
		return 'background';
	}
	for ( const layer of Object.values( layers ) ) {
		const r = layer.rest || {};
		const h = layer.hover || {};
		const grows = ( sizeZero( r.width ) && sizeGrown( h.width ) && transitions( rest, [ 'width' ] ) ) || ( null !== scaleX( r.transform ) && scaleX( r.transform ) < 0.05 && null !== scaleX( h.transform ) && scaleX( h.transform ) > 0.05 && transitions( rest, [ 'transform', 'scale' ] ) );
		if ( 'none' !== String( r.content ?? 'none' ).trim() && grows ) {
			return 'layer';
		}
	}
	return null;
}

// The sweep a draft element draws, read at every width it was read at: { widths } when it draws one at every width, else null.
// snaps: { width: snapshot } (styles, pseudo); looks: stateDrafts( reads, id ) (the draft's declared hover looks).
export function sweepLook( snaps, looks ) {
	const hoverAt = ( w, pseudo ) => Object.fromEntries( [ ...looks.values() ].filter( ( l ) => 'hover' === l.state && ( l.pseudo || '' ) === pseudo && undefined !== l.perWidth[ w ] ).map( ( l ) => [ l.prop, l.perWidth[ w ] ] ) );
	const widths = Object.keys( snaps ).map( Number ).filter( ( w ) => READ_WIDTHS.includes( w ) );
	const kinds = widths.map( ( w ) => sweepAt( {
		rest: snaps[ w ].styles || {},
		hover: hoverAt( w, '' ),
		layers: Object.fromEntries( [ '::before', '::after' ].map( ( l ) => [ l, { rest: snaps[ w ].pseudo?.[ l ] || {}, hover: hoverAt( w, l ) } ] ) ),
	} ) );
	return widths.length && kinds.every( Boolean ) ? { widths, kinds: [ ...new Set( kinds ) ] } : null;
}

// The setting that holds a sweep on `slot`: a setting of the block painting text-decoration-line there whose list holds `sweep`.
// Returns { attr, slot } or null.
export function sweepSetting( { db, cal, block, slot } ) {
	for ( const row of candidates( db, block, 'text-decoration-line', null ) ) {
		const s = cal?.settings?.[ row.attr_name ];
		if ( s && ! s.state && enumValues( row, undefined ).includes( 'sweep' ) && ( s.slots || [ s.slot ] ).some( ( p ) => LOOSE( p ) === LOOSE( slot ) ) ) {
			return { attr: row.attr_name, slot: s.slot };
		}
	}
	return null;
}

// The resolver-shaped result for an element that draws a sweep, or null: `linkUnderline: sweep` where the block holds one.
export function sweepResult( { db, cal, block, slot, snaps, reads, id } ) {
	const look = sweepLook( snaps, stateDrafts( reads, id ) );
	const setting = look ? sweepSetting( { db, cal, block, slot } ) : null;
	return setting ? { status: 'written', writes: [ { attr: setting.attr, value: 'sweep', merge: 'replace' } ], included: Object.fromEntries( look.widths.map( ( w ) => [ w, 'sweep' ] ) ), how: 'underline-sweep', slot: setting.slot, kinds: look.kinds } : null;
}

// The setting that underlines a block's links: its `linkUnderline`, where its list holds `always`. Returns { attr, slot } or null.
export function linkLineSetting( { db, cal, block } ) {
	const row = candidates( db, block, 'text-decoration-line', null ).find( ( r ) => 'linkUnderline' === r.attr_name && enumValues( r, undefined ).includes( 'always' ) );
	const s = row ? cal?.settings?.[ row.attr_name ] : null;
	return s && ! s.state ? { attr: row.attr_name, slot: s.slot } : null;
}

// The resolver-shaped result for a block read at a link (`href` on the read) that is drawn with no line at rest and an underline
// on hover, or null: `linkUnderline: hover` where the block holds one. Asked where no setting of the element's own part paints the
// hover line. draft: { width: text-decoration-line } of the hover look; snaps: { width: snapshot }. A setting the node already
// holds at a value that draws a line at rest (`attributes`) is left alone.
export function linkHoverResult( { db, cal, block, slot, draft, snaps, attributes = {} } ) {
	const widths = Object.keys( draft ).map( Number );
	const shows = '' === slot && widths.length && widths.every( ( w ) => /underline/.test( draft[ w ] ) && snaps[ w ]?.href && 'none' === ( snaps[ w ].styles?.[ 'text-decoration-line' ] ?? 'none' ) );
	const setting = shows ? linkLineSetting( { db, cal, block } ) : null;
	return setting && [ undefined, '', 'none', 'hover' ].includes( attributes[ setting.attr ] ) ? { status: 'written', writes: [ { attr: setting.attr, value: 'hover', merge: 'replace' } ], included: Object.fromEntries( widths.map( ( w ) => [ w, 'hover' ] ) ), how: 'link-underline', slot: setting.slot } : null;
}

// The resolver-shaped result for a block read whole whose draft underlines its links and not itself (`linksDecoration` on the
// read at every width, lib/fill-read-collect.mjs), or null: `linkUnderline: always` where the block holds one.
export function linkLineResult( { db, cal, block, slot, snaps } ) {
	const widths = Object.keys( snaps ).map( Number ).filter( ( w ) => READ_WIDTHS.includes( w ) );
	const setting = '' === slot && widths.length && widths.every( ( w ) => snaps[ w ].linksDecoration ) ? linkLineSetting( { db, cal, block } ) : null;
	return setting ? { status: 'written', writes: [ { attr: setting.attr, value: 'always', merge: 'replace' } ], included: Object.fromEntries( widths.map( ( w ) => [ w, 'always' ] ) ), how: 'link-underline', slot: setting.slot } : null;
}

// The theme's own underlines for the links of a page region (theme/sgs-theme/assets/css/core-blocks.css: `footer p a:focus-visible`):
// [ { region, holder } ], the region's tag and the tag or class (`.wp-block-list`) that holds the link there. `css`: the stylesheet.
export function themeLinkLines( css ) {
	const rules = [ ...css.replace( /\/\*[\s\S]*?\*\//g, '' ).matchAll( /([^{}]+)\{([^{}]*)\}/g ) ].filter( ( [ , , body ] ) => /text-decoration(?:-line)?\s*:[^;]*underline/.test( body ) );
	const found = rules.flatMap( ( [ , selectors ] ) => selectors.split( ',' ) ).map( ( s ) => /(?:^|\s)([a-z]+)\s+(\.?[\w-]+)\s+a:(?:hover|focus-visible)$/.exec( s.trim() ) ).filter( Boolean );
	return found.map( ( [ , region, holder ] ) => ( { region, holder } ) ).filter( ( l, i, all ) => i === all.findIndex( ( o ) => o.region === l.region && o.holder === l.holder ) );
}
let themeLines = null;
const linesOfTheme = () => ( themeLines ??= themeLinkLines( fs.readFileSync( new URL( '../../../theme/sgs-theme/assets/css/core-blocks.css', import.meta.url ), 'utf8' ) ) );

// The page regions a node stands in: the tag each block around it prints (`tagName`, or the region a site shell block is named
// for, `sgs/site-footer`). nodes: the skeleton's records ({ parent }); flat: the tree's nodes by the same index.
const regionsOf = ( { rec, nodes, flat } ) => {
	const out = new Set();
	for ( let i = rec.parent; null !== i && undefined !== i; i = nodes[ i ].parent ) {
		out.add( String( flat[ i ]?.attributes?.tagName || /^sgs\/site-([a-z]+)$/.exec( nodes[ i ].name )?.[ 1 ] || '' ).toLowerCase() );
	}
	return out;
};

// Whether the block prints a link inside `holder` (a tag, or a class with its dot), read from the elements the site look drew. own:
// count a link with a class of the block's own alone (`sgs-…__link`), so not a link in the look's sample words.
const printsLinkIn = ( cal, holder, own ) => {
	const tagOf = ( path ) => String( Object.values( cal.elements?.[ path ] || {} ).find( ( v ) => v?._tag )?._tag ?? '' ).toLowerCase();
	const holds = ( path ) => ( '.' === holder[ 0 ] ? ( cal.pathClasses?.[ path ] || [] ).includes( holder.slice( 1 ) ) : holder === tagOf( path ) );
	return Object.keys( cal.elements || {} ).filter( ( path ) => 'a' === tagOf( path ) && ( ! own || ( cal.pathClasses?.[ path ] || [] ).some( ( c ) => c.includes( '__' ) ) ) ).some( ( path ) => {
		const steps = path.split( ' > ' );
		return [ '', ...steps.slice( 0, -1 ).map( ( _, i ) => steps.slice( 0, i + 1 ).join( ' > ' ) ) ].some( holds );
	} );
};

// The nearest block around a node whose draft element is a link, as { snaps (per width), looks }, or null.
const linkAround = ( { rec, nodes, reads } ) => {
	for ( let i = rec.parent; null !== i && undefined !== i; i = nodes[ i ].parent ) {
		const id = ( nodes[ i ].targets || [] ).find( ( t ) => '' === ( t.slot ?? '' ) )?.id;
		const snaps = Object.fromEntries( READ_WIDTHS.map( ( w ) => [ w, reads.widths?.[ w ]?.[ id ] ] ).filter( ( [ , s ] ) => s?.href ) );
		if ( Object.keys( snaps ).length ) {
			return { snaps, looks: stateDrafts( reads, id ) };
		}
	}
	return null;
};

// The resolver-shaped result for a block read at a link the draft never underlines, at rest or in any state, standing where the
// theme underlines links on hover and keyboard focus, or null: `linkUnderline: none` where the block holds one. The draft's link is
// the block's own element, or a box around it whose words the block prints as a link of its own (a phone line in a card that is
// the call link); neither draws a line. The site look draws a block outside every page region, so it never shows the theme's line.
// A setting the node already holds is left alone.
export function linkPlainResult( { db, cal, rec, slot, snaps, looks, nodes, flat, reads = {}, attributes = {} } ) {
	const widths = Object.keys( snaps ).map( Number ).filter( ( w ) => READ_WIDTHS.includes( w ) );
	const own = widths.some( ( w ) => snaps[ w ].href );
	const around = '' === slot && ! own ? linkAround( { rec, nodes, reads } ) : null;
	const unlined = ( s ) => 'none' === s?.styles?.[ 'text-decoration-line' ] && ! s.linksDecoration;
	const plain = '' === slot && widths.length && widths.every( ( w ) => unlined( snaps[ w ] ) && ( own ? snaps[ w ].href : unlined( around?.snaps[ w ] ) ) );
	const drawn = () => [ { snaps, looks }, ...( around ? [ around ] : [] ) ].some( ( link ) => sweepLook( link.snaps, link.looks ) || [ ...link.looks.values() ].some( ( l ) => /^text-decoration(-line)?$/.test( l.prop ) && Object.values( l.perWidth ).some( ( v ) => /underline/.test( v ) ) ) );
	const setting = plain && ! drawn() ? linkLineSetting( { db, cal, block: rec.name } ) : null;
	if ( ! setting || ! [ undefined, null, '' ].includes( attributes[ setting.attr ] ) ) {
		return null;
	}
	const regions = regionsOf( { rec, nodes, flat } );
	return linesOfTheme().some( ( l ) => regions.has( l.region ) && printsLinkIn( cal, l.holder, !! around ) ) ? { status: 'written', writes: [ { attr: setting.attr, value: 'none', merge: 'replace' } ], included: Object.fromEntries( widths.map( ( w ) => [ w, 'none' ] ) ), how: 'link-underline', slot: setting.slot } : null;
}
