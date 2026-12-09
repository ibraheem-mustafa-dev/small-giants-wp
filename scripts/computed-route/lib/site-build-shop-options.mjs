// The shop options (Spec 48 FR-48-61): the shop settings the theme's shop template reads (the count's words, the sort menu, the
// filter panel, the drawer's words and width, the grid per device), set from what the shop draft draws. Neither Fill nor
// part-look can reach them; this step of the site build (`site-build.mjs --shop-options`, and a whole build) decides each from the
// shop surface's artefacts. `data/shop-options.json` lists every option with the reader that decides it, or why the step never
// writes it. Where a decided value lands:
//   - On the owner block's attribute in the shop template (shop plan Task 4): the plugin's shop-settings/settings.json says which
//     block and attribute each `sgs_shop_*` id became (lib/site-build-shop-blocks.mjs::placeShopSettings). The site build puts them
//     on the archive-product tree, and on any other shop template holding the filter column (holdsShopPanel), before it hashes and
//     builds that template (lib/site-build-plan.mjs, `shopBlockTree` below), so a changed value rebuilds the template and
//     `--shop-options` only reports where each lands.
//   - The filter column's width, the gap beside it and the sticky gap land on `sgs/container`'s own attributes (the container bridge,
//     lib/site-build-shop-blocks.mjs::CONTAINER_BRIDGE), the first two on the shop layout container around the filter column and the
//     product list, placed first where the draft draws the column to the left of the list (lib/site-build-shop-layout.mjs);
//     the on-off filter is an `sgs/filter-switch` block in the filter panel, its place the old setting's top or bottom
//     (placeFilterSwitch); a draft filter button is an `sgs/button` carrying `sgs-shop-filters__toggle`
//     (placeFilterToggle), which the Filter button's kit options then land on.
//   - As a site option (SITE_OPTIONS, SGS > Shop settings), through update_option: the one write this step makes to a site.
//   No shop theme mod is written any more: nothing reads one (the Customizer readers are gone).
//   - The artefacts: the surfaces.json entry building the shop template (target.template archive-product), its skeleton
//     inventory and proposal (skeleton/<surface>.inventory.json, .proposal.json: the commerce region, the placed filter rail,
//     the template pieces), its filled tree (trees/template/archive-product.json, else the entry's tree), and the draft's
//     template and logic.
//   - Every node of the filled tree carrying `ownAlternativeBelow` with scope `theme-mod` and a numeric `value` (the rail's
//     drawer threshold, written by Fill's width gate) gives that value to the shop setting id it names, which placeShopSettings
//     puts on its block like every other id; a node with no value is reported, never guessed.
//   - Each reader returns { value, evidence } or { why } (not decided, reported).
//   - `sgs_shop_hide_zero_decimals` is a site option on SGS > Shop settings, not a theme mod (SITE_OPTIONS): the step reads and
//     writes it with get_option and update_option.
//   - A value the site (or the template's block) already holds that differs is never overwritten: it is a note, as the catalogue
//     toggle does.
// Pure apart from runShopOptions and readShopArtefacts (files and the site's PHP runner).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inventoryIndex, holesOf } from './template-piece-draft.mjs';
import { logicOf, valuesOf } from './shop-parts-logic.mjs';
import { parseTemplate } from './shop-parts-read.mjs';
import { copyFile } from './template-copies.mjs';
import { sortOptionsOf } from './template-piece-shop-sort.mjs';
import { productFieldsOf } from './template-pieces-context.mjs';
import { toggleFacet, toggleStatePhp } from './site-build-catalogue-toggle.mjs';
import { loadCatalogue } from './catalogue-read.mjs';
import { findBlock, holdsShopPanel, placeFilterSwitch, placeFilterToggle, placeShopSettings, SHOP_COPY } from './site-build-shop-blocks.mjs';
import { placeShopLayout } from './site-build-shop-layout.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
export const SHOP_OPTIONS = JSON.parse( fs.readFileSync( path.join( HERE, '..', 'data', 'shop-options.json' ), 'utf8' ) ).options;
const WIDE = 1440;
const PHONE = 375;
const RRP_META = '_sgs_rrp';
const b64 = ( v ) => Buffer.from( JSON.stringify( v ) ).toString( 'base64' );
const squash = ( s ) => String( s ?? '' ).replace( /\s+/g, ' ' ).trim();
const shownAt = ( e, w ) => Boolean( e?.visible?.[ w ] );
const shown = ( e ) => Object.values( e?.visible || {} ).some( Boolean );
const styleOf = ( e, prop ) => new RegExp( `(?:^|;)\\s*${ prop }\\s*:\\s*([^;]+)`, 'i' ).exec( e?.attrs?.style || '' )?.[ 1 ]?.trim() ?? null;
const px = ( v ) => ( /^-?\d+(?:\.\d+)?px$/.test( String( v ?? '' ).trim() ) ? parseFloat( v ) : null );
const AMOUNT = /[£$€]\s?(\d[\d,]*)(\.\d{1,2})?/g;

// The shop surface's artefacts for a client: { entry, key, inventory, proposal, tree, source, catalogue } (each null when its
// file is absent), or null when no surfaces.json entry builds the shop template.
export function readShopArtefacts( { repo, client } ) {
	const build = path.join( repo, 'sites', client, 'build' );
	const json = ( f ) => ( fs.existsSync( f ) ? JSON.parse( fs.readFileSync( f, 'utf8' ) ) : null );
	const surfaces = json( path.join( build, 'surfaces.json' ) ) || {};
	const key = Object.keys( surfaces ).find( ( k ) => 'archive-product' === surfaces[ k ]?.target?.template );
	if ( ! key ) {
		return null;
	}
	const entry = surfaces[ key ];
	const folder = entry.draftDir ? path.resolve( repo, entry.draftDir ) : path.join( repo, 'sites', client, 'handoff' );
	const draft = entry.draftIndex ? path.join( folder, entry.draftIndex ) : null;
	return {
		entry, key,
		inventory: json( path.join( build, 'skeleton', `${ key }.inventory.json` ) ),
		proposal: json( path.join( build, 'skeleton', `${ key }.proposal.json` ) ),
		tree: json( copyFile( build, 'archive-product' ) ) || ( entry.tree ? json( path.join( build, entry.tree ) ) : null ),
		source: draft && fs.existsSync( draft ) ? fs.readFileSync( draft, 'utf8' ) : null,
		productFields: productFieldsOf( folder ),
		catalogue: loadCatalogue( repo, client ),
	};
}

// The shop setting ids every node marked ownAlternativeBelow (scope theme-mod) gives: { set: { mod: { value, evidence } }, unread: [ { option, why } ] }.
export function ownAlternatives( tree ) {
	const set = {};
	const unread = [];
	const walk = ( list ) => ( list || [] ).forEach( ( n ) => {
		const m = n.ownAlternativeBelow;
		if ( m && 'theme-mod' === m.scope && /^sgs_\w+$/.test( m.setting || '' ) ) {
			if ( 'number' === typeof m.value && Number.isFinite( m.value ) && m.value > 0 ) {
				set[ m.setting ] = { value: Math.round( m.value ), evidence: `${ n.name } swaps for its own alternative below ${ m.value }px (ownAlternativeBelow.value, the draft's threshold read by Fill)` };
			} else {
				unread.push( { option: m.setting, why: `${ n.name } is marked ownAlternativeBelow but Fill named no threshold (no value), so the theme keeps its default` } );
			}
		}
		walk( n.innerBlocks );
	} );
	walk( tree );
	return { set, unread };
}

// The evidence every reader reads, built once from the artefacts.
export function shopEvidence( a ) {
	const inventory = a.inventory || { elements: [] };
	const index = inventoryIndex( inventory );
	const proposal = a.proposal || {};
	const L = a.source ? logicOf( a.source ) : null;
	const template = a.source ? parseTemplate( a.source ) : null;
	const listingKey = proposal.commerceRegion?.key || null;
	const listing = listingKey ? index.byKey.get( listingKey ) : null;
	const inListing = ( e ) => Boolean( listing ) && index.chain( e.key ).includes( listing.key );
	const railKey = proposal.filterRail?.key || null;
	const rail = railKey ? index.byKey.get( railKey ) : null;
	const placed = proposal.templatePieces?.placed || [];
	const countKey = placed.find( ( p ) => 'woocommerce/product-results-count' === p.block )?.run?.[ 0 ] || null;
	const count = countKey ? index.byKey.get( countKey ) : null;
	const ev = { ...a, index, proposal, L, template, listing, inListing, rail, count };
	return { ...ev, toggle: proposal.filterRail?.toggle ? index.byKey.get( proposal.filterRail.toggle ) : toggleOf( ev ) };
}

// The draft's own filter button when the proposal names none (the rail rule finds it only from the drawer's revealed
// controls, which a saved inventory may lack): the one shown button outside the rail whose click handler a button inside the
// rail's template runs (the drawer's close and apply buttons run the handler that opens it). Null when none or several.
const CLICKS = [ 'sc-camel-on-click', 'onClick', 'onclick' ];
const clickOf = ( snippet ) => CLICKS.map( ( n ) => new RegExp( `^<[^>]*\\s${ n }="\\{\\{\\s*([^}]+?)\\s*\\}\\}"` ).exec( snippet || '' )?.[ 1 ] ).find( Boolean ) || '';
function toggleOf( ev ) {
	const railNode = templateNode( ev, ev.rail );
	if ( ! railNode ) {
		return null;
	}
	const handlers = new Set( allEls( railNode ).filter( ( b ) => 'button' === b.tag ).map( ( b ) => String( b.attrs.onClick || b.attrs.onclick || '' ).replace( /^\{\{\s*|\s*\}\}$/g, '' ).trim() ).filter( Boolean ) );
	const hits = ev.index.elements.filter( ( e ) => 'button' === e.tag && shown( e ) && ! ev.index.chain( e.key ).includes( ev.rail.key ) && handlers.has( clickOf( e.snippet ) ) );
	return 1 === hits.length ? hits[ 0 ] : null;
}

// The count's wording with %d for the number: { words, number } or null when its words hold no single number.
const countWording = ( count ) => {
	const words = squash( count?.words );
	const nums = words.match( /\d+/g ) || [];
	// Any other % is written %% (the theme hands the words to sprintf).
	return 1 === nums.length ? { words: words.replace( /%/g, '%%' ).replace( /\d+/, '%d' ), number: Number( nums[ 0 ] ) } : null;
};

// The one-product branch of the count's hole: { one, many } (the words for one and for several), or null.
function countBranch( ev ) {
	const hole = holesOf( ev.count?.srcOwnText )[ 0 ];
	if ( ! ev.L || ! hole ) {
		return null;
	}
	const isOne = ( n ) => 'NumericLiteral' === n?.type && 1 === n.value;
	const isLength = ( n ) => 'MemberExpression' === n?.type && ! n.computed && 'length' === n.property?.name;
	for ( const v of valuesOf( ev.L, hole ) ) {
		const hit = ev.L.all.find( ( n ) => 'ConditionalExpression' === n.type && n.start >= v.start && n.end <= v.end && 'BinaryExpression' === n.test?.type && /^[!=]==?$/.test( n.test.operator ) &&
			( ( isOne( n.test.left ) && isLength( n.test.right ) ) || ( isOne( n.test.right ) && isLength( n.test.left ) ) ) && 'StringLiteral' === n.consequent?.type && 'StringLiteral' === n.alternate?.type );
		if ( hit ) {
			return hit.test.operator.startsWith( '=' ) ? { one: hit.consequent.value, many: hit.alternate.value } : { one: hit.alternate.value, many: hit.consequent.value };
		}
	}
	return null;
}

// The template element of an inventory element (the draft's own template, by its stamp), or null.
const templateNode = ( ev, e ) => {
	if ( ! ev.template || null == e?.tpl ) {
		return null;
	}
	const find = ( n ) => {
		for ( const c of n.children || [] ) {
			if ( c.tag && c.tpl === e.tpl ) {
				return c;
			}
			const hit = c.tag ? find( c ) : null;
			if ( hit ) {
				return hit;
			}
		}
		return null;
	};
	return find( ev.template );
};
const textOf = ( n ) => squash( ( n.children || [] ).map( ( c ) => ( c.tag ? textOf( c ) : c.text ) ).join( ' ' ) );
const allEls = ( n ) => ( n.children || [] ).filter( ( c ) => c.tag ).flatMap( ( c ) => [ c, ...allEls( c ) ] );

// The rail's drawer buttons: { apply, clear } template elements, apply carrying the count's hole in its words, clear the one other
// button beside it; null when the rail's template holds no such button.
function drawerButtons( ev ) {
	const railNode = templateNode( ev, ev.rail );
	const hole = holesOf( ev.count?.srcOwnText )[ 0 ];
	if ( ! railNode || ! hole ) {
		return null;
	}
	const applies = allEls( railNode ).filter( ( b ) => 'button' === b.tag && holesOf( textOf( b ) ).includes( hole ) );
	if ( 1 !== applies.length ) {
		return null;
	}
	const apply = applies[ 0 ];
	const others = ( apply.parent.children || [] ).filter( ( c ) => c !== apply && 'button' === c.tag );
	return { apply, clear: 1 === others.length ? others[ 0 ] : null };
}
const caps = ( n ) => /text-transform\s*:\s*uppercase/i.test( n?.attrs?.style || '' );

// The sort select outside the listing and its options mapped to the orders the theme offers.
function sortOf( ev ) {
	const selects = ev.index.elements.filter( ( e ) => 'select' === e.tag && shown( e ) && ! ev.inListing( e ) );
	return 1 === selects.length ? { select: selects[ 0 ], options: sortOptionsOf( { index: ev.index, select: selects[ 0 ], L: ev.L, fields: ev.productFields || {} } ) } : null;
}

const no = ( why ) => ( { why } );
const yes = ( value, evidence ) => ( { value, evidence } );

// ── The listing's grid, per device (the theme holds it per device: theme/sgs-theme/inc/shop-grid-device-settings.php) ──
// Read from the cards' measured boxes at the three widths the inventory holds: desktop 1440, tablet 768, mobile 375. The cards are the
// listing's own children shown at that width; the first row is the cards sharing the top-most y. The grid's kind comes from its own
// template: `repeat(n, ...)` fixes the count (written to sgs_shop_columns*), `repeat(auto-fill|auto-fit, ...)` is the draft's own
// automatic grid (written as a minimum card width per device, sgs_shop_card_min_width*). Anything else decides neither, and says so.
const TABLET = 768;
const GRID_TIERS = [ [ 'Desktop', WIDE ], [ 'Tablet', TABLET ], [ 'Mobile', PHONE ] ];
const CARD_MIN = 120;
const CARD_MAX = 480;
const GAP_MAX = 64;
const gridMemo = new WeakMap();

// 'fixed' (repeat(n, ...)), 'auto' (repeat(auto-fill|auto-fit, ...)) or null, with the template text and the minimum the draft declares.
function gridKind( listing ) {
	const template = styleOf( listing, 'grid-template-columns' ) || '';
	const kind = /^repeat\(\s*\d+\s*,/i.test( template ) ? 'fixed' : /^repeat\(\s*auto-(?:fill|fit)\s*,/i.test( template ) ? 'auto' : null;
	const declared = /minmax\(\s*(?:min\(\s*100%\s*,\s*)?(\d+(?:\.\d+)?)px/i.exec( template );
	return { kind, template, declaredMin: declared ? Number( declared[ 1 ] ) : null };
}

// One width of the listing: { W, count, cards, colGap, rowGap } from the shown cards' boxes, or { why }.
function gridAt( ev, width ) {
	const box = ev.listing?.box?.[ width ];
	const cards = ev.listing ? ev.index.children( ev.listing.key ).map( ( k ) => ev.index.byKey.get( k ) ).filter( ( c ) => shownAt( c, width ) && c.box?.[ width ]?.w > 0 && c.box[ width ].h > 0 ) : [];
	if ( ! ev.listing ) {
		return { why: 'the draft shows no listing of products' };
	}
	if ( ! box || cards.length < 2 ) {
		return { why: `the listing shows fewer than two cards at ${ width }, so no row is measured` };
	}
	const at = ( c ) => c.box[ width ];
	const top = Math.min( ...cards.map( ( c ) => at( c ).y ) );
	const first = cards.filter( ( c ) => Math.abs( at( c ).y - top ) < 2 ).sort( ( x, y ) => at( x ).x - at( y ).x );
	const rest = cards.filter( ( c ) => ! first.includes( c ) );
	return {
		W: Math.round( box.w ), count: first.length, cards: cards.length,
		colGap: first.length >= 2 ? Math.round( at( first[ 1 ] ).x - ( at( first[ 0 ] ).x + at( first[ 0 ] ).w ) ) : null,
		rowGap: rest.length ? Math.round( Math.min( ...rest.map( ( c ) => at( c ).y ) ) - Math.max( ...first.map( ( c ) => at( c ).y + at( c ).h ) ) ) : null,
	};
}

function gridOf( ev ) {
	if ( ! gridMemo.has( ev ) ) {
		gridMemo.set( ev, { ...( ev.listing ? gridKind( ev.listing ) : { kind: null, template: '', declaredMin: null } ), tiers: Object.fromEntries( GRID_TIERS.map( ( [ name, width ] ) => [ name, gridAt( ev, width ) ] ) ) } );
	}
	return gridMemo.get( ev );
}

// The whole numbers a minimum card width may take for `count` columns in `W` px with `gap` px between them, inside the theme's range:
// floor((W + gap) / (m + gap)) = count, so m lies above (W + gap) / (count + 1) - gap and at most (W + gap) / count - gap.
const minInterval = ( W, count, gap ) => [ Math.max( Math.floor( ( W + gap ) / ( count + 1 ) - gap ) + 1, CARD_MIN ), Math.min( Math.floor( ( W + gap ) / count - gap ), CARD_MAX ) ];

// The roundest width in [ lo, hi ]: a multiple of 50, else 25, 10, 5, nearest the middle (the lower on a tie), else the middle.
function roundest( lo, hi ) {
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

const gridTier = ( ev, name ) => {
	const g = gridOf( ev );
	return { g, r: g.tiers[ name ], width: Object.fromEntries( GRID_TIERS )[ name ] };
};
const firstRow = ( r, width ) => `at ${ width } the listing (${ r.W }px wide) shows ${ r.count } card${ 1 === r.count ? '' : 's' } a row`;

const GRID_READERS = {};
for ( const [ name ] of GRID_TIERS ) {
	GRID_READERS[ `gridColumns${ name }` ] = ( ev ) => {
		const { g, r, width } = gridTier( ev, name );
		if ( r.why ) {
			return no( r.why );
		}
		if ( 'fixed' !== g.kind ) {
			return no( 'auto' === g.kind ? 'the draft\'s grid is auto-fill, so its columns follow the minimum card width, not a count' : `the listing's grid template ("${ g.template || 'none' }") is neither a fixed count nor an auto-fill` );
		}
		if ( r.cards <= r.count ) {
			return no( `every card sits in the first row at ${ width } (${ r.cards } cards), so the draft may draw more columns than cards and the count is not read` );
		}
		return yes( r.count, `${ firstRow( r, width ) } (${ r.cards } cards shown) on a grid that fixes its column count` );
	};
	GRID_READERS[ `gridMinWidth${ name }` ] = ( ev ) => {
		const { g, r, width } = gridTier( ev, name );
		if ( r.why ) {
			return no( r.why );
		}
		if ( 'auto' !== g.kind ) {
			return no( 'fixed' === g.kind ? `the draft's grid fixes its column count ("${ g.template }"), so no minimum card width decides it` : `the listing's grid template ("${ g.template || 'none' }") is neither a fixed count nor an auto-fill` );
		}
		if ( null === r.colGap ) {
			return no( `one card a row at ${ width }: no gap between two cards to read, so the minimum card width is not decided` );
		}
		if ( r.cards <= r.count ) {
			return no( `every card sits in the first row at ${ width } (${ r.cards } cards), so more columns than cards may fit and the minimum is not decided` );
		}
		const [ lo, hi ] = minInterval( r.W, r.count, r.colGap );
		if ( lo > hi ) {
			return no( `shop-columns-unsatisfiable: ${ r.count } columns in ${ r.W }px with a ${ r.colGap }px gap need a minimum card width the theme cannot hold (${ CARD_MIN }px to ${ CARD_MAX }px)` );
		}
		if ( null !== g.declaredMin && g.declaredMin >= lo && g.declaredMin <= hi ) {
			return yes( Math.round( g.declaredMin ), `the draft's grid declares a ${ g.declaredMin }px minimum, which gives the ${ r.count } columns it draws at ${ width } (${ r.W }px wide, ${ r.colGap }px gap)` );
		}
		return yes( roundest( lo, hi ), `${ r.count } columns in ${ r.W }px with a ${ r.colGap }px gap at ${ width } come from any minimum from ${ lo }px to ${ hi }px; the roundest is written` );
	};
	GRID_READERS[ `gridColGap${ name }` ] = ( ev ) => {
		const { r, width } = gridTier( ev, name );
		if ( r.why ) {
			return no( r.why );
		}
		if ( null === r.colGap ) {
			return no( `one card a row at ${ width }: no gap between two cards to read` );
		}
		return r.colGap >= 0 && r.colGap <= GAP_MAX ? yes( r.colGap, `the first two cards of the listing's first row are ${ r.colGap }px apart at ${ width }` ) : no( `the cards are ${ r.colGap }px apart at ${ width }, outside the theme's 0 to ${ GAP_MAX }px` );
	};
	GRID_READERS[ `gridRowGap${ name }` ] = ( ev ) => {
		const { r, width } = gridTier( ev, name );
		if ( r.why ) {
			return no( r.why );
		}
		if ( null === r.rowGap ) {
			return no( `every card sits in one row at ${ width }: no space between rows to read` );
		}
		return r.rowGap >= 0 && r.rowGap <= GAP_MAX ? yes( r.rowGap, `the listing's second row starts ${ r.rowGap }px below its first at ${ width }` ) : no( `the rows are ${ r.rowGap }px apart at ${ width }, outside the theme's 0 to ${ GAP_MAX }px` );
	};
}
// Upright cards in a narrow auto-fill grid: the cards the draft draws two or more a row on the phone cannot be the one-a-row strip.
GRID_READERS.narrowLayout = ( ev ) => {
	const { g, r, width } = gridTier( ev, 'Mobile' );
	if ( r.why ) {
		return no( r.why );
	}
	if ( 'auto' !== g.kind ) {
		return no( 'fixed' === g.kind ? 'a fixed column count of 2 or more keeps the cards upright by itself, so the narrow layout is left as it is' : 'the listing\'s grid is of unknown kind' );
	}
	return r.count >= 2 ? yes( 'grid', `${ firstRow( r, width ) } on the phone, so its cards are upright, not the one-a-row strip` ) : no( `the draft shows one card a row at ${ width }, so the narrow layout is left as it is` );
};

export const READERS = {
	...GRID_READERS,
	countLabel: ( ev ) => {
		const w = countWording( ev.count );
		return w ? yes( w.words, `the listing's count reads "${ squash( ev.count.words ) }" (${ ev.count.key })` ) : no( ev.count ? `the listing's count "${ squash( ev.count.words ) }" holds no single number` : 'the draft shows no count of the listing (no results-count piece was placed)' );
	},
	countLabelSingle: ( ev ) => {
		const w = countWording( ev.count );
		const b = w ? countBranch( ev ) : null;
		if ( ! b ) {
			return no( w ? 'the count\'s logic has no one-product wording (no choice on the list length being 1)' : 'the draft shows no count of the listing' );
		}
		const at = w.words.lastIndexOf( squash( b.many ) );
		return at < 0 || ! squash( b.many ) ? no( `the count's one-product words "${ b.one }" do not stand in its wording "${ w.words }"` ) : yes( squash( `${ w.words.slice( 0, at ) }${ squash( b.one ) }${ w.words.slice( at + squash( b.many ).length ) }` ), `the count's logic gives "${ squash( b.one ) }" for one product and "${ squash( b.many ) }" for more` );
	},
	sortMenu: ( ev ) => {
		const s = sortOf( ev );
		if ( ! s?.options.length ) {
			return no( s ? 'the sort select has no options' : 'the draft shows no one sort select outside the listing' );
		}
		const unknown = s.options.filter( ( o ) => ! o.order );
		if ( unknown.length ) {
			return no( `the draft's sort option(s) ${ unknown.map( ( o ) => `"${ o.words }"` ).join( ', ' ) } order in a way neither WooCommerce nor the theme offers, so the menu is left as WooCommerce's` );
		}
		return yes( s.options.map( ( o ) => `${ o.order }|${ o.words }` ).join( '\n' ), `the draft's sort select ${ s.select.key } offers ${ s.options.map( ( o ) => `"${ o.words }" (${ o.order })` ).join( ', ' ) }` );
	},
	sortSaving: ( ev ) => {
		const s = sortOf( ev );
		return s?.options.some( ( o ) => 'sgs_biggest_saving' === o.order ) ? yes( true, 'a draft sort option orders by the saving downwards' ) : no( 'no draft sort option orders by the saving' );
	},
	sortSavingKey: ( ev ) => {
		const s = sortOf( ev );
		return s?.options.some( ( o ) => 'sgs_biggest_saving' === o.order ) ? yes( RRP_META, 'the saving order reads the recommended price the catalogue step stores' ) : no( 'no draft sort option orders by the saving' );
	},
	sortBrand: ( ev ) => {
		const s = sortOf( ev );
		return s?.options.some( ( o ) => 'sgs_brand_az' === o.order ) ? yes( true, 'a draft sort option orders by the brand as text' ) : no( 'no draft sort option orders by the brand' );
	},
	wholeAmounts: ( ev ) => {
		const words = ev.index.elements.filter( ( e ) => ev.inListing( e ) && shown( e ) && ! ev.index.children( e.key ).length ).map( ( e ) => String( e.words || '' ) );
		const found = words.flatMap( ( w ) => [ ...w.matchAll( AMOUNT ) ] );
		if ( ! found.length ) {
			return no( 'the listing shows no price' );
		}
		const zero = found.filter( ( m ) => '.00' === m[ 2 ] );
		const bare = found.filter( ( m ) => ! m[ 2 ] );
		if ( zero.length && bare.length ) {
			return no( `the listing prints whole amounts both ways ("${ zero[ 0 ][ 0 ] }" and "${ bare[ 0 ][ 0 ] }")` );
		}
		return zero.length ? yes( false, `the listing prints a whole amount with pence ("${ zero[ 0 ][ 0 ] }")` ) : bare.length ? yes( true, `the listing prints a whole amount with no pence ("${ bare[ 0 ][ 0 ] }")` ) : no( 'the listing shows no whole amount' );
	},
	drawerApply: ( ev ) => {
		const d = drawerButtons( ev );
		return d ? yes( true, `the drawer's apply button reads "${ textOf( d.apply ) }"` ) : no( ev.rail ? 'the rail holds no one button carrying the listing\'s count' : 'the draft has no filter rail' );
	},
	drawerApplyLabel: ( ev ) => {
		const d = drawerButtons( ev );
		const w = countWording( ev.count );
		if ( ! d || ! w ) {
			return no( ev.rail ? 'the rail holds no one button carrying the listing\'s count' : 'the draft has no filter rail' );
		}
		const hole = holesOf( ev.count.srcOwnText )[ 0 ];
		return yes( squash( textOf( d.apply ).replace( new RegExp( `\\{\\{\\s*${ hole.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' ) }\\s*\\}\\}` ), w.words ) ), `the drawer's apply button reads "${ textOf( d.apply ) }", the count reading "${ w.words }"` );
	},
	drawerClear: ( ev ) => {
		const d = drawerButtons( ev );
		const words = d?.clear ? textOf( d.clear ) : '';
		return words && ! holesOf( words ).length ? yes( words, `the button beside the drawer's apply button reads "${ words }"` ) : no( d ? 'the drawer\'s apply button has no one plain-worded button beside it' : 'the rail holds no drawer apply button' );
	},
	drawerCaps: ( ev ) => {
		const d = drawerButtons( ev );
		if ( ! d?.clear ) {
			return no( 'the rail holds no drawer apply and clear buttons' );
		}
		return caps( d.apply ) === caps( d.clear ) ? yes( caps( d.apply ), `the drawer's buttons draw their words ${ caps( d.apply ) ? 'in capitals' : 'as written' }` ) : no( 'the drawer\'s two buttons differ in capitals' );
	},
	panelStyle: ( ev ) => {
		if ( ! ev.rail ) {
			return no( 'the draft has no filter rail' );
		}
		const bg = styleOf( ev.rail, 'background(?:-color)?' );
		const border = styleOf( ev.rail, 'border(?:-width)?' );
		const clear = ( v ) => null == v || /^(transparent|none|rgba\(0,\s*0,\s*0,\s*0\))$/i.test( v ) || /^0(px)?\b/.test( v );
		return yes( clear( bg ) && clear( border ) ? 'plain' : 'panel', `the rail's background is ${ bg ?? 'unset' } and its border ${ border ?? 'unset' }` );
	},
	desktopHeading: ( ev ) => {
		const groups = ev.proposal.filterRail?.groups || [];
		if ( ! ev.rail || ! groups.length ) {
			return no( 'the draft has no filter rail with placed groups' );
		}
		const words = ev.index.elements.filter( ( e ) => shownAt( e, WIDE ) && ev.index.chain( e.key ).includes( ev.rail.key ) && squash( e.words ) && ! ev.index.children( e.key ).some( ( k ) => squash( ev.index.byKey.get( k )?.words ) ) );
		words.sort( ( x, y ) => ev.index.order( x.key ) - ev.index.order( y.key ) );
		if ( ! words.length ) {
			return no( 'the rail shows no words at the widest width' );
		}
		const first = groups[ 0 ];
		const inFirst = ev.index.chain( words[ 0 ].key ).includes( first.key );
		return yes( ! inFirst, inFirst ? `the rail's first words "${ squash( words[ 0 ].words ) }" are its first group's label: no heading above the groups` : `the rail shows "${ squash( words[ 0 ].words ) }" above its first group` );
	},
	railWidth: ( ev ) => {
		const w = ev.rail?.box?.[ WIDE ]?.w;
		return w ? yes( Math.round( w ), `the rail is ${ w }px wide at ${ WIDE }` ) : no( ev.rail ? `the rail is not shown at ${ WIDE }` : 'the draft has no filter rail' );
	},
	railGap: ( ev ) => {
		const r = ev.rail?.box?.[ WIDE ];
		const l = ev.listing?.box?.[ WIDE ];
		if ( ! r || ! l ) {
			return no( ev.rail ? 'the rail or the listing is not measured at the widest width' : 'the draft has no filter rail' );
		}
		const gap = Math.round( l.x - ( r.x + r.w ) );
		return gap >= 0 ? yes( gap, `the listing starts ${ gap }px after the rail's right edge at ${ WIDE }` ) : no( 'the listing does not sit to the right of the rail' );
	},
	toggleCount: ( ev ) => {
		if ( ! ev.toggle ) {
			return no( 'the draft has no filter button of its own' );
		}
		const holes = holesOf( ev.toggle.srcOwnText );
		return yes( holes.length > 0 && squash( String( ev.toggle.srcOwnText ).replace( /\{\{[^}]*\}\}/g, '' ) ).length > 0, `the filter button reads "${ squash( ev.toggle.srcOwnText ) }"` );
	},
	togglePlace: ( ev ) => {
		const t = ev.toggle?.box?.[ PHONE ];
		const s = sortOf( ev )?.select?.box?.[ PHONE ];
		const c = ev.count?.box?.[ PHONE ];
		if ( ! t || ! ( s || c ) ) {
			return no( ev.toggle ? 'the filter button, the count or the sort is not measured at the phone width' : 'the draft has no filter button of its own' );
		}
		const overlaps = ( a, b ) => a.y < b.y + b.h && b.y < a.y + a.h;
		const row = [ s, c ].filter( Boolean ).every( ( b ) => overlaps( t, b ) );
		return yes( row ? 'toolbar' : 'row', row ? `at ${ PHONE } the filter button shares a row with the ${ [ c && 'count', s && 'sort' ].filter( Boolean ).join( ' and ' ) }` : `at ${ PHONE } the filter button sits on its own row` );
	},
	// The theme's two Filter button looks: outlined (a 1px line round words in capitals, no icon, a light ground) and filled (the
	// theme's own, its default). The draft's button where it shows below the drawer width decides: a border of one width from 1px to
	// 2px on every side, a ground lighter than the line (or none) and no drawing inside is outlined; anything else keeps the default.
	toggleLook: ( ev ) => {
		const r = ev.toggle?.resolved?.[ PHONE ] ?? ev.toggle?.resolved?.[ 768 ] ?? null;
		if ( ! r ) {
			return no( ev.toggle ? 'the filter button is not measured below the drawer width' : 'the draft has no filter button of its own' );
		}
		const sides = [ 'top', 'right', 'bottom', 'left' ];
		const widths = sides.map( ( side ) => parseFloat( r[ `border-${ side }-width` ] ) || 0 );
		const lines = new Set( sides.map( ( side ) => r[ `border-${ side }-color` ] ) );
		const lineStyle = sides.every( ( side ) => 'solid' === r[ `border-${ side }-style` ] );
		const drawn = ( ev.inventory?.elements || [] ).some( ( e ) => [ 'svg', 'img' ].includes( e.tag ) && ev.index.chain( e.key ).includes( ev.toggle.key ) );
		const lum = ( c ) => {
			const m = /rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/.exec( String( c || '' ) );
			return ! m || ( undefined !== m[ 4 ] && 0 === Number( m[ 4 ] ) ) ? null : ( 0.2126 * m[ 1 ] + 0.7152 * m[ 2 ] + 0.0722 * m[ 3 ] ) / 255;
		};
		const ground = lum( r[ 'background-color' ] );
		const line = lum( [ ...lines ][ 0 ] );
		const outlined = new Set( widths ).size === 1 && widths[ 0 ] >= 1 && widths[ 0 ] <= 2 && lineStyle && 1 === lines.size && null !== line && ( null === ground || ground > line ) && ! drawn;
		return outlined
			? yes( 'outlined', `the filter button draws a ${ widths[ 0 ] }px ${ [ ...lines ][ 0 ] } line round its words on ${ null === ground ? 'no ground' : r[ 'background-color' ] }, with no icon` )
			: no( `the filter button is not drawn as an outline (${ drawn ? 'it holds an icon' : `border ${ widths.join( ' ' ) }px, ground ${ r[ 'background-color' ] }` }), so the theme's filled button stays` );
	},
	stickyTrigger: ( ev ) => {
		if ( ! ev.toggle ) {
			return no( 'the draft has no filter button of its own' );
		}
		const chain = ev.index.chain( ev.toggle.key ).map( ( k ) => ev.index.byKey.get( k ) );
		const pinned = chain.some( ( e ) => [ 'fixed', 'sticky' ].includes( e?.position?.[ PHONE ] ) );
		return yes( pinned, pinned ? `the filter button is pinned at ${ PHONE }` : `the filter button stays in the flow at ${ PHONE }` );
	},
	booleanPosition: ( ev ) => {
		const facet = ev.catalogue ? toggleFacet( ev.catalogue ).facet : null;
		const groups = ev.proposal.filterRail?.groups || [];
		if ( ! facet || ! ev.rail || ! groups.length ) {
			return no( facet ? 'the draft has no filter rail with placed groups' : 'the catalogue has no on-off facet' );
		}
		const words = [ facet.toggleLabel, facet.label ].filter( Boolean ).map( squash );
		const parent = ev.index.byKey.get( groups[ 0 ].key )?.parentKey;
		const rows = ev.index.elements.filter( ( e ) => e.parentKey === parent && ! groups.some( ( g ) => g.key === e.key ) && words.some( ( w ) => squash( e.allText ).includes( w ) ) );
		if ( 1 !== rows.length ) {
			return no( `the rail holds ${ rows.length } rows naming the on-off facet "${ facet.label }"` );
		}
		const at = ev.index.order( rows[ 0 ].key );
		const orders = groups.map( ( g ) => ev.index.order( g.key ) );
		return at > Math.max( ...orders ) ? yes( 'bottom', `the on-off row ${ rows[ 0 ].key } follows every placed group` ) : at < Math.min( ...orders ) ? yes( 'top', `the on-off row ${ rows[ 0 ].key } comes before every placed group` ) : no( 'the on-off row sits between the rail\'s groups' );
	},
	listSize: ( ev ) => {
		if ( ! ev.rail ) {
			return no( 'the draft has no filter rail' );
		}
		// The rows of the rail's tickable lists: the words of a catalogue term (or a brand) outside any button, as the chips are buttons.
		const names = new Set( [ ...( ev.catalogue?.facets || [] ).flatMap( ( f ) => ( f.terms || [] ).map( ( t ) => t.name ) ), ...( ev.catalogue?.products || [] ).map( ( p ) => p.brand ) ].filter( Boolean ).map( ( n ) => squash( n ).toLowerCase() ) );
		const rows = ev.index.elements.filter( ( e ) => shownAt( e, WIDE ) && ev.index.chain( e.key ).includes( ev.rail.key ) && names.has( squash( e.words ).toLowerCase() ) && ! ev.index.chain( e.key ).some( ( k ) => 'button' === ev.index.byKey.get( k )?.tag ) );
		const sizes = [ ...new Set( rows.map( ( e ) => px( e.resolved?.[ WIDE ]?.[ 'font-size' ] ) ) ) ];
		if ( ! rows.length ) {
			return no( 'the rail shows no list rows (a catalogue term\'s words outside a button) at the widest width' );
		}
		return 1 === sizes.length && null !== sizes[ 0 ] ? yes( sizes[ 0 ], `the rail's ${ rows.length } list rows read ${ sizes[ 0 ] }px at ${ WIDE }` ) : no( `the rail's list rows read different sizes (${ sizes.join( ', ' ) }) or none in px` );
	},
	sortSize: ( ev ) => {
		const s = sortOf( ev );
		const size = px( styleOf( s?.select, 'font-size' ) );
		return size ? yes( size, `the sort select's text is ${ size }px` ) : no( s ? 'the sort select states no px font size' : 'the draft shows no one sort select outside the listing' );
	},
};

// The decisions for the shop: { set: { mod: { value, evidence } }, unread: [ { option, why } ] }. `options`: data/shop-options.json's list.
export function decideShopOptions( artefacts, options = SHOP_OPTIONS ) {
	const ev = shopEvidence( artefacts );
	const own = ownAlternatives( artefacts.tree || [] );
	const set = { ...own.set };
	const unread = [ ...own.unread ];
	for ( const o of options ) {
		if ( 'ownAlternative' === o.read ) {
			! set[ o.option ] && ! unread.some( ( u ) => u.option === o.option ) && unread.push( { option: o.option, why: 'no node of the filled tree carries its ownAlternativeBelow mark (the draft has no filter rail, or the tree predates the mark)' } );
			continue;
		}
		if ( ! o.read ) {
			unread.push( { option: o.option, why: o.why } );
			continue;
		}
		const r = READERS[ o.read ]?.( ev );
		if ( ! r ) {
			unread.push( { option: o.option, why: `no reader "${ o.read }"` } );
		} else if ( 'why' in r ) {
			unread.push( { option: o.option, why: r.why } );
		} else {
			set[ o.option ] = { value: r.value, evidence: r.evidence };
		}
	}
	return { set, unread };
}

// The shop settings that are site options (SGS > Shop settings): read with get_option, written with update_option.
export const SITE_OPTIONS = [ 'sgs_shop_hide_zero_decimals' ];

// The read of the site's values of the given site options (get_option); the answer's `mods` key is the plan's `state.mods`.
export function shopOptionsStatePhp( options ) {
	return `$in = json_decode( base64_decode( '${ b64( options ) }' ), true );
$out = array();
foreach ( $in as $m ) { $out[ $m ] = get_option( $m, null ); }
echo wp_json_encode( array( 'mods' => (object) $out ) );`;
}

const blank = ( v ) => null == v || '' === v;
const same = ( a, b ) => ( 'boolean' === typeof b ? ( Boolean( a ) && ! [ '0', 'false', '' ].includes( String( a ) ) ) === b : String( a ) === String( b ) );

// The plan: { set: { mod: value }, exists: [ mod ], left: [ say ] } from the decisions and the site's values.
export function planShopOptions( decided, state ) {
	const mods = state?.mods || {};
	const out = { set: {}, exists: [], left: [] };
	for ( const [ m, d ] of Object.entries( decided.set ) ) {
		if ( blank( mods[ m ] ) ) {
			out.set[ m ] = d.value;
		} else if ( same( mods[ m ], d.value ) ) {
			out.exists.push( m );
		} else {
			out.left.push( `${ m } is ${ JSON.stringify( mods[ m ] ) } on the site, the draft's ${ JSON.stringify( d.value ) } (${ d.evidence }); it is left` );
		}
	}
	return out;
}

// The write: sets the planned site options (the boolean as the page stores it: 1 or empty).
export function shopOptionsApplyPhp( set ) {
	return `$set = json_decode( base64_decode( '${ b64( set ) }' ), true );
foreach ( $set as $m => $v ) { update_option( $m, $v ? '1' : '' ); }
echo wp_json_encode( array( 'set' => array_keys( $set ) ) );`;
}

const parse = ( text ) => JSON.parse( String( text ).slice( Math.max( 0, String( text ).indexOf( '{' ) ) ) );

// The id that sets where the on-off filter sits in the filter panel: it has no block attribute, its place in the tree is the setting.
const SWITCH_PLACE = 'sgs_shop_filter_boolean_position';
const holeless = ( s ) => squash( String( s ?? '' ).replace( /\{\{[^}]*\}\}/g, '' ) );

// The shop options as the template's tree takes them: { tree, placed, lines, notes, other } from the artefacts and the template's tree.
//   `termSlug`: the slug WooCommerce gave the on-off facet's term on the site ('' when the attribute or term is not made yet).
//   tree: the options placed on the owner blocks, the filter column and the product list in the shop layout container, the on-off filter placed as
//   an sgs/filter-switch block, the Filter button as an sgs/button.
//   placed: placeShopSettings' answer for the options with a block; lines: what each placed block says; notes: what was left or not placed;
//   other: the decided options no block, site option or switch place takes (reported, never written).
export function planShopBlocks( artefacts, tree, termSlug = '' ) {
	const decided = decideShopOptions( artefacts );
	const ev = shopEvidence( artefacts );
	const work = structuredClone( tree || [] );
	const lines = [];
	const notes = [];
	const { facet, notes: facetNotes } = artefacts.catalogue ? toggleFacet( artefacts.catalogue ) : { facet: null, notes: [] };
	notes.push( ...facetNotes.map( ( n ) => `shop options: ${ n }` ) );
	if ( facet ) {
		const position = 'bottom' === decided.set[ SWITCH_PLACE ]?.value ? 'bottom' : 'top';
		if ( ! termSlug ) {
			notes.push( `shop options: the on-off filter "${ facet.label }" (pa_${ facet.slug }) has no term on the site yet, so the switch is not placed; the catalogue step makes it and the next build places the switch` );
		} else {
			const r = placeFilterSwitch( work, { attribute: facet.slug, term: termSlug, label: facet.toggleLabel || '' }, position );
			r.placed && lines.push( `on-off filter -> sgs/filter-switch (attribute ${ facet.slug }, term ${ termSlug }) as the ${ 'bottom' === position ? 'last' : 'first' } block of the filter panel` );
			notes.push( ...r.notes.map( ( n ) => `shop options: ${ n }` ) );
		}
	}
	// The theme's shop layout draws the filter column to the left of the product list, so only a draft measured that way (it has a gap
	// between the two, railGap) gets the layout container.
	if ( ev.rail && decided.set.sgs_shop_layout_gap ) {
		const r = placeShopLayout( work );
		r.placed && lines.push( 'filter column and product list -> sgs/container with the shop layout class' );
		notes.push( ...r.notes.map( ( n ) => `shop options: ${ n }` ) );
	}
	if ( ev.toggle ) {
		const r = placeFilterToggle( work, holeless( ev.toggle.srcOwnText ) || 'Filter', decided.set.sgs_shop_toggle_place?.value );
		// A toolbar button with no sort menu to sit beside keeps its row ahead of the layout, so the line reads where it landed.
		const { block, class: toggle } = SHOP_COPY.button;
		r.placed && lines.push( `filter button -> sgs/button with the class sgs-shop-filters__toggle, ahead of the ${ findBlock( work, block, `${ toggle }--toolbar` ) ? 'sort menu' : 'shop layout' }` );
		notes.push( ...r.notes.map( ( n ) => `shop options: ${ n }` ) );
	}
	const wanted = Object.fromEntries( Object.entries( decided.set ).filter( ( [ m ] ) => ! SITE_OPTIONS.includes( m ) && SWITCH_PLACE !== m ) );
	const placed = placeShopSettings( work, wanted );
	notes.push( ...placed.left.map( ( l ) => `shop options: ${ l }` ), ...placed.unplaced.map( ( u ) => `shop options: ${ u.option } is not written: ${ u.why }` ) );
	return { tree: placed.tree, placed, lines, notes, other: placed.other, decided };
}

// The decided options placed on the archive-product tree before the site build hashes and builds it: { tree, notes }. A tree with no
// shop surface in the manifest is returned as it is. `termSlug`: see planShopBlocks.
export function shopBlockTree( { repo, client, tree, termSlug = '', artefacts = readShopArtefacts( { repo, client } ) } ) {
	if ( ! artefacts ) {
		return { tree, notes: [] };
	}
	const plan = planShopBlocks( artefacts, tree, termSlug );
	return { tree: plan.tree, notes: plan.notes };
}

// The shop options placed on a template copy a site run makes (site-run.mjs, between the passes), as the site build places them on its
// own copy (lib/site-build-plan.mjs): on the shop template and on any other shop template holding the filter column. The decisions read
// the copy being placed on (its ownAlternativeBelow marks come from this run's Fill), never the copy an earlier run left on disk.
// `termOf` gives the on-off filter's term slug (switchTermSlug), asked only for a copy that takes the options. { tree, notes }; any other
// template, or a client with no shop surface, keeps its tree as it is.
export function shopCopyTree( { repo, client, slug, tree, termOf = () => '' } ) {
	const artefacts = 'archive-product' === slug || holdsShopPanel( slug, tree ) ? readShopArtefacts( { repo, client } ) : null;
	return artefacts ? shopBlockTree( { repo, client, tree, termSlug: termOf(), artefacts: { ...artefacts, tree } } ) : { tree, notes: [] };
}

// The slug WooCommerce gave the on-off facet's term on the site ('' when there is no such facet, or the term is not made yet).
export function switchTermSlug( { repo, client, runPhp } ) {
	const artefacts = readShopArtefacts( { repo, client } );
	const { facet } = artefacts?.catalogue ? toggleFacet( artefacts.catalogue ) : { facet: null };
	return facet ? String( parse( runPhp( toggleStatePhp( facet ) ) ).termSlug || '' ) : '';
}

const valueText = ( v ) => ( 'string' === typeof v ? v : JSON.stringify( v ) );

// Runs the step: prints each decision and each option it cannot decide, says where each decided option lands in the template, and with
// `apply` writes the planned site option and reads it back. Returns the number of failures.
export function runShopOptions( { repo, client, runPhp, apply, log = console.log, error = console.error } ) {
	const artefacts = readShopArtefacts( { repo, client } );
	if ( ! artefacts ) {
		log( 'shop options: no surfaces.json entry builds the shop template, nothing to write' );
		return 0;
	}
	const { facet } = artefacts.catalogue ? toggleFacet( artefacts.catalogue ) : { facet: null };
	const plan = planShopBlocks( artefacts, artefacts.tree || [], facet ? switchTermSlug( { repo, client, runPhp } ) : '' );
	const { decided, placed } = plan;
	const all = Object.keys( decided.set );
	log( `shop options (${ artefacts.key }): ${ all.length } decided by the draft, ${ decided.unread.length } not` );
	all.forEach( ( m ) => log( `  ${ m } = ${ JSON.stringify( decided.set[ m ].value ) }: ${ decided.set[ m ].evidence }` ) );
	decided.unread.forEach( ( u ) => log( `  not written: ${ u.option }: ${ u.why }` ) );
	// The options with a block to land on are placed in the template tree by the site build (lib/site-build-plan.mjs); the dry run of the
	// same placement says where each goes and what it would leave.
	placed.written.forEach( ( w ) => log( `  ${ w.option } -> ${ w.block } ${ w.attr }${ 'value' === w.part ? '' : ` (${ w.part })` } = ${ valueText( w.value ) }${ w.snapped ? ` (${ w.snapped })` : '' }: set on the block when the site build makes the archive-product template` ) );
	plan.lines.forEach( ( l ) => log( `  ${ l }: placed when the site build makes the archive-product template` ) );
	plan.notes.forEach( ( n ) => log( `note: ${ n }` ) );
	log( `  ${ placed.written.length } to put on blocks, ${ placed.exists.length } already on them, ${ placed.left.length } left, ${ placed.unplaced.length } with no block or value to put` );
	plan.other.forEach( ( m ) => log( `  not written: ${ m }: no block, site option or switch place takes it` ) );
	const names = all.filter( ( m ) => SITE_OPTIONS.includes( m ) );
	if ( ! names.length ) {
		return 0;
	}
	const set = { set: Object.fromEntries( names.map( ( m ) => [ m, decided.set[ m ] ] ) ) };
	const site = planShopOptions( set, parse( runPhp( shopOptionsStatePhp( names ) ) ) );
	site.left.forEach( ( l ) => log( `note: ${ l }` ) );
	log( `  ${ Object.keys( site.set ).length } site option(s) to set, ${ site.exists.length } already set, ${ site.left.length } left` );
	if ( ! apply || ! Object.keys( site.set ).length ) {
		return 0;
	}
	runPhp( shopOptionsApplyPhp( site.set ) );
	const again = planShopOptions( set, parse( runPhp( shopOptionsStatePhp( names ) ) ) );
	if ( Object.keys( again.set ).length ) {
		error( `FAILED: the shop options ${ Object.keys( again.set ).join( ', ' ) } are not set after the write` );
		return 1;
	}
	log( `  done: ${ Object.keys( site.set ).length } site option(s) set` );
	return 0;
}
