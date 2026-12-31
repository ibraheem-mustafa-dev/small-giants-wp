// The content band's width (Spec 48 FR-48-8, Spec 02 container `contentWidth`) for Fill. A block built on the shared container
// wrapper renders its children inside a content band (`.sgs-container__inner`) whose width its band setting caps; the draft
// has no such element, so no finder reads it and the band would keep the setting's default (the theme content size), capping
// a full-bleed draft section. The draft's render states the band instead (R-47-4: the render is the source for a value the
// draft's code never states): the draft element is both the block's root and its band, so the band is the element's padding
// box, and its children are laid out in its content box. Only a child that would otherwise stretch to the content box can
// show a cap: a block-level child in block flow, or in a flex column whose cross axis stretches. At each read width (375, 768,
// 1440: the widths every layout property is read at; 1024 and 1920 read lengths only, so they cannot tell a child sized by
// itself from a capped one):
//   - spans  the children's horizontal extent fills the content box, or every child narrower than it is held there by its own
//            declared width or ceiling or does not stretch (its own setting or layout carries that), or the element lays its
//            children out in a flex row, an aligned flex column or a grid (their extent is that layout, not a cap). The band
//            must be at least the element's padding box.
//   - capped the stretching children take a narrower extent centred in the content box: the band is that extent plus the
//            element's horizontal padding (the band is border-box and carries the padding).
// A spanning box is judged at the widest the draft lets it be, not only at its 1440 width: the nearest stated px `max-width` on
// it or on a box it sits in (the inventory's), where that reaches past the cap the node holds.
// A child that is not drawn, or is out of flow, says nothing (a dissolved wrapper is read out of flow too). The band setting's value is chosen from what holds every
// width's need: the value the node already holds (its default included) when that holds them all, so nothing is written;
// otherwise `full` where the band spans and the cap where it is capped, a cap equal to the theme's content or wide size
// written as that preset (`normal`, `wide`), any other as its px length; a narrower tier is written only where the wider
// tier's value does not hold it. Which setting is the band's comes from the framework DB (the block's max-width setting on
// its `content` slot) and the block's calibration (the slot it paints); the resolver confirms it holds max-width there.
// The preset names and what each resolves to are the wrapper's contract (Spec 02,
// plugins/sgs-blocks/includes/class-sgs-container-wrapper.php::render): `full` is no cap, `normal` the theme content size,
// `wide` the theme wide size, any other value a CSS length.
import { judgedWidth } from './per-width.mjs';
import { resolve, blockSchema, LOOSE } from './resolve.mjs';
import { setAttr } from './tree.mjs';
import { BAND_WRAPPER_SLOT } from './fill-skeleton.mjs';
import { paddingSetting } from './fill-held-band.mjs';

const TOL = 1;
const TIERS = [ [ 'desktop', [ 1440 ] ], [ 'tablet', [ 768 ] ], [ 'mobile', [ 375 ] ] ];
// A child's display that fills its container's inline size in block flow.
const BLOCK_LEVEL = /^(block|flow-root|flex|grid|list-item|table)$/;
const CASCADE = { desktop: [ 'desktop' ], tablet: [ 'tablet', 'desktop' ], mobile: [ 'mobile', 'tablet', 'desktop' ] };
const NO_SIZE = new Set( [ '', 'auto', 'none', 'normal', 'initial', 'unset', 'revert' ] );
const px = ( v ) => {
	const m = /^(-?\d*\.?\d+)px$/.exec( String( v ?? '' ).trim() );
	return m ? Number( m[ 1 ] ) : null;
};
const round = ( n ) => Math.round( n * 100 ) / 100;
const sum = ( styles, props ) => props.reduce( ( s, p ) => s + ( parseFloat( styles?.[ p ] ) || 0 ), 0 );

const lookups = new WeakMap();
// The block's band setting and the slot it paints: its max-width setting on the DB's `content` slot that the block's
// calibration measured painting an element other than the root. Null when the block has none.
export function bandSetting( db, block, cal ) {
	if ( ! db || ! cal?.settings ) {
		return null;
	}
	if ( ! lookups.has( db ) ) {
		lookups.set( db, db.prepare( "SELECT attr_name FROM block_attributes WHERE block_slug = ? AND css_property = 'max-width' AND canonical_slot = 'content' AND css_state IS NULL" ) );
	}
	for ( const { attr_name: attr } of lookups.get( db ).all( block ) ) {
		const slot = cal.settings[ attr ]?.slot;
		if ( 'string' === typeof slot && '' !== slot ) {
			return { attr, slot };
		}
	}
	return null;
}

// What a band value caps at, in px: Infinity for no cap (no value, '' or `full`), null when it cannot be known. sizes:
// { normal, wide } in px.
export function capOf( value, sizes ) {
	const v = String( value ?? '' ).trim();
	if ( '' === v || 'full' === v ) {
		return Infinity;
	}
	if ( 'normal' === v || 'wide' === v ) {
		return sizes?.[ v ] ?? null;
	}
	return px( v );
}

// The value a tier object holds at a tier, the nearest wider tier carried down.
const at = ( obj, tier ) => CASCADE[ tier ].map( ( t ) => obj?.[ t ] ).find( ( v ) => undefined !== v );

// Whether a band value gives one width's need ({ min } or { exact }).
function holds( value, need, sizes ) {
	const cap = capOf( value, sizes );
	if ( null === cap ) {
		return false;
	}
	return undefined !== need.min ? cap >= need.min - TOL : Math.abs( cap - need.exact ) <= TOL;
}

// One width's need from the draft: { min, why } where the band spans, { exact, why } where it is capped, null without
// evidence. own: the draft element's read; kids: its children's reads; declaredOf( kid ): the child's declared values.
export function bandNeed( own, kids, declaredOf = () => ( {} ) ) {
	if ( ! own?.rect ) {
		return null;
	}
	const s = own.styles || {};
	const box = own.rect.w - sum( s, [ 'border-left-width', 'border-right-width' ] );
	const pad = sum( s, [ 'padding-left', 'padding-right' ] );
	const inner = box - pad;
	const left = own.rect.x + sum( s, [ 'border-left-width', 'padding-left' ] );
	// A dissolved wrapper counts out of flow too: a hero's content block laid out absolutely from edge to edge is still the
	// column the block's children sit in, and without it the children alone (inside that block's own padding) read as a cap.
	const drawn = kids.filter( ( k ) => k?.rect?.w > 0 && ( k.dissolved || false !== k.inFlow ) );
	if ( ! drawn.length ) {
		return null;
	}
	const display = s.display ?? '';
	if ( /flex/.test( display ) && /^row/.test( s[ 'flex-direction' ] ?? 'row' ) ) {
		return { min: box, why: 'a flex row' };
	}
	if ( /flex/.test( display ) && ! [ 'normal', 'stretch' ].includes( s[ 'align-items' ] ?? 'normal' ) ) {
		return { min: box, why: `a flex column aligned ${ s[ 'align-items' ] }` };
	}
	if ( /grid/.test( display ) ) {
		return { min: box, why: 'a grid' };
	}
	// A dissolved wrapper (the block does not draw it) is sized by nothing the block carries: its cap is the band's to hold.
	const sizedBySelf = ( k ) => {
		if ( k.dissolved ) {
			return false;
		}
		const d = declaredOf( k ) || {};
		const cap = px( k.styles?.[ 'max-width' ] );
		return ! BLOCK_LEVEL.test( k.styles?.display ?? 'block' ) || ( null !== cap && k.rect.w >= cap - TOL ) || [ 'width', 'max-width' ].some( ( p ) => undefined !== d[ p ] && ! NO_SIZE.has( String( d[ p ] ).trim() ) );
	};
	const free = drawn.filter( ( k ) => ! sizedBySelf( k ) );
	if ( ! free.length ) {
		return { min: box, why: 'each child narrower than the content box is sized by itself or does not stretch' };
	}
	const l = Math.min( ...free.map( ( k ) => k.rect.x ) );
	const r = Math.max( ...free.map( ( k ) => k.rect.x + k.rect.w ) );
	// Sub-pixel layout (fractional borders, margins and rounding) leaves a spanning column up to 2px short.
	if ( r - l >= inner - 2 * TOL ) {
		return { min: box, why: 'the children span the content box' };
	}
	if ( Math.abs( ( l - left ) - ( left + inner - r ) ) > 2 * TOL ) {
		return { min: box, why: 'the children sit off-centre (their own layout, not a band cap)' };
	}
	return { exact: round( r - l + pad ), why: `the children take ${ round( r - l ) }px centred in a ${ round( inner ) }px content box` };
}

// The band value for a set of needs ({ width: need }), given the value the node holds now. Returns { held } when the current
// value gives every need, { value } (a tier object) when another does, { conflict } when no value gives a tier's needs.
// format( n ) writes a custom cap as the setting holds it.
export function bandValue( needs, current, sizes, format = ( n ) => `${ round( n ) }px` ) {
	const widths = Object.keys( needs ).map( Number ).filter( ( w ) => needs[ w ] );
	const tierOf = ( w ) => TIERS.find( ( [ , ws ] ) => ws.includes( w ) )?.[ 0 ];
	if ( widths.every( ( w ) => holds( at( current, tierOf( w ) ), needs[ w ], sizes ) ) ) {
		return { held: true };
	}
	const value = {};
	for ( const [ tier, ws ] of TIERS ) {
		const own = ws.filter( ( w ) => needs[ w ] ).map( ( w ) => needs[ w ] );
		if ( ! own.length ) {
			continue;
		}
		const carried = at( { desktop: current?.desktop, ...value }, tier );
		if ( 'desktop' !== tier && own.every( ( n ) => holds( carried, n, sizes ) ) ) {
			continue;
		}
		const exact = own.find( ( n ) => undefined !== n.exact );
		const pick = ! exact ? 'full' : ( [ 'normal', 'wide' ].find( ( p ) => null != sizes?.[ p ] && Math.abs( sizes[ p ] - exact.exact ) <= TOL ) ?? format( exact.exact ) );
		if ( ! own.every( ( n ) => holds( pick, n, sizes ) ) ) {
			return { conflict: `${ tier }: no one value gives ${ own.map( ( n ) => ( undefined !== n.min ? `at least ${ round( n.min ) }px` : `${ n.exact }px` ) ).join( ' and ' ) }` };
		}
		value[ tier ] = pick;
	}
	if ( ! Object.keys( value ).length ) {
		return { held: true };
	}
	if ( undefined === value.desktop ) {
		value.desktop = current?.desktop ?? 'full';
	}
	return { value };
}

// The theme's content and wide sizes in px, from the client's theme snapshot (settings.layout).
export function themeSizes( rawSnapshot ) {
	const layout = rawSnapshot?.settings?.layout || {};
	return { normal: px( layout.contentSize ), wide: px( layout.wideSize ) };
}

// The draft elements a child with no draft element of its own stands for: a linked reference block (the saved form's place on
// a page, lib/skeleton-form-link.mjs) is drawn by the clone, but the draft's form under the block's element is absorbed into it,
// so no target reads its box. When a child node has no root target, the band reads the root element's own children in the
// surface's skeleton inventory that no other child target (or a descendant of one) or dissolved wrapper holds. None otherwise,
// or without an inventory or a keyed root. inventory: the skeleton inventory; root: the node's root target; children: its
// child skeleton nodes; held: the child and wrapper targets read already.
export function standInChildren( inventory, root, children, held ) {
	const rootKey = root?.finder?.tpl;
	if ( ! inventory || 'string' !== typeof rootKey || children.every( ( n ) => n?.targets?.some( ( t ) => '' === t.slot ) ) ) {
		return [];
	}
	const elements = inventory.elements || [];
	const parentOf = new Map( elements.map( ( e ) => [ e.key, e.parentKey ] ) );
	// The root's direct child each held target sits in (itself, or the child it is nested inside).
	const taken = new Set( held.map( ( t ) => t.finder?.tpl ).filter( Boolean ).map( ( key ) => {
		let at = key;
		for ( let guard = 0; at && parentOf.get( at ) !== rootKey && guard < 100; guard++ ) {
			at = parentOf.get( at );
		}
		return at;
	} ) );
	return elements.filter( ( e ) => e.parentKey === rootKey && ! taken.has( e.key ) );
}

// An inventory element as bandNeed reads a child at width `w`: its box, display, max-width and whether it is in flow; null where
// the draft does not draw it.
export function standInRead( e, w ) {
	const box = e.box?.[ w ];
	if ( ! box || false === e.visible?.[ w ] ) {
		return null;
	}
	return { rect: { x: box.x, w: box.w }, styles: { display: e.displayAt?.[ w ] ?? e.display ?? 'block', 'max-width': e.resolved?.[ w ]?.[ 'max-width' ] ?? 'none' }, inFlow: ! [ 'absolute', 'fixed' ].includes( e.position?.[ w ] ?? 'static' ) };
}

// The widest the draft lets a box be: its 1440 width plus the room left under the nearest stated px max-width on it or on a box
// it sits in (that box's limit less its own 1440 width). Null where no box up the tree states one. inventory: the skeleton
// inventory; root: the node's root target; width: the box's width at 1440.
export function widestBox( inventory, root, width ) {
	const byKey = new Map( ( inventory?.elements || [] ).map( ( e ) => [ e.key, e ] ) );
	let e = byKey.get( root?.finder?.tpl );
	for ( let guard = 0; e && guard < 100; guard++ ) {
		const limit = px( e.resolved?.[ judgedWidth( e ) ]?.[ 'max-width' ] );
		const box = e.box?.[ judgedWidth( e ) ]?.w;
		if ( null !== limit && box > 0 ) {
			return round( width + Math.max( 0, limit - box ) );
		}
		e = byKey.get( e.parentKey );
	}
	return null;
}

// The band decision for one node, read-only: { skip: true } when the node has no band this pass judges, else { band, attr, needs,
// evidence, notes, out } where `out` is bandValue's answer ({ value } to write, { held } when the node's own value already gives the
// band, { conflict }) and `notes` the lines fillBand records. A node whose own band is still to be written is asked this before
// its other settings (lib/fill-gutter.mjs: whether it has a band at all).
export function bandPlan( st, rec, ref, cal ) {
	const band = bandSetting( st.db, rec.name, cal );
	const node = st.flat[ rec.index ];
	const root = rec.targets.find( ( t ) => '' === t.slot );
	// A band a finder reads is the generic path's; a band setting the node already holds was decided before Fill.
	if ( ! band || ! root || ! rec.children?.length || rec.targets.some( ( t ) => LOOSE( t.slot ) === LOOSE( band.slot ) ) || undefined !== node.attributes?.[ band.attr ] ) {
		return { skip: true };
	}
	const kidTargets = rec.children.map( ( i ) => st.nodes[ i ]?.targets.find( ( t ) => '' === t.slot ) ).filter( Boolean );
	// The wrappers the block dissolved are the root's real children: their boxes carry the cap, and the children they hold lie
	// inside those boxes, so they add nothing to the extent (a column centred by its wrapper shrinks each child to its own text).
	const wrapperTargets = rec.targets.filter( ( t ) => t.slot.startsWith( BAND_WRAPPER_SLOT ) );
	const standIns = standInChildren( st.inventory, root, rec.children.map( ( i ) => st.nodes[ i ] ), [ ...kidTargets, ...wrapperTargets ] );
	const needs = {};
	for ( const w of Object.keys( st.reads.widths || {} ).map( Number ) ) {
		if ( ! TIERS.some( ( [ , ws ] ) => ws.includes( w ) ) ) {
			continue;
		}
		const read = ( t ) => st.reads.widths[ w ]?.[ t.id ];
		const wrappers = wrapperTargets.map( ( t ) => ( { ...read( t ), id: t.id, dissolved: true } ) ).filter( ( k ) => k.rect );
		needs[ w ] = bandNeed( read( root ), [ ...wrappers, ...kidTargets.map( read ).map( ( k, i ) => k && { ...k, id: kidTargets[ i ].id } ), ...standIns.map( ( e ) => standInRead( e, w ) ).filter( Boolean ) ], ( k ) => st.reads.declared?.[ w ]?.[ k.id ] );
	}
	if ( ! Object.values( needs ).some( Boolean ) ) {
		return { skip: true };
	}
	const sizes = themeSizes( st.rawSnapshot );
	// The node holds no value of its own, so it renders the block's default.
	const current = blockSchema( rec.name )?.[ band.attr ]?.default ?? {};
	const widest = undefined === needs[ 1440 ]?.min ? null : widestBox( st.inventory, root, needs[ 1440 ].min );
	const cap = capOf( at( current, 'desktop' ), sizes );
	if ( null !== widest && null !== cap && widest > cap + TOL ) {
		needs[ 1440 ] = { min: widest, why: `${ needs[ 1440 ].why }, and the draft lets the box reach ${ widest }px` };
	}
	// The resolver names the setting that holds max-width on the band and formats a cap as that setting holds it.
	const ask = ( n ) => resolve( { block: rec.name, prop: 'max-width', slot: band.slot, perWidth: { 1440: `${ round( n ) }px` } }, { db: st.db, calibration: cal, snapshot: st.snapshot ?? null, log: [] } );
	const probe = ask( 100 );
	const attr = probe.writes?.[ 0 ]?.attr;
	const evidence = Object.entries( needs ).filter( ( [ , n ] ) => n ).map( ( [ w, n ] ) => `${ w }: ${ n.why }` ).join( '; ' );
	if ( attr !== band.attr ) {
		return { band, notes: [ `${ ref } ${ rec.name }: band ${ band.slot }: the resolver does not hold max-width there with ${ band.attr } (${ probe.gap ?? 'gap' }: ${ probe.detail ?? attr ?? '' }); not written` ], unresolved: true };
	}
	const format = ( n ) => {
		const v = ask( n ).writes?.[ 0 ]?.value;
		return ( v && 'object' === typeof v ? v.desktop : v ) ?? `${ round( n ) }px`;
	};
	const out = bandValue( needs, current, sizes, format );
	return { band, needs, evidence, current, out };
}

// Fill's band pass for one node: decides and writes the band setting from the draft's render. Returns { attr } when the
// setting was judged (written or held), else null. st: Fill's state (lib/fill-resolve-state.mjs::makeState).
export function fillBand( st, rec, ref, cal ) {
	const node = st.flat[ rec.index ];
	const plan = bandPlan( st, rec, ref, cal );
	if ( plan.skip ) {
		return null;
	}
	const { band, needs, evidence, out } = plan;
	if ( plan.unresolved ) {
		st.out.notes.push( ...plan.notes );
		return null;
	}
	if ( out.conflict ) {
		st.out.notes.push( `${ ref } ${ rec.name }: band ${ band.slot } ${ band.attr }: ${ out.conflict } (${ evidence }); not written` );
		return null;
	}
	if ( out.held ) {
		st.out.notes.push( `${ ref } ${ rec.name }: band ${ band.slot } ${ band.attr }: ${ JSON.stringify( plan.current ) } already gives the draft's band (${ evidence })` );
		return { attr: band.attr };
	}
	const { before, after } = setAttr( node, { attr: band.attr, value: out.value, merge: 'replace' } );
	st.out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: band.slot, prop: 'max-width', attr: band.attr, before, after, widths: Object.keys( needs ).filter( ( w ) => needs[ w ] ).map( Number ), how: 'band', note: evidence } );
	st.out.notes.push( `${ ref } ${ rec.name }: band ${ band.slot } ${ band.attr } ${ JSON.stringify( out.value ) } (${ evidence })` );
	return { attr: band.attr };
}

// ---- A cap written from a draft wrapper counts the padding the band carries (MM-168).
//
// The band setting is border-box: the band's cap includes its own side padding (the wrapper's rule above, and `bandNeed`'s `+ pad`).
// A band a finder reads (a draft wrapper that is the band's element, lib/skeleton-rules.mjs `widthWrapper`) is written by the generic path
// from the wrapper's own `max-width`, which is the wrapper's CONTENT width, while the side padding the draft puts round it (its root's
// padding, or its own) is written on the band's padding setting. The clone then draws the band's content `padding` narrower than the
// draft's wrapper by both sides (Mama's footer row: the draft's 1240px wrapper inside 40px of root padding was written `1240px` beside
// padding 40, drawing 1160px of content from x=140 where the draft starts at x=100). The cap is the wrapper's content width at the width
// the cap binds at, plus the side padding the node's padding setting paints on that band at the same tier. Judged only for a written
// px cap that agrees with the wrapper's own box (its content width, or its border box), never a preset (`normal`, `wide`, `full`) or a cap
// the wrapper does not show.
const TIER_WIDTH = { desktop: 1440, tablet: 768, mobile: 375 };
// One side's padding at a tier in px (the nearest wider tier carried down; 0 where no tier sets it), or null where a tier sets it as
// anything but a px length (a token, rem, var()): the band cannot sum a padding it cannot resolve.
const SIDE_OF = ( padding, tier, side ) => {
	for ( const t of CASCADE[ tier ] ) {
		const v = padding?.[ t ]?.[ side ];
		if ( undefined !== v && '' !== v ) {
			return 0 === v || '0' === v ? 0 : px( v );
		}
	}
	return 0;
};

// The border-box cap for a band at one tier, or null when it is not to change: wrapperRead is the band target's read at the tier's width,
// written the cap written (px string), padding the node's padding setting value. Null as well where either side's padding at the tier is
// set but not a px length (the sum would be partial). Pure.
export function borderBoxCap( { read, written, padding, tier } ) {
	const v = px( written );
	if ( null === v || ! read?.rect || read.missing ) {
		return null;
	}
	const s = read.styles || {};
	const content = read.rect.w - sum( s, [ 'border-left-width', 'border-right-width', 'padding-left', 'padding-right' ] );
	if ( Math.abs( v - content ) > TOL && Math.abs( v - read.rect.w ) > TOL ) {
		return null;
	}
	const left = SIDE_OF( padding, tier, 'left' );
	const right = SIDE_OF( padding, tier, 'right' );
	if ( null === left || null === right ) {
		return null;
	}
	const sides = left + right;
	const cap = round( content + sides );
	return Math.abs( cap - v ) <= TOL / 2 || ! ( sides > 0 ) ? null : cap;
}

// Fill's pass for one node, run after the width ladder has written the node's padding (fill.mjs): rewrites a px band cap the generic path wrote from a draft wrapper (not the band pass's own, whose value
// already carries the padding) to the border-box cap. Returns the attribute rewritten or null.
export function fillBorderBoxBand( st, rec, ref, cal ) {
	const band = cal ? bandSetting( st.db, rec.name, cal ) : null;
	const node = st.flat[ rec.index ];
	const target = band && rec.targets.find( ( t ) => LOOSE( t.slot ) === LOOSE( band.slot ) );
	const padAttr = band && paddingSetting( cal, band.slot );
	const held = band ? node.attributes?.[ band.attr ] : null;
	if ( ! target || ! padAttr || ! held || 'object' !== typeof held || st.out.writes.some( ( w ) => w.index === rec.index && w.attr === band.attr && [ 'band', 'decided' ].includes( w.how ) ) ) {
		return null;
	}
	const value = { ...held };
	const notes = [];
	for ( const [ tier, w ] of Object.entries( TIER_WIDTH ) ) {
		const cap = borderBoxCap( { read: st.reads.widths[ w ]?.[ target.id ], written: held[ tier ], padding: node.attributes?.[ padAttr ], tier } );
		if ( null !== cap ) {
			notes.push( `${ tier }: ${ held[ tier ] } -> ${ cap }px` );
			value[ tier ] = `${ cap }px`;
		}
	}
	if ( ! notes.length ) {
		return null;
	}
	const { before: wasSet, after } = setAttr( node, { attr: band.attr, value, merge: 'replace' } );
	// The generic path's write of the narrower cap is superseded: the report keeps one write per attribute, from the value before it.
	const superseded = st.out.writes.filter( ( w ) => w.index === rec.index && w.attr === band.attr );
	superseded.forEach( ( w ) => st.out.writes.splice( st.out.writes.indexOf( w ), 1 ) );
	const before = superseded.length ? superseded[ 0 ].before : wasSet;
	st.out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: band.slot, prop: 'max-width', attr: band.attr, before, after, widths: Object.values( TIER_WIDTH ), how: 'band-border-box', note: `the band cap is border-box and the node's ${ padAttr } paints the same band: the draft wrapper's content width plus its side padding (${ notes.join( '; ' ) })` } );
	st.out.notes.push( `${ ref } ${ rec.name }: band ${ band.slot } ${ band.attr } counts the band's side padding: ${ notes.join( '; ' ) }` );
	return band.attr;
}
