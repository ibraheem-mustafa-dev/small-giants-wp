// A row of a draft menu drawn as a `button` (it opens something the draft's script opens, so it is no `a`) has no reading of its
// own: the drawer menu block's link settings are read from the link rows. Each text look such a row draws differently from every
// link row of the same draft menu (read from the skeleton inventory) is written into the block's Custom CSS, keyed by the row's
// address: the address of the drawer menu item holding the row's words, which the site build gives that item
// (lib/site-build-menu-links.mjs::slotsFor). A button no drawer menu item names (a burger, a disclosure toggle) is no menu row, and
// a menu with no link row beside the button has no look to differ from. A value the draft leaves to the font (`normal`) is written as
// that keyword, so it follows the clone's own font.
import { scopedCssPuts } from './scoped-css-puts.mjs';
import { mediaRule, TIER_RANGES } from './fill-width-gate.mjs';
import { setAttr } from './tree.mjs';
import { slotsFor } from './site-build-menu-links.mjs';

const BLOCK = 'sgs/nav-drawer-menu';
const LINK = '.sgs-nav-drawer-menu__link';
const LOOKS = [ 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-transform', 'text-decoration-line', 'text-align', 'color' ];
const WIDTHS = [ [ 'mobile', 375 ], [ 'tablet', 768 ], [ 'desktop', 1440 ] ];
export const HOW = 'menu-button-row';

const words = ( v ) => String( v ?? '' ).replace( /\s+/g, ' ' ).trim().toLowerCase();
// `left` and `start` draw alike in a left-to-right page.
const drawn = ( prop, v ) => ( 'text-align' === prop && 'left' === v ? 'start' : v );

// The address part of the selector: an in-page or external address as written, a page of the site by its path, which the menu
// item prints behind the site's own host.
const hrefOf = ( url ) => ( /^(#|[a-z]+:)/i.test( url ) ? `[href="${ url }"]` : `[href$="${ url }"]` );

// { <width>: 'prop:value;...' } for the looks `button` draws differently from every one of `links`, at each width all of them are read.
function ownLooks( button, links ) {
	const out = {};
	for ( const [ , width ] of WIDTHS ) {
		const mine = button.resolved?.[ width ];
		const theirs = links.map( ( l ) => l.resolved?.[ width ] );
		if ( ! mine || theirs.some( ( t ) => ! t ) ) {
			continue;
		}
		const body = LOOKS.filter( ( p ) => undefined !== mine[ p ] && theirs.every( ( t ) => undefined !== t[ p ] && drawn( p, t[ p ] ) !== drawn( p, mine[ p ] ) ) )
			.map( ( p ) => `${ p }:${ mine[ p ] }` ).join( ';' );
		out[ width ] = body;
	}
	return out;
}

// The rule text for one row: one plain rule where every read width says the same, else one `@media` rule per tier that differs.
function rulesFor( selector, looks ) {
	const bodies = Object.values( looks );
	if ( bodies.length && bodies.every( ( b ) => b === bodies[ 0 ] ) ) {
		return bodies[ 0 ] ? `${ selector }{${ bodies[ 0 ] }}` : '';
	}
	return WIDTHS.filter( ( [ , width ] ) => looks[ width ] )
		.map( ( [ tier, width ] ) => mediaRule( TIER_RANGES[ tier ], `${ selector }{${ looks[ width ] }}` ) ).join( ' ' );
}

// The addressed items of the draft's drawer menus, as the site build makes them. `ctx` is lib/draft-link.mjs::draftLinksFor's answer.
export function drawerMenuItems( { ctx, catalogue, site } ) {
	const slots = slotsFor( { ctx, catalogue, site } );
	return ( ctx?.menuItems ?? [] ).filter( ( m ) => 'drawer' === m.region ).flatMap( ( m ) => slots[ m.menu ] ?? [] );
}

/**
 * @param {Object}   o
 * @param {Array}    o.nodes     The surface's skeleton nodes ({ index, name, node }).
 * @param {Array}    o.flat      The tree's blocks by node index (written in place).
 * @param {Function} o.refOf     A block's ref.
 * @param {Object}   o.inventory The skeleton inventory ({ elements }).
 * @param {Function} o.menuItems () => the addressed items of the draft's drawer menus: [ { text, url } ].
 * @return {{writes: Array}}
 */
export function menuButtonRowWrites( { nodes, flat, refOf, inventory, menuItems } ) {
	const writes = [];
	const elements = inventory?.elements ?? [];
	let items = null;
	for ( const rec of nodes.filter( ( r ) => BLOCK === r.name && r.node?.draftRef?.tpl ) ) {
		const rows = elements.filter( ( e ) => e.parentKey === rec.node.draftRef.tpl );
		const links = rows.filter( ( e ) => 'a' === e.tag );
		const css = [];
		for ( const button of links.length ? rows.filter( ( e ) => 'button' === e.tag ) : [] ) {
			items ??= menuItems();
			const item = items.find( ( i ) => i.url && words( i.text ) === words( button.allText ) );
			const rule = item && rulesFor( `${ LINK }${ hrefOf( item.url ) }`, ownLooks( button, links ) );
			rule && css.push( rule );
		}
		const node = flat[ rec.index ];
		for ( const w of css.length ? scopedCssPuts( node, { css: css.join( ' ' ), index: rec.index, why: 'menu button row', label: 'Menu rows the draft draws as buttons: their own text look' } ) : [] ) {
			const { before, after } = setAttr( node, { attr: w.attr, value: w.value, merge: 'replace' } );
			writes.push( { node: refOf( node ), index: rec.index, block: rec.name, slot: '', prop: w.prop, attr: w.attr, before, after, widths: WIDTHS.map( ( [ , width ] ) => width ), how: HOW } );
		}
	}
	return { writes };
}
