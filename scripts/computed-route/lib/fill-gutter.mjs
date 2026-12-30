// The theme's side gutter on a page-level section, which a site-look default paint cannot show.
//
// A banded block (a container with a content width, or any block that prints a content band) takes core's
// `.has-global-padding` and pays the page gutter as its own side padding (class-sgs-container-wrapper.php: the gutter
// goes to a banded block whose side padding is unset; a block with side padding of its own takes `sgs-band-gutter`
// instead). Core zeroes that padding on a gutter-payer nested inside another one. The site look draws every instance
// inside a banded wrapper of its own (lib/calibrate.mjs::buildTree), so the instance is always the nested one and its
// default paint of side padding is 0px at every width. A section placed straight in the page's main shows the gutter
// (40, 32 and 20px on the clone's theme tokens), so a draft whose section has no side padding at all is not "equal to the
// default": the clone's section is wider than the gutter lets it be. This module names the widths where that holds, and
// the baseline for them (the gutter), so the resolver sees a difference and writes the zero as the band's own side padding.

import { attrsFor } from './db.mjs';
import { bandPlan } from './fill-band.mjs';

const TIER_OF = ( w ) => ( w < 768 ? 'mobile' : w < 1024 ? 'tablet' : 'desktop' );
const SIDE_PROPS = [ 'padding-left', 'padding-right' ];
const VERTICAL = [ 'padding-top', 'padding-bottom' ];
const isObj = ( v ) => v && 'object' === typeof v && ! Array.isArray( v );
const px = ( v ) => {
	const m = /^(-?\d*\.?\d+)px$/.exec( String( v ?? '' ).trim() );
	return m ? Number( m[ 1 ] ) : null;
};

// Whether the block declares the content width and the padding that make it a banded block, by the framework database, with the
// variants whose wrapper prints no band (`supports.sgs.elements.content-band.absentIn`: a split hero runs the wrapper with wrap_inner
// false, so it carries neither `has-global-padding` nor `sgs-band-gutter` and pays no gutter) and the attribute that names the variant.
const BAND_FACTS = new WeakMap();
function banded( db, block ) {
	if ( ! BAND_FACTS.has( db ) ) {
		BAND_FACTS.set( db, new Map() );
	}
	const known = BAND_FACTS.get( db );
	if ( ! known.has( block ) ) {
		const names = new Set( attrsFor( db, block ).map( ( r ) => r.attr_name ) );
		const dfltOf = ( attr ) => {
			try {
				return JSON.parse( db.prepare( 'SELECT default_value FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( block, attr )?.default_value ?? 'null' );
			} catch {
				return null;
			}
		};
		let sgs = {};
		try {
			sgs = JSON.parse( db.prepare( 'SELECT support_value FROM block_supports WHERE block_slug = ? AND support_name = ?' ).get( block, 'sgs' )?.support_value ?? '{}' );
		} catch {}
		const variantAttr = 'string' === typeof sgs?.variantAttr ? sgs.variantAttr : null;
		known.set( block, names.has( 'contentWidth' ) && names.has( 'padding' ) ? { dflt: desktopOf( dfltOf( 'contentWidth' ) ), absentIn: sgs?.elements?.[ 'content-band' ]?.absentIn ?? [], variantAttr, variantDflt: variantAttr ? dfltOf( variantAttr ) : null } : null );
	}
	return known.get( block );
}

// The desktop tier of a per-device value (a plain string is the desktop one): the wrapper reads a band's content width from it alone.
const desktopOf = ( v ) => ( isObj( v ) ? v.desktop : v );
const filled = ( v ) => 'string' === typeof v && '' !== v;

// Whether a node's attributes make the wrapper print a content band, and so the gutter class (class-sgs-container-wrapper.php:
// `$has_band_props` with wrap_inner not false): a content width other than `full` at the desktop tier (its own, an empty one drawing no band, else the one Fill's
// band pass is about to write for it (`pending`), else the block's default), or a padding value on any side at any tier, and a variant
// whose wrapper draws a band. Asked of settings already written (lib/fill-step-rungs.mjs), nothing is pending and the padding speaks for itself.
export function hasBand( db, node, name, draftVertical = false, pending = null ) {
	const b = banded( db, name );
	if ( ! b ) {
		return false;
	}
	const variant = node.attributes?.[ b.variantAttr ] ?? b.variantDflt;
	if ( b.variantAttr && b.absentIn.includes( variant ) ) {
		return false;
	}
	const own = node.attributes?.contentWidth;
	const width = undefined !== own ? desktopOf( own ) : [ pending, b.dflt ].find( filled );
	const padded = Object.values( isObj( node.attributes?.padding ) ? node.attributes.padding : {} ).some( ( t ) => ( isObj( t ) ? Object.values( t ).some( filled ) : filled( t ) ) );
	return ( filled( width ) && 'full' !== width ) || padded || draftVertical;
}

// Whether the draft sets a vertical padding that is not 0 at any width: the vertical padding is written onto the band, so it
// makes a band of its own. `allDrafts` is the node's own element's values; an ancestor's are read from its root element.
const verticalPadded = ( allDrafts ) => VERTICAL.some( ( p ) => Object.values( allDrafts?.[ p ] ?? {} ).some( ( v ) => 0 !== px( v ) ) );
function ancestorVertical( st, index ) {
	const root = st.nodes[ index ].targets?.find( ( t ) => '' === t.slot );
	return !! root && Object.values( st.reads?.widths ?? {} ).some( ( at ) => VERTICAL.some( ( p ) => 0 !== px( at?.[ root.id ]?.styles?.[ p ] ?? '0px' ) ) );
}

// The content width Fill's band pass will write for a node that holds none yet (it runs after the node's own settings): the
// value of lib/fill-band.mjs::bandPlan, or null when the node holds one or the pass writes none.
function pendingWidth( st, rec, cal ) {
	const node = st.flat[ rec.index ];
	if ( undefined !== node.attributes?.contentWidth || ! cal ) {
		return null;
	}
	st.gutterPlans ??= new Map();
	if ( ! st.gutterPlans.has( rec.index ) ) {
		st.gutterPlans.set( rec.index, bandPlan( st, rec, '', cal ).out?.value ?? null );
	}
	return desktopOf( st.gutterPlans.get( rec.index ) ) ?? null;
}

// The gutter a node's element pays at each tier, from the snapshot's `settings.custom.gutter`, or null when the node does not
// pay one: it has no band, or an ancestor with a band (or side padding of its own) already pays it and core zeroes the nested one.
export function paysGutter( st, rec, allDrafts, cal = null ) {
	const gutter = st.rawSnapshot?.settings?.custom?.gutter;
	const node = st.flat[ rec.index ];
	if ( ! isObj( gutter ) || ! hasBand( st.db, node, rec.name, verticalPadded( allDrafts ), pendingWidth( st, rec, cal ) ) ) {
		return null;
	}
	for ( let i = rec.parent; null !== i && undefined !== i; i = st.nodes[ i ].parent ) {
		if ( hasBand( st.db, st.flat[ i ], st.nodes[ i ].name, ancestorVertical( st, i ) ) ) {
			return null;
		}
	}
	return gutter;
}

// Whether the draft's side padding is 0 on both sides at every width it was read at. A node with a side padding of its own at any
// width gets one written on its band, so it takes `sgs-band-gutter` and pays no gutter; only a draft with none anywhere leaves
// the gutter in place.
const noSidePadding = ( allDrafts ) => SIDE_PROPS.every( ( p ) => Object.values( allDrafts?.[ p ] ?? {} ).every( ( v ) => 0 === px( v ) ) );

// The baseline of a side padding of the root element: the gutter at a width where the draft's value is 0 and the node pays the
// gutter, else the calibrated default `base` gives. A node with a side padding of its own at any width, and a value other than 0,
// are judged against the default exactly as before: a section whose own side padding equals the gutter is written as its band's
// padding, and that is the content width the draft has.
export function gutterBaseline( st, rec, prop, draft, allDrafts, base, cal = null ) {
	if ( ! SIDE_PROPS.includes( prop ) || ! noSidePadding( allDrafts ) ) {
		return base;
	}
	const gutter = paysGutter( st, rec, allDrafts, cal );
	if ( ! gutter ) {
		return base;
	}
	return ( slot, w ) => {
		const g = '' === slot && 0 === px( draft?.[ w ] ) ? px( gutter[ TIER_OF( w ) ] ) : null;
		return null !== g && 0 !== g ? `${ g }px` : base( slot, w );
	};
}

// ---- The section padding, the vertical twin of the gutter.
//
// A top-level page section pays the site's section-padding token as its top and bottom padding where it sets none (class-sgs-
// container-wrapper.php gives a banded sgs/container the class `sgs-container--section-pad`, and theme/sgs-theme/assets/css/
// layout-tokens.css paints it: settings.custom.section.padding per tier). The rule skips a section inside the site header or
// footer, and one inside any container other than the `main` page wrapper (the layout-tokens.css rule's own exclusions; the drift
// test tests/fill-section-pad.test.mjs reads that file and fails if its list of exclusions changes), so nesting never compounds.
// The site look draws every instance inside a banded wrapper (lib/calibrate.mjs::buildTree), where the instance is nested and
// its default paint of vertical padding is 0px. A section placed straight in the page shows the token, so a draft whose section
// has no vertical padding at all is not "equal to the default": the clone's section is taller than the draft's.

// Whether the block declares `supports.sgs.sectionPadding` (a page section, by the framework database).
function sectionRole( st, block ) {
	const key = `section|${ block }`;
	st.gutterBlocks ??= new Map();
	if ( ! st.gutterBlocks.has( key ) ) {
		const row = st.db.prepare( 'SELECT support_value FROM block_supports WHERE block_slug = ? AND support_name = ?' ).get( block, 'sgs' );
		let sgs = {};
		try {
			sgs = JSON.parse( row?.support_value ?? '{}' );
		} catch {}
		st.gutterBlocks.set( key, true === sgs?.sectionPadding );
	}
	return st.gutterBlocks.get( key );
}

// Whether a node sits where the section padding does not reach it: inside a header or footer element, or inside a container
// (every block printed through SGS_Container_Wrapper carries `sgs-container`) that is not the page's `main`.
const insideNoPad = ( st, rec ) => {
	for ( let i = rec.parent; null !== i && undefined !== i; i = st.nodes[ i ].parent ) {
		const tag = String( st.flat[ i ].attributes?.tagName ?? '' );
		if ( /^(header|footer)$/.test( tag ) || ( banded( st.db, st.nodes[ i ].name ) && 'main' !== tag ) ) {
			return true;
		}
	}
	return false;
};

// The section padding a node's element pays at each tier, from the snapshot's `settings.custom.section.padding`, or null when it
// does not: it is not a section block, has no content band, or sits inside a header, a footer or a container other than main.
export function paysSectionPadding( st, rec, allDrafts, cal = null ) {
	const tokens = st.rawSnapshot?.settings?.custom?.section?.padding;
	if ( ! isObj( tokens ) || ! sectionRole( st, rec.name ) || ! hasBand( st.db, st.flat[ rec.index ], rec.name, verticalPadded( allDrafts ), pendingWidth( st, rec, cal ) ) ) {
		return null;
	}
	return insideNoPad( st, rec ) ? null : tokens;
}

// The baseline of a vertical padding of the root element: the section-padding token at a width where the draft's value is 0 and
// the node pays it, else the baseline `base` gives. A node with a vertical padding of its own at any width gets one written on
// its band, so it loses the section class and pays nothing; only a draft with none anywhere leaves the token in place.
export function sectionPadBaseline( st, rec, prop, draft, allDrafts, base, cal = null ) {
	if ( ! VERTICAL.includes( prop ) || verticalPadded( allDrafts ) ) {
		return base;
	}
	const tokens = paysSectionPadding( st, rec, allDrafts, cal );
	if ( ! tokens ) {
		return base;
	}
	return ( slot, w ) => {
		const t = '' === slot && 0 === px( draft?.[ w ] ) ? px( tokens[ TIER_OF( w ) ] ) : null;
		return null !== t && 0 !== t ? `${ t }px` : base( slot, w );
	};
}
