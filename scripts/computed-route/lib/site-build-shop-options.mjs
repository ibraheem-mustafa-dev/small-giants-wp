// The shop options (Spec 48 FR-48-61): the shop settings the theme's shop template reads (the count's words, the sort menu, the
// filter panel, the drawer's words and width, the narrow layout), set from what the shop draft draws. Neither Fill nor
// part-look can reach them; this step of the site build (`site-build.mjs --shop-options`, and a whole build) decides each from the
// shop surface's artefacts. The listing's columns, gaps and card minimum width and the filter column's width and gap are not among
// them: Fill writes those through the main resolver (the product list's derived record, lib/setting-record-host.mjs; the shop layout
// container takes over its wrapper's tracks and gap, lib/site-build-shop-layout.mjs). `data/shop-options.json` lists every option with the reader that decides it, or why the step never
// writes it. Where a decided value lands:
//   - On the owner block's attribute in the shop template (shop plan Task 4): the plugin's shop-settings/settings.json says which
//     block and attribute each `sgs_shop_*` id became (lib/site-build-shop-blocks.mjs::placeShopSettings). The site build puts them
//     on the archive-product tree, and on any other shop template holding the filter column (holdsShopPanel), before it hashes and
//     builds that template (lib/site-build-plan.mjs, `shopBlockTree` below), so a changed value rebuilds the template and
//     `--shop-options` only reports where each lands.
//   - The shop layout container around the filter column and the product list is placed first where the draft draws the column to the
//     left of the list (lib/site-build-shop-layout.mjs::placeShopLayout, `railBeside`); the sticky gap lands on `sgs/container`'s own
//     attribute (the container bridge, lib/site-build-shop-blocks.mjs::CONTAINER_BRIDGE);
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
//   - `sgs_shop_hide_zero_decimals` and `sgs_shop_separate_bag_lines` are site options on SGS > Shop settings, not theme mods
//     (SITE_OPTIONS): the step reads and writes them with get_option and update_option. The second is decided by pressing the
//     draft's add button (lib/draft-add-press.mjs, `add-press.json`), not from the shop surface's markup.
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
import { isCut } from './draft-list.mjs';
import { emptyLookLeft, emptyStateOf, fillShopEmpty } from './draft-shop-empty.mjs';
import { lookContext } from './written-look.mjs';
import { permalinkOf } from './fill-route.mjs';
import { findBlock, holdsShopPanel, placeFilterSwitch, placeFilterToggle, placeShopHeading, placeShopLine, placeShopSettings, SHOP_COPY, SHOP_SETTINGS } from './site-build-shop-blocks.mjs';
import { shopFacts } from './draft-shop-query.mjs';
import { placeShopLayout } from './site-build-shop-layout.mjs';
import { loadAddPress } from './draft-add-press.mjs';
import { draftTokenLookup, resolvedOrRaw } from './draft-tokens.mjs';
import { GRID_TIERS, PHONE, WIDE, firstRow, gridOf as gridRead } from './grid-track.mjs';
import { readDraftText } from '../../parity/lib/text-colour-ruling.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
export const SHOP_OPTIONS = JSON.parse( fs.readFileSync( path.join( HERE, '..', 'data', 'shop-options.json' ), 'utf8' ) ).options;
const RRP_META = '_sgs_rrp';
const b64 = ( v ) => Buffer.from( JSON.stringify( v ) ).toString( 'base64' );
const squash = ( s ) => String( s ?? '' ).replace( /\s+/g, ' ' ).trim();
const shownAt = ( e, w ) => Boolean( e?.visible?.[ w ] );
const shown = ( e ) => Object.values( e?.visible || {} ).some( Boolean );
const declOf = ( text, prop ) => new RegExp( `(?:^|;)\\s*${ prop }\\s*:\\s*([^;]+)`, 'i' ).exec( text || '' )?.[ 1 ]?.trim() ?? null;
const styleOf = ( e, prop ) => declOf( e?.attrs?.style, prop );
const px = ( v ) => ( /^-?\d+(?:\.\d+)?px$/.test( String( v ?? '' ).trim() ) ? parseFloat( v ) : null );
const AMOUNT = /[£$€]\s?(\d[\d,]*)(\.\d{1,2})?/g;

// The shop's root-relative address from the client's page map (`/shop/` when it has no shop row).
function shopAddress( build ) {
	const file = path.join( build, 'page-map.json' );
	const map = fs.existsSync( file ) ? JSON.parse( fs.readFileSync( file, 'utf8' ) ) : [];
	const rows = Array.isArray( map ) ? map : map.rows || [];
	const row = rows.find( ( r ) => 'shop' === r.postType );
	return ( row && permalinkOf( row, rows ) ) || '/shop/';
}

// The shop surface's artefacts for a client: { entry, key, inventory, proposal, tree, source, catalogue, heading, address } (each null when
// its file or draft rule is absent), or null when no surfaces.json entry builds the shop template.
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
	const catalogue = loadCatalogue( repo, client );
	return {
		// Read only where a written look is placed.
		looks: () => lookContext( { client, repo, draftFile: draft } ),
		entry, key,
		inventory: json( path.join( build, 'skeleton', `${ key }.inventory.json` ) ),
		proposal: json( path.join( build, 'skeleton', `${ key }.proposal.json` ) ),
		tree: json( copyFile( build, 'archive-product' ) ) || ( entry.tree ? json( path.join( build, entry.tree ) ) : null ),
		source: draft && fs.existsSync( draft ) ? readDraftText( draft ) : null,
		productFields: productFieldsOf( folder ),
		catalogue,
		handoff: folder,
		heading: fs.existsSync( folder ) ? shopFacts( { folder, catalogue } ).heading : null,
		addPress: loadAddPress( build ),
		address: shopAddress( build ),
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
	// The listing's own loop: the first loop inside the listing element beyond the ones around it (a card's own loops come after).
	const loops = ( e ) => ( e?.membership || [] ).filter( ( m ) => 'sc-for' === m.kind );
	const listed = listing ? index.elements.filter( inListing ).map( ( e ) => loops( e )[ loops( listing ).length ] ).find( Boolean )?.list ?? null : null;
	const ev = { ...a, index, proposal, L, template, listing, listed, inListing, rail, count, ...openedStates( inventory, index, rail ) };
	return { ...ev, toggle: proposal.filterRail?.toggle ? index.byKey.get( proposal.filterRail.toggle ) : toggleOf( ev ) };
}

// What the shop's own controls open, as the inventory saved it (`inventory.revealed`, each record with the state that shows it,
// lib/skeleton-reveal.mjs): `drawer`, the rail's elements in the simplest state that shows a rail the phone page does not; `added`,
// the elements no page as it opens has, each once, with `inRail` saying whether it sits in the filter rail.
function openedStates( inventory, index, rail ) {
	const states = new Map();
	for ( const r of inventory.revealed || [] ) {
		const k = JSON.stringify( r.reveal?.keys ?? null );
		states.set( k, [ ...( states.get( k ) || [] ), r ] );
	}
	const added = new Map();
	const opened = [];
	for ( const [ state, list ] of states ) {
		const own = new Map( list.map( ( r ) => [ r.key, r ] ) );
		const chain = ( key, seen = [] ) => {
			const e = own.get( key ) || index.byKey.get( key );
			return e && ! seen.includes( key ) ? chain( e.parentKey, [ ...seen, key ] ) : seen;
		};
		const inRail = ( r ) => Boolean( rail ) && chain( r.key ).includes( rail.key );
		list.filter( ( r ) => ! index.byKey.has( r.key ) && ! added.has( r.key ) ).forEach( ( r ) => added.set( r.key, { ...r, inRail: inRail( r ), chain: chain( r.key ) } ) );
		if ( rail && ! shownAt( rail, PHONE ) && shownAt( own.get( rail.key ), PHONE ) ) {
			opened.push( { keys: Object.keys( JSON.parse( state ) || {} ).length, records: list.filter( inRail ).map( ( r ) => ( { ...r, chain: chain( r.key ), pageHas: index.byKey.has( r.key ) } ) ) } );
		}
	}
	opened.sort( ( a, b ) => a.keys - b.keys || a.records.length - b.records.length );
	return { drawer: opened[ 0 ]?.records || [], added: [ ...added.values() ] };
}

// The words of the catalogue's terms and brands, lower case: what a filter row or a chosen filter is named by.
const termNames = ( ev ) => new Set( [ ...( ev.catalogue?.facets || [] ).flatMap( ( f ) => ( f.terms || [] ).map( ( t ) => t.name ) ), ...( ev.catalogue?.products || [] ).map( ( p ) => p.brand ) ].filter( Boolean ).map( ( n ) => squash( n ).toLowerCase() ) );

// The rows of the rail's tickable lists: a term's or brand's words in the rail, outside any button (the chips are buttons).
function listRowsOf( ev ) {
	const names = termNames( ev );
	return ev.rail ? ev.index.elements.filter( ( e ) => shownAt( e, WIDE ) && ev.index.chain( e.key ).includes( ev.rail.key ) && names.has( squash( e.words ).toLowerCase() ) && ! ev.index.chain( e.key ).some( ( k ) => 'button' === ev.index.byKey.get( k )?.tag ) ) : [];
}

// One value read on each list row's own `<label>` (its count, its tick box), every row agreeing: { value, count } or { why }.
function onListRows( ev, of, what ) {
	const rows = listRowsOf( ev );
	const values = rows.map( ( row ) => {
		const label = ev.index.chain( row.key ).find( ( k ) => 'label' === ev.index.byKey.get( k )?.tag );
		const inside = label ? ev.index.elements.filter( ( e ) => e.key !== row.key && shownAt( e, WIDE ) && ev.index.chain( e.key ).includes( label ) ) : [];
		return of( inside );
	} ).filter( ( v ) => null !== v && undefined !== v );
	const found = [ ...new Set( values ) ];
	if ( ! values.length ) {
		return { why: `the rail's list rows (${ rows.length }) show no ${ what }` };
	}
	return 1 === found.length ? { value: found[ 0 ], count: values.length } : { why: `the rail's list rows differ in ${ what } (${ found.join( ', ' ) })` };
}

const listCountOf = ( inside ) => inside.find( ( e ) => /^\(?\d+\)?$/.test( squash( e.words ) ) ) || null;
const onListRowsAs = ( of, what, say ) => ( ev ) => {
	const r = onListRows( ev, of, what );
	return r.why ? no( r.why ) : yes( r.value, `the ${ r.count } list rows' ${ what } ${ say( r.value ) }` );
};

// The chosen filters: the buttons only a picked filter adds, each named by a term, alone or behind its group's name.
function chosenChips( ev ) {
	const names = [ ...termNames( ev ) ];
	return ( ev.added || [] ).filter( ( e ) => 'button' === e.tag && shown( e ) ).map( ( e ) => {
		const words = squash( e.words ).toLowerCase();
		const name = names.find( ( n ) => words === n || ( words.endsWith( n ) && /:\s*$/.test( words.slice( 0, -n.length ) ) ) );
		return name ? { ...e, grouped: words !== name } : null;
	} ).filter( Boolean );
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

// Every template element inside the draft's filter rail, a filter group drawn only when its data asks included.
const railElements = ( ev ) => {
	const node = templateNode( ev, ev.rail );
	return node ? allEls( node ) : [];
};

// The one value `read` gives the hover look (`style-hover`) of every rail element `is` picks: { value, count }, or { why }.
function railHover( ev, what, is, read ) {
	const found = railElements( ev ).filter( is );
	const values = [ ...new Set( found.map( ( n ) => read( n.attrs?.[ 'style-hover' ] ) ) ) ];
	if ( ! found.length || ( 1 === values.length && null === values[ 0 ] ) ) {
		return { why: ev.rail ? `the draft's filter rail shows no ${ what } with a hover look` : 'the draft has no filter rail' };
	}
	return 1 === values.length ? { value: values[ 0 ], count: found.length } : { why: `the rail's ${ what } elements answer a hover differently (${ values.join( ', ' ) })` };
}

// A colour swatch: a button with no words or children whose fill the data gives.
const isSwatch = ( n ) => 'button' === n.tag && ! textOf( n ) && ! allEls( n ).length && holesOf( declOf( n.attrs?.style, 'background(?:-color)?' ) || '' ).length > 0;
// A tickable list row: a label holding a checkbox.
const isListRow = ( n ) => 'label' === n.tag && allEls( n ).some( ( c ) => 'input' === c.tag && 'checkbox' === c.attrs?.type );

// The space between the rail's colour swatches as its swatch rows state it: { value } when every row states the same pixel gap.
function swatchGapOf( ev ) {
	const rows = [ ...new Set( railElements( ev ).filter( isSwatch ).map( ( b ) => {
		let row = b.parent;
		while ( row && /^sc-/.test( row.tag ) ) {
			row = row.parent;
		}
		return row;
	} ) ) ];
	const values = [ ...new Set( rows.map( ( r ) => styleOf( r, 'gap' ) ) ) ];
	return 1 === values.length && null !== px( values[ 0 ] ) ? yes( values[ 0 ], `the rail's colour swatches sit ${ values[ 0 ] } apart` ) : no( rows.length ? 'the rail\'s swatch rows state no one gap' : 'the rail draws no colour swatch' );
}

// The chips blocks of a tree's swatch filters: those of the attribute filter right after a heading with the swatch class, which
// the theme draws as round swatches of each term's colour, never as word chips.
export function swatchChipsOf( tree ) {
	const chipsIn = ( n ) => ( 'woocommerce/product-filter-chips' === n.name ? [ n ] : ( n.innerBlocks || [] ).flatMap( chipsIn ) );
	return tree.flatMap( ( n, i ) => [ ...( /(^|\s)sgs-filter-swatches(\s|$)/.test( n.attributes?.className || '' ) && 'woocommerce/product-filter-attribute' === tree[ i + 1 ]?.name ? chipsIn( tree[ i + 1 ] ) : [] ), ...swatchChipsOf( n.innerBlocks || [] ) ] );
}

// A swatch filter's chips take the swatch rows' own gap, whatever gap the draft's word chips have. Returns how many blocks took it.
export function placeSwatchGap( tree, gap ) {
	const swatches = swatchChipsOf( tree );
	swatches.forEach( ( c ) => ( c.attributes = { ...c.attributes, sgsChipGap: { desktop: gap } } ) );
	return swatches.length;
}

// The sort select outside the listing and its options mapped to the orders the theme offers.
function sortOf( ev ) {
	const selects = ev.index.elements.filter( ( e ) => 'select' === e.tag && shown( e ) && ! ev.inListing( e ) );
	return 1 === selects.length ? { select: selects[ 0 ], options: sortOptionsOf( { index: ev.index, select: selects[ 0 ], L: ev.L, fields: ev.productFields || {} } ) } : null;
}

// Whether the draft draws the filter column to the left of the listing at the widest width (the column's right edge is not past the
// listing's left edge), the one layout the theme's two-column shop layout draws.
export const railBeside = ( ev ) => {
	const r = ev.rail?.box?.[ WIDE ];
	const l = ev.listing?.box?.[ WIDE ];
	return Boolean( r && l && l.x >= r.x + r.w );
};

// A colour written as itself (a draft's own variable name means nothing on the site).
const literalColour = ( v ) => ( /^(#[0-9a-f]{3,8}|rgba?\([^)]*\))$/i.test( String( v ?? '' ).trim() ) ? String( v ).trim() : null );
// The rail's collapsible group headings (a button whose markup states aria-expanded), each with its arrow's wrapper and the count
// beside the arrow; and the one value `read` finds across them.
const oneOfGroupHeads = ( ev, read, what ) => {
	if ( ! ev.rail ) {
		return no( 'the draft has no filter rail' );
	}
	const inRail = ev.index.elements.filter( ( e ) => ev.index.chain( e.key ).includes( ev.rail.key ) );
	const heads = inRail.filter( ( e ) => 'button' === e.tag && /\saria-expanded=/.test( e.snippet || '' ) ).map( ( head ) => {
		const arrow = inRail.find( ( e ) => 'svg' === e.tag && ev.index.chain( e.key ).includes( head.key ) );
		const wrap = arrow && arrow.parentKey !== head.key ? ev.index.byKey.get( arrow.parentKey ) : null;
		return { arrow, wrap, count: wrap ? inRail.find( ( e ) => e.parentKey === wrap.key && 'svg' !== e.tag ) : null };
	} ).filter( ( h ) => h.count );
	const values = [ ...new Set( heads.map( read ) ) ];
	return 1 === values.length && values[ 0 ] ? yes( values[ 0 ], `the rail's ${ heads.length } group headings state one ${ what }: ${ values[ 0 ] }` ) : no( heads.length ? `the group headings state no one ${ what }` : 'the rail has no group heading with a count beside its arrow' );
};
const no = ( why ) => ( { why } );
const yes = ( value, evidence ) => ( { value, evidence } );
// The draft's on-off facet, its filter groups and the rows beside them that name the facet.
const onOffRows = ( ev ) => {
	const facet = ev.catalogue ? toggleFacet( ev.catalogue ).facet : null;
	const groups = ev.proposal.filterRail?.groups || [];
	const words = [ facet?.toggleLabel, facet?.label ].filter( Boolean ).map( squash );
	const parent = groups.length ? ev.index.byKey.get( groups[ 0 ].key )?.parentKey : null;
	return { facet, groups, rows: ev.index.elements.filter( ( e ) => null != parent && e.parentKey === parent && ! groups.some( ( g ) => g.key === e.key ) && words.some( ( w ) => squash( e.allText ).includes( w ) ) ) };
};
// How much a shape's stroke adds to its width where a line ends at 45 degrees, as an arrow's arms do: a shape's box is measured without its stroke.
const strokeSpan = ( arrow ) => {
	const box = arrow.box?.[ WIDE ];
	const view = Number( String( arrow.attrs?.viewBox ?? '' ).trim().split( /[\s,]+/ )[ 2 ] );
	const stroke = parseFloat( /\sstroke-width="([\d.]+)/.exec( arrow.svg || '' )?.[ 1 ] );
	return box?.w > 0 && view > 0 && stroke > 0 ? stroke * box.w / view * Math.SQRT1_2 : 0;
};
// The width the arrow is drawn at, point to point, at the widest width: the boxes of the shapes inside its svg and their stroke ('' when none is measured).
const shapeBoxes = ( ev, arrow ) => ( arrow ? ev.index.elements.filter( ( e ) => e.parentKey === arrow.key ).map( ( e ) => e.box?.[ WIDE ] ).filter( ( b ) => b?.w > 0 ) : [] );
const arrowWidth = ( ev, arrow ) => {
	const boxes = shapeBoxes( ev, arrow );
	return boxes.length ? `${ Math.round( ( Math.max( ...boxes.map( ( b ) => b.x + b.w ) ) - Math.min( ...boxes.map( ( b ) => b.x ) ) + strokeSpan( arrow ) ) * 10 ) / 10 }px` : '';
};

// The space between a heading's count and its arrow as the eye sees it, on both sides: the draft's drawing can sit inside its
// svg box, and the theme's arrow is a square of side width/√2 turned 45 degrees (border-box), so it reaches past its own box.
// The setting is a box gap, so it takes the stated gap plus the drawing's inset plus that reach; where the drawing is not
// measured it takes the stated gap.
const drawnGap = ( ev, { wrap, arrow } ) => {
	const stated = styleOf( wrap, 'gap' );
	const width = parseFloat( arrowWidth( ev, arrow ) );
	const box = arrow.box?.[ WIDE ];
	if ( ! /^[\d.]+px$/.test( stated || '' ) || ! width || ! box ) {
		return stated;
	}
	const inset = Math.min( ...shapeBoxes( ev, arrow ).map( ( b ) => b.x ) ) - box.x - strokeSpan( arrow ) / 2;
	return `${ Math.round( ( parseFloat( stated ) + inset + width * ( 1 - Math.SQRT1_2 ) / 2 ) * 10 ) / 10 }px`;
};

// ── The rail's price range and tickable rows ──
// The bar a browser draws for a range input it is left to style: 8px, centred in the input's box, whatever the box's height.
const NATIVE_TRACK = 8;
// The rail's range input when it is the browser's own control (no thumb rules of the draft's): { range } or { why }.
function nativeRange( ev ) {
	const range = ev.rail ? ev.index.elements.find( ( e ) => 'input' === e.tag && 'range' === e.attrs?.type && ev.index.chain( e.key ).includes( ev.rail.key ) ) : null;
	if ( ! range ) {
		return no( ev.rail ? 'the filter rail draws no price range' : 'the draft has no filter rail' );
	}
	return /::(-webkit-slider|-moz-range)-thumb/.test( ev.source || '' ) ? no( `the draft styles its own range handles, which neither of the theme's two slider looks is read against` ) : { range };
}
// The first row drawn under the range's bar, beside it, or undefined.
const rowUnder = ( ev, range ) => {
	const box = range.box?.[ WIDE ];
	return box ? ev.index.elements.find( ( e ) => e !== range && e.parentKey === range.parentKey && e.box?.[ WIDE ] && e.box[ WIDE ].y >= box.y + ( box.h + NATIVE_TRACK ) / 2 ) : undefined;
};
// The group the range sits in, by its heading (the button stating aria-expanded), or null.
const rangeHead = ( ev, range ) => {
	const chain = ev.index.chain( range.key );
	return ev.index.elements.find( ( e ) => 'button' === e.tag && /\saria-expanded=/.test( e.snippet || '' ) && chain.includes( e.parentKey ) ) || null;
};
// The space between two edges of measured boxes, in whole pixels, or null when it is not a sensible space.
const spaceOf = ( from, to ) => {
	const v = Math.round( to - from );
	return Number.isFinite( v ) && v >= 0 && v <= 48 ? `${ v }px` : null;
};
// The rail's tickable rows as drawn at the widest width: every shown label holding a checkbox.
const railRows = ( ev ) => {
	if ( ! ev.rail ) {
		return [];
	}
	const held = new Set( ev.index.elements.filter( ( e ) => 'input' === e.tag && 'checkbox' === e.attrs?.type ).flatMap( ( e ) => ev.index.chain( e.key ) ) );
	return ev.index.elements.filter( ( e ) => 'label' === e.tag && held.has( e.key ) && shownAt( e, WIDE ) && ev.index.chain( e.key ).includes( ev.rail.key ) );
};
const oneOfRows = ( ev, read, what ) => {
	const rows = railRows( ev );
	const values = [ ...new Set( rows.map( read ) ) ];
	return 1 === values.length && values[ 0 ] ? yes( values[ 0 ], `the rail's ${ rows.length } tickable rows state one ${ what }: ${ values[ 0 ] }` ) : no( rows.length ? `the rail's tickable rows state no one ${ what }` : 'the rail shows no tickable row (a label holding a checkbox) at the widest width' );
};

// ── The listing's grid ──
// The grid's columns, gaps and card minimum width are no longer decided here: the skeleton reads the draft's listing at the
// product list block (`woocommerce/product-template`, lib/skeleton-propose.mjs, rule `readsRegion`) and Fill writes
// sgsShopGridColumns, sgsShopGridGap and sgsShopCardMinWidth through the resolver from the block's derived record
// (lib/setting-record-host.mjs, lib/resolve-track-min.mjs). What stays is the one decision about the kind of grid: the narrow layout,
// read from the cards' measured boxes at the three widths the inventory holds (lib/grid-track.mjs, the reader shared with the related
// products): upright cards when the draft's auto-fill grid shows two or more cards a row on the phone.
const gridMemo = new WeakMap();

function gridOf( ev ) {
	if ( ! gridMemo.has( ev ) ) {
		gridMemo.set( ev, gridRead( ev ) );
	}
	return gridMemo.get( ev );
}

const gridTier = ( ev, name ) => {
	const g = gridOf( ev );
	return { g, r: g.tiers[ name ], width: Object.fromEntries( GRID_TIERS )[ name ] };
};

const GRID_READERS = {};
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

// A draft that shows its whole list (no pager, no load-more button: the list is never cut) asks for as many products at once as
// the setting takes; a list past that keeps the button and, past what the theme serves, its numbered pages.
const wholeList = ( option ) => ( ev ) => {
	if ( ! ev.L || ! ev.listed ) {
		return no( 'the draft\'s listing loop was not read, so whether it shows the whole list is not known' );
	}
	if ( isCut( ev.L, ev.listed ) ) {
		return no( `the draft cuts its list ${ ev.listed } to a part (it pages it or loads more), so the theme's own batches are kept` );
	}
	return yes( SHOP_SETTINGS.find( ( r ) => r.ids?.[ option ] ).max, `the draft draws every product of ${ ev.listed } at once, with no pager or load-more button` );
};

// The space a padding shorthand states at both sides ('' when the two differ or are nothing).
const sidePadding = ( value ) => {
	const parts = String( value ).trim().split( /\s+/ );
	const right = parts[ 1 ] ?? parts[ 0 ];
	const left = parts[ 3 ] ?? right;
	return right === left && px( right ) > 0 ? right : '';
};
// Whether a row's buttons sit edge to edge, left to right, on one line.
const edgeToEdge = ( row ) => row.map( ( e ) => e.box[ WIDE ] ).sort( ( a, b ) => a.x - b.x ).every( ( box, i, all ) => ! i || ( Math.abs( box.y - all[ i - 1 ].y ) < 1 && box.x - ( all[ i - 1 ].x + all[ i - 1 ].w ) < 1 ) );

export const READERS = {
	...GRID_READERS,
	wholeListBatch: wholeList( 'sgs_shop_batch_size' ),
	wholeListFirstLoad: wholeList( 'sgs_shop_desktop_first_load' ),
	separateLines: ( ev ) => {
		const r = ev.addPress;
		if ( ! r?.found || ! r.lines ) {
			return no( r ? `pressing the draft's add button did not say: ${ r.found ? `"${ r.pressed }" twice changed no basket list in one clear way` : r.why }` : 'no add-press record: run site-run.mjs with its fill stage' );
		}
		return yes( 'separate' === r.lines, `pressing "${ r.pressed }" twice on ${ r.page } ${ 'separate' === r.lines ? 'made two lines' : 'raised one line\'s number' }` );
	},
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
		const { facet, groups, rows } = onOffRows( ev );
		if ( ! facet || ! ev.rail || ! groups.length ) {
			return no( facet ? 'the draft has no filter rail with placed groups' : 'the catalogue has no on-off facet' );
		}
		if ( 1 !== rows.length ) {
			return no( `the rail holds ${ rows.length } rows naming the on-off facet "${ facet.label }"` );
		}
		const at = ev.index.order( rows[ 0 ].key );
		const orders = groups.map( ( g ) => ev.index.order( g.key ) );
		return at > Math.max( ...orders ) ? yes( 'bottom', `the on-off row ${ rows[ 0 ].key } follows every placed group` ) : at < Math.min( ...orders ) ? yes( 'top', `the on-off row ${ rows[ 0 ].key } comes before every placed group` ) : no( 'the on-off row sits between the rail\'s groups' );
	},
	// The theme's two price slider looks: its own (two ringed handles) and thin (solid round handles on a slim track, small plain
	// prices). A range input the draft leaves to the browser draws a solid handle, so it is thin; a draft that styles its own
	// handles is not decided here.
	priceLook: ( ev ) => {
		const r = nativeRange( ev );
		if ( r.why ) {
			return r;
		}
		const ranges = ev.index.elements.filter( ( e ) => 'input' === e.tag && 'range' === e.attrs?.type && ev.index.chain( e.key ).includes( ev.rail.key ) );
		return yes( 1 === ranges.length ? 'thin-max' : 'thin', `the draft's price range ${ r.range.key } is the browser's own control, with a solid handle, one of ${ ranges.length } in the rail` );
	},
	priceTrack: ( ev ) => {
		const r = nativeRange( ev );
		return r.why ? r : yes( `${ NATIVE_TRACK }px`, `the draft's price range ${ r.range.key } is the browser's own control, whose bar is ${ NATIVE_TRACK }px` );
	},
	priceBarAbove: ( ev ) => {
		const { range, why } = nativeRange( ev );
		if ( ! range ) {
			return no( why );
		}
		const head = rangeHead( ev, range )?.box?.[ WIDE ];
		const box = range.box?.[ WIDE ];
		const value = head && box ? spaceOf( head.y + head.h, box.y + ( box.h - NATIVE_TRACK ) / 2 ) : null;
		return value ? yes( value, `the bar starts ${ value } under its group's heading at ${ WIDE }` ) : no( 'the range input and its group heading are not both measured' );
	},
	priceBarBelow: ( ev ) => {
		const { range, why } = nativeRange( ev );
		if ( ! range ) {
			return no( why );
		}
		const box = range.box?.[ WIDE ];
		const next = rowUnder( ev, range );
		const value = next ? spaceOf( box.y + ( box.h + NATIVE_TRACK ) / 2, next.box[ WIDE ].y ) : null;
		return value ? yes( value, `the row under the bar starts ${ value } below it at ${ WIDE }` ) : no( 'the range input has no measured row under it' );
	},
	priceSpaceUnder: ( ev ) => {
		const { range, why } = nativeRange( ev );
		if ( ! range ) {
			return no( why );
		}
		const row = rowUnder( ev, range )?.box?.[ WIDE ];
		const body = ev.index.byKey.get( range.parentKey );
		const box = body?.box?.[ WIDE ];
		const pad = px( body?.resolved?.[ WIDE ]?.[ 'padding-bottom' ] );
		const last = row && ! ev.index.elements.some( ( e ) => e.parentKey === range.parentKey && e.box?.[ WIDE ] && e.box[ WIDE ].y >= row.y + row.h );
		const value = last && box && null !== pad ? spaceOf( row.y + row.h, box.y + box.h - pad ) : null;
		return value ? yes( value, `the price group keeps ${ value } under the row below its bar, inside its own padding, at ${ WIDE }` ) : no( 'the price group has no measured last row under its range' );
	},
	priceHeadingValue: ( ev ) => {
		const { range, why } = nativeRange( ev );
		if ( ! range ) {
			return no( why );
		}
		const head = rangeHead( ev, range );
		const inHead = head ? ev.index.elements.filter( ( e ) => shownAt( e, WIDE ) && ev.index.chain( e.key ).includes( head.key ) ) : [];
		const found = inHead.filter( ( e ) => 1 === [ ...squash( e.words ).matchAll( AMOUNT ) ].length );
		if ( 1 !== found.length ) {
			return no( 'the price group\'s heading names no one amount of money' );
		}
		const words = squash( found[ 0 ].words ).replace( AMOUNT, '%s' );
		return yes( words, `the price group's heading reads "${ squash( found[ 0 ].words ) }" beside its name` );
	},
	drawerSideSpace: ( ev ) => {
		const rail = templateNode( ev, ev.rail );
		if ( ! rail || ! ev.L ) {
			return no( 'the draft has no filter rail' );
		}
		const holes = allEls( rail ).map( ( e ) => /(?:^|;)\s*padding\s*:\s*\{\{\s*([\w.]+)\s*\}\}/.exec( e.attrs.style || '' )?.[ 1 ] ).filter( Boolean );
		const branches = holes.flatMap( ( h ) => valuesOf( ev.L, h ) ).flatMap( ( v ) => ( 'ConditionalExpression' === v.type ? [ v.consequent, v.alternate ] : [ v ] ) );
		const sides = [ ...new Set( branches.map( ( n ) => ( 'StringLiteral' === n.type ? sidePadding( n.value ) : '' ) ).filter( Boolean ) ) ];
		return 1 === sides.length ? yes( sides[ 0 ], `the rail's padding ${ holes.join( ', ' ) } states ${ sides[ 0 ] } at its sides` ) : no( 'the rail binds no one side padding to its drawer' );
	},
	segmentHeight: ( ev ) => {
		if ( ! ev.rail ) {
			return no( 'the draft has no filter rail' );
		}
		const rows = new Map();
		ev.index.elements.filter( ( e ) => 'button' === e.tag && e.box?.[ WIDE ] && shownAt( e, WIDE ) && ev.index.chain( e.key ).includes( ev.rail.key ) )
			.forEach( ( e ) => rows.set( e.parentKey, [ ...( rows.get( e.parentKey ) || [] ), e ] ) );
		const strips = [ ...rows.values() ].filter( ( row ) => row.length >= 3 && edgeToEdge( row ) );
		const values = [ ...new Set( strips.flat().map( ( e ) => e.resolved?.[ WIDE ]?.[ 'min-height' ] ).filter( ( v ) => px( v ) > 0 ) ) ];
		return 1 === values.length ? yes( values[ 0 ], `the rail's one-choice rows state a min-height of ${ values[ 0 ] }` ) : no( strips.length ? 'the rail\'s one-choice rows state no one min-height' : 'the rail has no row of buttons drawn edge to edge' );
	},
	groupArrowSize: ( ev ) => oneOfGroupHeads( ev, ( h ) => arrowWidth( ev, h.arrow ), 'group arrow width' ),
	listRow: ( ev ) => oneOfRows( ev, ( e ) => {
		const r = e.resolved?.[ WIDE ];
		return r && r[ 'padding-top' ] === r[ 'padding-bottom' ] ? r[ 'padding-top' ] : null;
	}, 'space above and below their words' ),
	listRowHeight: ( ev ) => oneOfRows( ev, ( e ) => ( px( e.resolved?.[ WIDE ]?.[ 'min-height' ] ) > 0 ? e.resolved[ WIDE ][ 'min-height' ] : null ), 'smallest height' ),
	swatchHover: ( ev ) => {
		const r = railHover( ev, 'colour swatch', isSwatch, ( hover ) => {
			const scale = /^scale\(\s*([\d.]+)\s*\)$/.exec( declOf( hover, 'transform' ) || '' )?.[ 1 ];
			return scale ? Math.round( Number( scale ) * 100 ) : null;
		} );
		if ( r.why ) {
			return r;
		}
		return r.value > 100 && r.value <= 130 ? yes( r.value, `the rail's colour swatch grows to ${ r.value }% on hover` ) : no( `the rail's colour swatch scales to ${ r.value }% on hover, outside the setting's 100 to 130` );
	},
	listHover: ( ev ) => {
		const tokens = draftTokenLookup( ev.handoff );
		const r = railHover( ev, 'tickable list row', isListRow, ( hover ) => {
			const colour = declOf( hover, 'color' );
			const resolved = colour ? resolvedOrRaw( colour, tokens ) : null;
			return resolved && ! /var\(|\{\{/.test( resolved ) ? resolved : null;
		} );
		return r.why ? r : yes( r.value, `the rail's tickable list rows turn ${ r.value } on hover` );
	},
	listSize: ( ev ) => {
		if ( ! ev.rail ) {
			return no( 'the draft has no filter rail' );
		}
		const rows = listRowsOf( ev );
		const sizes = [ ...new Set( rows.map( ( e ) => px( e.resolved?.[ WIDE ]?.[ 'font-size' ] ) ) ) ];
		if ( ! rows.length ) {
			return no( 'the rail shows no list rows (a catalogue term\'s words outside a button) at the widest width' );
		}
		return 1 === sizes.length && null !== sizes[ 0 ] ? yes( sizes[ 0 ], `the rail's ${ rows.length } list rows read ${ sizes[ 0 ] }px at ${ WIDE }` ) : no( `the rail's list rows read different sizes (${ sizes.join( ', ' ) }) or none in px` );
	},
	listWeight: ( ev ) => {
		const rows = listRowsOf( ev );
		const weights = [ ...new Set( rows.map( ( e ) => String( e.resolved?.[ WIDE ]?.[ 'font-weight' ] ?? '' ) ).filter( Boolean ) ) ];
		return 1 === weights.length ? yes( weights[ 0 ], `the rail's ${ rows.length } list rows' words are weight ${ weights[ 0 ] }` ) : no( rows.length ? `the rail's list rows are drawn at different weights (${ weights.map( ( x ) => `${ x } on ${ rows.filter( ( e ) => String( e.resolved?.[ WIDE ]?.[ 'font-weight' ] ) === x ).length }` ).join( ', ' ) }), which one setting for every row cannot hold` : 'the rail shows no list rows at the widest width' );
	},
	listCountSize: onListRowsAs( ( inside ) => px( listCountOf( inside )?.resolved?.[ WIDE ]?.[ 'font-size' ] ), 'count size', ( v ) => `is ${ v }px` ),
	listCountColour: onListRowsAs( ( inside ) => literalColour( styleOf( listCountOf( inside ), 'color' ) ), 'count colour', ( v ) => `is ${ v }` ),
	listBoxSize: onListRowsAs( ( inside ) => px( styleOf( inside.find( ( e ) => 'input' === e.tag && 'checkbox' === e.attrs?.type ), 'width' ) ), 'tick box width', ( v ) => `is ${ v }px` ),
	drawerHeadingSize: ( ev ) => {
		// The title of the drawer's own header: words the page as it opens does not have, beside a button it does not have either.
		const only = ev.drawer.filter( ( e ) => ! e.pageHas && shownAt( e, PHONE ) );
		const titles = only.filter( ( e ) => 'button' !== e.tag && squash( e.words ) && ! e.chain.slice( 1 ).some( ( k ) => only.some( ( o ) => o.key === k && 'button' === o.tag ) ) && only.some( ( o ) => 'button' === o.tag && o.parentKey === e.parentKey ) );
		const size = 1 === titles.length ? px( titles[ 0 ].resolved?.[ PHONE ]?.[ 'font-size' ] ) : null;
		return size ? yes( size, `the opened drawer's title "${ squash( titles[ 0 ].words ) }" is ${ size }px at ${ PHONE }` ) : no( ev.drawer.length ? 'the opened drawer has no one title beside its close button' : 'the draft opens no filter drawer at the phone width' );
	},
	activePlace: ( ev ) => {
		const chips = chosenChips( ev ).filter( ( e ) => shownAt( e, WIDE ) );
		if ( ! ev.rail || ! chips.length ) {
			return no( 'no state the draft\'s own filters open showed a chosen filter' );
		}
		const out = chips.filter( ( e ) => ! e.inRail );
		return yes( out.length ? 'bar' : 'panel', `a picked filter's chip sits ${ out.length ? 'outside' : 'inside' } the filter panel at ${ WIDE } ("${ squash( ( out[ 0 ] || chips[ 0 ] ).words ) }")` );
	},
	// The chips of a chosen filter outside the panel, painted with a ground of their own, are the theme's filled pills; a chip
	// with none (or a white one) is its outlined look, the default.
	activeLook: ( ev ) => {
		const chips = chosenChips( ev );
		// A button whose template the panel also draws is one of the panel's own choices, not the chip of a picked one.
		const tplOf = ( e ) => String( e.key ).replace( /#\d+$/, '' );
		const panels = new Set( chips.filter( ( e ) => e.inRail ).map( tplOf ) );
		const out = chips.filter( ( e ) => shownAt( e, WIDE ) && ! e.inRail && ! panels.has( tplOf( e ) ) );
		if ( ! ev.rail || ! out.length ) {
			return no( 'no state the draft\'s own filters open showed a chosen filter outside the panel' );
		}
		const ground = ( e ) => styleOf( e, 'background-color' ) ?? styleOf( e, 'background' );
		const filled = out.filter( ( e ) => ! /^(none|transparent|white|#fff(?:fff)?|rgb\(255, ?255, ?255\))?$/i.test( ground( e ) ?? '' ) );
		return filled.length === out.length ? yes( 'pills', `a chosen filter's chip is painted ${ ground( out[ 0 ] ) } ("${ squash( out[ 0 ].words ) }")` ) : no( 'the draft\'s chosen filters have no ground of their own, so the outlined chips stay' );
	},
	// A drop-down whose styles leave the arrow to the browser: the browser's own arrow, which the box makes room for.
	sortArrow: ( ev ) => {
		const s = sortOf( ev );
		if ( ! s || ! ev.source ) {
			return no( s ? 'the draft\'s own styles are not to hand to show who draws the arrow' : 'the page draws no one sort drop-down' );
		}
		const style = s.select.attrs?.style || '';
		const drawn = /(?:^|;)\s*(?:-webkit-)?appearance\s*:\s*none/i.test( style ) || /url\(|gradient\(/i.test( `${ styleOf( s.select, 'background' ) ?? '' } ${ styleOf( s.select, 'background-image' ) ?? '' }` ) || /(?:^|[\s,}>])select\b[^{}]*\{[^{}]*appearance\s*:\s*none/i.test( ev.source );
		return drawn ? no( 'the draft draws the drop-down\'s arrow itself' ) : yes( 'browser', 'the draft\'s sort drop-down keeps the browser\'s own arrow' );
	},
	activePrefix: ( ev ) => {
		const chips = chosenChips( ev );
		const kinds = [ ...new Set( chips.map( ( e ) => e.grouped ) ) ];
		return 1 === kinds.length ? yes( kinds[ 0 ], `a chosen filter reads "${ squash( chips[ 0 ].words ) }"` ) : no( chips.length ? 'the chosen filters are worded two ways' : 'no state the draft\'s own filters open showed a chosen filter' );
	},
	groupGap: ( ev ) => oneOfGroupHeads( ev, ( h ) => drawnGap( ev, h ), 'space between a group heading\'s count and arrow' ),
	groupCountSize: ( ev ) => oneOfGroupHeads( ev, ( h ) => h.count?.resolved?.[ WIDE ]?.[ 'font-size' ], 'group count text size' ),
	groupCountColour: ( ev ) => oneOfGroupHeads( ev, ( h ) => literalColour( styleOf( h.count, 'color' ) ), 'group count colour' ),
	priceLabelColour: ( ev ) => {
		if ( ! ev.rail ) {
			return no( 'the draft has no filter rail' );
		}
		// The prices beside the rail's range input, each taking the nearest colour stated on it or around it.
		const inRail = ev.index.elements.filter( ( e ) => ev.index.chain( e.key ).includes( ev.rail.key ) );
		const range = inRail.find( ( e ) => 'input' === e.tag && 'range' === e.attrs?.type );
		const around = range ? inRail.filter( ( e ) => /^\s*[£$€]\s?\d/.test( e.words || '' ) && ev.index.chain( e.key ).includes( range.parentKey ) ) : [];
		const colours = [ ...new Set( around.map( ( e ) => literalColour( [ e.key, ...ev.index.chain( e.key ) ].map( ( k ) => styleOf( ev.index.byKey.get( k ), 'color' ) ).find( Boolean ) ) ) ) ];
		return 1 === colours.length && colours[ 0 ] ? yes( colours[ 0 ], `the ${ around.length } prices beside the rail's range input are ${ colours[ 0 ] }` ) : no( range ? 'the prices beside the range input state no one literal colour' : 'the rail shows no range input' );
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
export const SITE_OPTIONS = [ 'sgs_shop_hide_zero_decimals', 'sgs_shop_separate_bag_lines' ];

// The read of the site's values of the given site options (get_option); the answer's `mods` key is the plan's `state.mods`.
export function shopOptionsStatePhp( options ) {
	return `$in = json_decode( base64_decode( '${ b64( options ) }' ), true );
$out = array();
foreach ( $in as $m ) { $out[ $m ] = get_option( $m, null ); }
echo wp_json_encode( array( 'mods' => (object) $out ) );`;
}

// Whether the site has said nothing: no option at all, or an empty one the draft's value is not already (an off switch stores empty).
const unset = ( v, value ) => null == v || ( '' === v && false !== value );
const same = ( a, b ) => ( 'boolean' === typeof b ? ( Boolean( a ) && ! [ '0', 'false', '' ].includes( String( a ) ) ) === b : String( a ) === String( b ) );

// The plan: { set: { mod: value }, exists: [ mod ], left: [ say ] } from the decisions and the site's values.
export function planShopOptions( decided, state ) {
	const mods = state?.mods || {};
	const out = { set: {}, exists: [], left: [] };
	for ( const [ m, d ] of Object.entries( decided.set ) ) {
		if ( unset( mods[ m ], d.value ) ) {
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
// The width the draft draws its on-off switch at, at the widest width: the one wordless box of the on-off row that is wider than tall ('' when
// the row, or one such box in it, is not found).
const switchWidth = ( ev ) => {
	const { rows } = onOffRows( ev );
	const boxes = 1 === rows.length ? ev.index.elements.filter( ( e ) => e.key !== rows[ 0 ].key && ev.index.chain( e.key ).includes( rows[ 0 ].key ) && ! squash( e.allText ) && e.box?.[ WIDE ]?.h > 0 && e.box[ WIDE ].w > e.box[ WIDE ].h ) : [];
	return 1 === boxes.length ? `${ Math.round( boxes[ 0 ].box[ WIDE ].w * 10 ) / 10 }px` : '';
};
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
			const r = placeFilterSwitch( work, { attribute: facet.slug, term: termSlug, label: facet.toggleLabel || '', trackWidth: switchWidth( ev ) }, position );
			r.placed && lines.push( `on-off filter -> sgs/filter-switch (attribute ${ facet.slug }, term ${ termSlug }) as the ${ 'bottom' === position ? 'last' : 'first' } block of the filter panel` );
			notes.push( ...r.notes.map( ( n ) => `shop options: ${ n }` ) );
		}
	}
	// The theme's shop layout draws the filter column to the left of the product list, so only a draft measured that way gets the layout
	// container. Its width and gap are the draft's wrapper's own settings, which Fill wrote and placeShopLayout moves onto it.
	if ( railBeside( ev ) ) {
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
	// A draft whose shop heading follows the filter state: the built heading takes the rule, found by the words the draft shows.
	const h1 = artefacts.heading ? ev.index.elements.find( ( e ) => /^h[1-6]$/.test( e.tag ) && `{{ ${ artefacts.heading.binding } }}` === squash( e.srcOwnText ) ) : null;
	if ( h1 ) {
		const r = placeShopHeading( work, artefacts.heading, squash( h1.words ), artefacts.catalogue?.facets || [] );
		r.placed && lines.push( `shop heading -> sgs/heading follows ${ artefacts.heading.filters.join( ', then ' ) }${ artefacts.heading.names.length ? `; saved headings: ${ artefacts.heading.names.join( ', ' ) }` : '' }` );
		notes.push( ...r.notes.map( ( n ) => `shop options: ${ n }` ) );
	}
	// The lines beside that heading which follow the same filters take their words the same way.
	for ( const line of artefacts.heading?.lines || [] ) {
		const el = ev.index.elements.find( ( e ) => `{{ ${ line.binding } }}` === squash( e.srcOwnText ) );
		if ( el ) {
			const r = placeShopLine( work, line, artefacts.heading.filters, squash( el.words ), artefacts.catalogue?.facets || [] );
			r.placed && lines.push( `shop line -> sgs/label shows ${ line.words.join( ', then ' ) } for ${ artefacts.heading.filters.join( ', then ' ) }` );
			notes.push( ...r.notes.map( ( n ) => `shop options: ${ n }` ) );
		}
	}
	// What a list that comes up empty shows (a brand with no product, a filter or a search that matches nothing): the draft's
	// words for its listing, in every template's product collection that lists the page's own query.
	const state = emptyStateOf( { source: artefacts.source, list: ev.listed } );
	const address = artefacts.address || '/shop/';
	const looks = artefacts.looks?.();
	if ( fillShopEmpty( work, state, address, looks ) ) {
		lines.push( `empty shop -> woocommerce/product-collection-no-results with ${ state ? 'the draft\'s words' : 'the theme\'s sentence' } and a button to ${ address }` );
		notes.push( ...emptyLookLeft( state, looks ).map( ( l ) => `shop options: ${ l }` ) );
	}
	const swatchGap = swatchGapOf( ev );
	if ( swatchGap.value && placeSwatchGap( work, swatchGap.value ) ) {
		lines.push( `colour swatches -> the swatch filter's chips take a ${ swatchGap.value } gap (${ swatchGap.evidence })` );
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
