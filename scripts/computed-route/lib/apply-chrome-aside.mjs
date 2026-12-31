// Chrome rule: the drawer's feature card (the mega panel's aside) is one link with a hover shadow in the draft. The card's address
// is read from the draft card and written as the card's own call-to-action button's link (a normal link), and the panel's drawer-only
// switch `drawerCardWholeLink` stretches that one link over the whole card, so the card has one link and the desktop panel's aside is
// left as it was (no sgsBlockLink, no `visualOnly`, no asideShadow* on the shared aside). The resting and hover box-shadow go to the
// panel's drawer-only settings (drawerCardShadow, drawerCardShadowColour, drawerCardShadowHover, drawerCardShadowColourHover). The card
// is the n-th feature card of the draft's drawer, counted over the panels that draw an aside, the order the panels sit in the drawer.
import { hoverTo, recordsOf, settle } from './apply-chrome-records.mjs';
import { resolveDraftLink } from './draft-link.mjs';
import { singleShadow } from './apply-chrome-cards.mjs';
import { partReads, partWidth } from './per-width.mjs';

// A computed shadow leads with its colour, an authored one ends with it.
const LEAD = /^((?:rgba?|hsla?)\([^)]*\)|#[0-9a-f]{3,8})\s+(.*)$/i;
const GLOW = /^(.*?)\s+((?:rgba?|hsla?)\([^)]*\)|#[0-9a-f]{3,8})$/i;

// The drawer skeleton's panel node for a mega surface (`mega-<name>`), or null.
export function ownPanel( nodes, surface ) {
	const name = /^mega-(.+)$/.exec( surface?.name ?? '' )?.[ 1 ];
	return ( name && nodes.find( ( n ) => 'sgs/mega-panel' === n.b && String( n.a?.source ?? '' ).endsWith( `: ${ name }` ) ) ) || null;
}

const inside = ( nodes, panel ) => nodes.slice( panel.index + 1, panel.last + 1 );

// A shadow written as one shape and one colour, or null when it is a list, inset or has two colours; none is an empty shape.
export const shadowParts = ( value ) => {
	const v = String( value ?? '' ).trim();
	if ( ! v || 'none' === v ) {
		return { shape: '', colour: '' };
	}
	const lead = singleShadow( v ) ? LEAD.exec( v ) : null;
	const m = lead ? null : singleShadow( v ) ? GLOW.exec( v ) : null;
	return lead ? { shape: lead[ 2 ], colour: lead[ 1 ] } : m ? { shape: m[ 1 ], colour: m[ 2 ] } : null;
};
const restingShadow = ( style ) => /(?:^|[\s;])box-shadow:\s*([^;]+)/.exec( style ?? '' )?.[ 1 ] ?? 'none';

export function asideCard( ctx, nodes ) {
	const { target, all, clientData } = ctx;
	const panel = ownPanel( nodes, ctx.surface );
	const aside = panel && inside( nodes, panel ).find( ( n ) => 'sgs/mega-aside' === n.b );
	const asideRef = Object.entries( all?.blocks ?? {} ).find( ( [ , b ] ) => 'sgs/mega-aside' === b.block )?.[ 0 ];
	if ( ! aside || ! asideRef ) {
		return [];
	}
	const withAside = nodes.filter( ( n ) => 'sgs/mega-panel' === n.b && inside( nodes, n ).some( ( c ) => 'sgs/mega-aside' === c.b && c.lo === aside.lo ) );
	const cards = ( clientData?.inventory ?? [] ).filter( ( e ) => 'a' === e.tag && new RegExp( `^Root/${ aside.lo }#\\d+$` ).test( e.key ) ).sort( ( a, b ) => Number( /#(\d+)$/.exec( a.key )[ 1 ] ) - Number( /#(\d+)$/.exec( b.key )[ 1 ] ) );
	const card = cards[ withAside.indexOf( panel ) ];
	const row = ( o ) => ( { ref: asideRef, block: 'sgs/mega-aside', ...o } );
	if ( ! cards.length ) {
		return [];
	}
	if ( ! card ) {
		return [ row( { status: 'no-setting', prop: 'aside card link', why: `${ target.tpl } the draft's drawer holds no feature card ${ withAside.indexOf( panel ) } of Root/${ aside.lo }` } ) ];
	}
	const out = [];
	const hrefRow = resolveDraftLink( card.attrs?.href, ctx.links );
	const url = [ 'address', 'site', 'external', 'anchor' ].includes( hrefRow.kind ) ? hrefRow.value ?? hrefRow.address : null;
	if ( url ) {
		// The card's call-to-action: the lowest live button whose box lies inside the aside's box, at the width the live page draws the aside
		// (the card's last slot).
		const at = partWidth( partReads( all.lives, asideRef ) );
		const boxOf = ( ref ) => all.lives?.[ at ]?.facts?.[ ref ]?.layout ?? all.lives?.[ at ]?.facts?.[ ref ]?.box;
		const frame = boxOf( asideRef );
		const fits = ( b ) => b && frame && b.x >= frame.x - 1 && b.y >= frame.y - 1 && b.x + b.w <= frame.x + frame.w + 1 && b.y + b.h <= frame.y + frame.h + 1;
		const cta = Object.keys( all.blocks ).filter( ( r ) => 'sgs/button' === all.blocks[ r ].block && fits( boxOf( r ) ) ).sort( ( p, q ) => boxOf( p ).y - boxOf( q ).y || boxOf( p ).x - boxOf( q ).x ).pop();
		if ( ! cta ) {
			out.push( row( { status: 'no-setting', prop: 'drawer card whole link', why: `${ target.tpl } the aside holds no button to carry the card's one link to ${ url }` } ) );
		} else {
			const attrs = all.blocks[ cta ].attrs;
			const writes = [ ...( attrs.url === url ? [] : [ { attr: 'url', value: url } ] ), ...( attrs.visualOnly ? [ { attr: 'visualOnly', unset: true } ] : [] ) ];
			out.push( writes.length
				? { status: 'op', prop: 'card button link', ref: cta, block: 'sgs/button', why: `${ target.tpl } the draft's feature card ${ card.key } is one link to ${ url }, carried by its button ${ cta } as a normal link`, writes, checks: [] }
				: { status: 'equal', prop: 'card button link', ref: cta, block: 'sgs/button', why: `${ cta } is the card's link to ${ url }: already saved` } );
			// The panel's drawer-only switch stretches that link over the card.
			out.push( settle( { prop: 'drawer card whole link', why: `${ target.tpl } the draft's feature card ${ card.key } is one link, so the drawer card's button covers the whole card`, saved: ctx.saved ?? {}, writes: [ { attr: 'drawerCardWholeLink', value: true } ] } ) );
		}
	} else {
		out.push( row( { status: 'no-setting', prop: 'aside card link', why: `${ target.tpl } the draft card's link "${ card.attrs?.href }" has no live address (${ hrefRow.kind })` } ) );
	}
	const hover = hoverTo( recordsOf( { target: { owns: [ aside.lo ], tpl: target.tpl }, recordsIndex: ctx.recordsIndex } ), 'box-shadow' );
	const rest = shadowParts( restingShadow( card.attrs?.style ) );
	const lit = hover && shadowParts( hover.value );
	if ( ! lit || ! rest ) {
		return [ ...out, row( { status: 'no-setting', prop: 'aside card shadow', why: `${ target.tpl } the draft card's shadow is ${ hover ? 'a list, inset or two-colour shadow' : 'not recorded' }, which the aside's one-shape shadow settings do not take` } ) ];
	}
	// The draft's drawer card shadow is the drawer copy's own look: it goes to the panel's drawer-only card shadow settings, never
	// to the shared aside (which paints the desktop panel too).
	const writes = [ [ 'drawerCardShadow', rest.shape ], [ 'drawerCardShadowColour', rest.colour ], [ 'drawerCardShadowHover', lit.shape ], [ 'drawerCardShadowColourHover', lit.colour ] ].filter( ( [ attr, value ] ) => '' !== value || ctx.saved?.[ attr ] ).map( ( [ attr, value ] ) => ( { attr, value } ) );
	out.push( settle( { prop: 'aside card shadow', why: `${ target.tpl } the draft card rests at "${ restingShadow( card.attrs?.style ) }" and takes ${ hover.value } on hover (${ hover.record.id })`, saved: ctx.saved ?? {}, writes, record: hover.record.id, state: 'hover' } ) );
	return out;
}
