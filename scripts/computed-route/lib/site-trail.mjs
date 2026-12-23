// A site trail (Spec 48 FR-48-123): a breadcrumb trail at the top of a page's first section that the draft repeats on other
// pages is site furniture, not page content. The plugin draws it on every page from one template part (`breadcrumbs`), the option
// `sgs_breadcrumbs` and each page's `_sgs_breadcrumbs` meta, so the route keeps it out of the page's tree and writes those three.
//
// The path of one trail:
//   propose  markSiteTrail: the skeleton's trail node gets `siteTrail: true` (every other trail is left as it was).
//   fill     the node is read and resolved as any node, but is no child of its host (lib/fill-skeleton.mjs::skeletonNodes), so
//            the host's children, gaps and spacing are read without it. It stays in the Filled tree, marked.
//   build    withoutSiteTrail: the tree a page is built from leaves it out.
//   after    recordTrails, planSiteTrail: the client's `sites/<client>/build/site-trail.json` holds what each page's draft showed
//   fill     and the plan made from it (the part's one look, the option, each page's meta, and every setting pages disagree on).
//   site     lib/site-trail-site.mjs writes the three.
//   solve    Solve compares the drawn trail like any element; what it would change in the look goes to the part when every
//            compared page asks for it, and is reported otherwise (mergeAsks).
// Pure except siteTrailOfSurface, which reads the inventories.
import fs from 'fs';
import path from 'path';
import { trailOf } from './skeleton-child-slots.mjs';
import { instanceKey } from './fact-key.mjs';
import { parentRow } from './site-build-map.mjs';

export const RECORD = 'site-trail.json';
export const OPTION = 'sgs_breadcrumbs';
export const META = '_sgs_breadcrumbs';
export const PART_SLUG = 'breadcrumbs';
// The settings of a placed trail that say what one page shows, not how the site's trail looks.
const PAGE_KEYS = [ 'middleCrumbLabel', 'middleCrumbUrl', 'currentCrumbLabel', 'className', 'sgsCustomCssId', 'sgsCustomCssNote' ];
// The settings the plugin draws in the section's own text colour where the part sets none.
const COLOURS = [ 'linkColour', 'separatorColour', 'currentColour', 'linkColourHover', 'separatorColourHover', 'currentColourHover' ];
const REST_COLOURS = COLOURS.slice( 0, 3 );
// The Custom CSS Fill writes for a root colour no setting holds.
const ROOT_COLOUR = /^\s*&\s*\{\s*color\s*:\s*([^;{}]+?)\s*;?\s*\}\s*$/;
// Templates whose trail a template piece places from the shop's own data (lib/template-piece-breadcrumbs.mjs).
const PIECE_TEMPLATES = [ 'single-product' ];

// Whether a block draws a trail of links: the decisions data's rules.drawsChildren row with a `trail` reading.
export function trailBlockTest( facts ) {
	const blocks = new Set( ( facts?.decisions?.rules?.drawsChildren?.blocks ?? [] ).filter( ( b ) => b.trail ).map( ( b ) => b.block ) );
	return ( name ) => blocks.has( name );
}

const canon = ( v ) => JSON.stringify( v, ( k, x ) => ( x && 'object' === typeof x && ! Array.isArray( x ) ? Object.fromEntries( Object.keys( x ).sort().map( ( y ) => [ y, x[ y ] ] ) ) : x ) );
const lower = ( v ) => String( v ?? '' ).replace( /\s+/g, ' ' ).trim().toLowerCase();
const shown = ( e ) => ! e.visible || Object.values( e.visible ).some( Boolean );

// The trail at the top of an inventory's first section: { key, pattern, next } or null. It is the innermost element reading as a
// trail with exactly one separator between each two crumbs, holding the first words the page shows. `pattern` is what two pages'
// trails share: the first crumb's words and address and the separator. `next` is the key of the element drawn after it.
export function topTrail( inventory ) {
	const elements = inventory?.elements ?? [];
	const byKey = new Map( elements.map( ( e ) => [ e.key, e ] ) );
	const kids = new Map();
	elements.forEach( ( e ) => kids.set( e.parentKey, [ ...( kids.get( e.parentKey ) ?? [] ), e ] ) );
	const m = { kids: ( e ) => kids.get( e.key ) ?? [] };
	const first = elements.find( ( e ) => shown( e ) && String( e.words ?? '' ).trim() );
	for ( let e = first; e; e = byKey.get( e.parentKey ) ) {
		const t = m.kids( e ).length ? trailOf( e, m ) : null;
		if ( ! t ) {
			continue;
		}
		if ( t.separators.length !== t.links.length ) {
			return null;
		}
		const home = t.links[ 0 ];
		let next = null;
		for ( let x = e; x && ! next; x = byKey.get( x.parentKey ) ) {
			const beside = x.parentKey ? m.kids( byKey.get( x.parentKey ) ?? {} ) : [];
			next = beside.slice( beside.indexOf( x ) + 1 ).find( ( s ) => shown( s ) && ! [ 'absolute', 'fixed' ].includes( s.position ) ) ?? null;
		}
		return { key: e.key, pattern: canon( [ lower( home.words ), String( home.attrs?.href ?? '' ), t.glyph ?? 'svg' ] ), next: next?.key ?? null };
	}
	return null;
}

// Whether surface `key` is one whose trail can be a site trail, and the draft page it is (its intake skeleton).
const pageOf = ( entry ) => ( entry?.intakeSurface && /^page-/.test( entry.intakeSurface ) && ! PIECE_TEMPLATES.includes( entry.target?.template ) ? entry.intakeSurface : null );

// The draft pages whose trail at the top has `pattern`, from each surface's saved inventory (the skeleton's own, else intake's).
function inventoriesOf( { buildDir, surfaces } ) {
	const out = new Map();
	for ( const [ key, entry ] of Object.entries( surfaces ) ) {
		const page = pageOf( entry );
		const file = page && [ path.join( buildDir, 'skeleton', `${ key }.inventory.json` ), path.join( buildDir, 'intake', 'inventories', `${ page }.json` ) ].find( ( f ) => fs.existsSync( f ) );
		file && ! out.has( page ) && out.set( page, file );
	}
	return out;
}

const SEEN = new Map();
function topTrailOfFile( file ) {
	const stamp = fs.statSync( file ).mtimeMs;
	const held = SEEN.get( file );
	if ( held?.stamp === stamp ) {
		return held.trail;
	}
	const trail = topTrail( JSON.parse( fs.readFileSync( file, 'utf8' ) ) );
	SEEN.set( file, { stamp, trail } );
	return trail;
}

// The site trail of one surface: { key, next, pages } when its draft page has a trail at the top of its first section and another
// draft page has one of the same pattern there, else null. `inventory` is this surface's own.
export function siteTrailOfSurface( { buildDir, surfaces, surface, inventory } ) {
	const page = pageOf( surfaces[ surface ] );
	const own = page ? topTrail( inventory ) : null;
	if ( ! own ) {
		return null;
	}
	const pages = [ ...inventoriesOf( { buildDir, surfaces } ) ].filter( ( [ other, file ] ) => other !== page && topTrailOfFile( file )?.pattern === own.pattern ).map( ( [ other ] ) => other );
	return pages.length ? { key: own.key, next: own.next, pages: pages.sort() } : null;
}

const keyOf = ( ref ) => ( 'string' === typeof ref?.tpl ? ref.tpl : ref?.tpl ? instanceKey( ref.tpl ) : null );

// Marks the skeleton's trail node for `trail` (siteTrailOfSurface's answer): `siteTrail: true`, and where the node names no
// wrapper after it, the element drawn after it, so the space below the trail is read as its own margin (lib/fill-space-after.mjs).
// `isTrail( block )`: whether the block draws a trail (rules.drawsChildren `trail`). Mutates the tree; returns the node or null.
export function markSiteTrail( tree, { trail, isTrail, finder } ) {
	let hit = null;
	const walk = ( list, parent ) => list.forEach( ( n ) => {
		if ( ! hit && parent && isTrail( n.name ) && keyOf( n.draftRef ) === trail.key ) {
			hit = n;
		}
		walk( n.innerBlocks ?? [], n );
	} );
	walk( tree, null );
	if ( hit ) {
		hit.siteTrail = true;
		if ( ! hit.draftSpaceAfter && trail.next && finder( trail.next ) ) {
			hit.draftSpaceAfter = finder( trail.next );
		}
	}
	return hit;
}

// A tree without its site trail nodes: the same tree object when it holds none.
export function withoutSiteTrail( tree ) {
	let cut = false;
	const go = ( list ) => list.filter( ( n ) => ( cut ||= !! n.siteTrail, ! n.siteTrail ) ).map( ( n ) => ( n.innerBlocks?.length ? { ...n, innerBlocks: go( n.innerBlocks ) } : n ) );
	const out = go( tree );
	return cut ? out : tree;
}

// What one Filled tree shows of a trail: { site: { node, textColour } } for a marked trail (`textColour` the nearest block above
// that sets one, null when none does), { placed: true } for a trail the page keeps in its own content, {} for no trail.
export function trailIn( tree, isTrail ) {
	let out = {};
	const walk = ( list, textColour ) => list.forEach( ( n ) => {
		if ( n.siteTrail ) {
			out = { site: { node: n, textColour } };
		} else if ( isTrail( n.name ) && ! out.site ) {
			out = { placed: true };
		}
		walk( n.innerBlocks ?? [], n.attributes?.textColour || textColour );
	} );
	walk( tree, null );
	return out;
}

// The record's `surfaces` after a run: each surface of `trees` ({ key: Filled tree }) is its trail ({ ref, attributes,
// textColour }), null when its draft page shows none, or left out when the page places a trail of its own. Surfaces the run did
// not Fill keep what the record held.
export function recordTrails( held, { trees, surfaces, isTrail } ) {
	const out = { ...( held ?? {} ) };
	for ( const [ key, tree ] of Object.entries( trees ) ) {
		if ( ! pageOf( surfaces[ key ] ) || ! tree ) {
			continue;
		}
		const found = trailIn( tree, isTrail );
		delete out[ key ];
		if ( found.site ) {
			const { className = '', ...attributes } = found.site.node.attributes ?? {};
			out[ key ] = { block: found.site.node.name, ref: className.split( /\s+/ ).find( ( c ) => c.startsWith( 'cr-ref-' ) ) ?? null, attributes, textColour: found.site.textColour };
		} else if ( ! found.placed ) {
			out[ key ] = null;
		}
	}
	return out;
}

// The kind of view the plugin's `types` names for a row of the page map (class-page-breadcrumbs.php::view): the posts page is a
// list page (`archive`), the basket, checkout and account pages are `shop-steps`, the shop page is `shop`.
export function viewType( row, template = row.template ) {
	if ( 'shop' === row.postType || 'archive-product' === template ) {
		return 'shop';
	}
	if ( /(^|-)(cart|checkout|account|order)(-|$)/.test( `${ template ?? '' }` ) || /^(cart|basket|checkout|my-account)$/.test( row.slug ) ) {
		return 'shop-steps';
	}
	return 'home' === template ? 'archive' : row.postType;
}
const PAGE_TYPES = [ 'page', 'shop', 'post', 'product' ];
// The post type a template's trail speaks for.
const TEMPLATE_ROWS = { single: 'post' };

// The page-map rows each recorded surface speaks for: [ { surface, row, type } ]. A template surface's trail speaks for every
// row of its post type that no surface of its own records; the front page is left out (the plugin draws no trail there).
function rowsSpoken( { recorded, surfaces, rows } ) {
	const out = new Map();
	const own = ( key ) => rows.find( ( r ) => PAGE_TYPES.includes( r.postType ) && r.slug === key ) ?? rows.find( ( r ) => PAGE_TYPES.includes( r.postType ) && r.route === key );
	const add = ( surface, row, template ) => {
		const id = `${ row.postType }/${ row.slug }`;
		'front-page' !== row.template && ! out.has( id ) && out.set( id, { surface, row, type: viewType( row, template ) } );
	};
	const keys = Object.keys( recorded ).sort();
	const templates = keys.filter( ( k ) => 'fill' === surfaces[ k ]?.copy?.from && TEMPLATE_ROWS[ surfaces[ k ].target?.template ] );
	for ( const k of keys.filter( ( x ) => ! templates.includes( x ) ) ) {
		const row = own( k );
		row && add( k, row, surfaces[ k ]?.target?.template ?? row.template );
	}
	for ( const k of templates ) {
		const template = surfaces[ k ].target.template;
		rows.filter( ( r ) => r.postType === TEMPLATE_ROWS[ template ] ).forEach( ( row ) => add( k, row, template ) );
	}
	return [ ...out.values() ];
}

// A colour value as compared: a palette slug, `var(--wp--preset--color--<slug>)` and the slug's own hex are one colour.
function colourKey( value, palette ) {
	const slug = /^var\(--wp--preset--color--([a-z0-9-]+)\)$/.exec( String( value ) )?.[ 1 ] ?? String( value );
	return lower( palette.find( ( p ) => p.slug === slug )?.color ?? slug );
}

// The values pages hold for one setting, most held first: [ { value, pages } ]; an unset value is `undefined`.
function held( trails, read ) {
	const by = new Map();
	for ( const [ surface, t ] of trails ) {
		const value = read( t );
		const k = canon( value ?? null );
		by.set( k, { value, pages: [ ...( by.get( k )?.pages ?? [] ), surface ] } );
	}
	return [ ...by.values() ].sort( ( a, b ) => b.pages.length - a.pages.length || canon( a.value ?? null ).localeCompare( canon( b.value ?? null ) ) );
}

// The site's trail as the plugin stores it, from the record's `surfaces`: { block, part, option, pages: [ { postType, slug, surface,
// meta } ], disagreements: [ { setting, chosen, values: [ { value, pages } ] } ] }, or null when no page shows a site trail.
// `rows`: the page map; `surfaces`: surfaces.json; `snapshot`: the client's theme snapshot (its palette and body text colour);
// `address( row )`: the row's permalink path.
export function planSiteTrail( { recorded, surfaces, rows, snapshot = null, address } ) {
	const trails = Object.entries( recorded ?? {} ).filter( ( [ , t ] ) => t ).sort( ( a, b ) => a[ 0 ].localeCompare( b[ 0 ] ) );
	if ( ! trails.length ) {
		return null;
	}
	const palette = snapshot?.settings?.color?.palette ?? [];
	const bodyColour = snapshot?.styles?.color?.text ?? 'text';
	const sectionOf = ( t ) => colourKey( t.textColour ?? bodyColour, palette );
	const isSection = ( t, v ) => undefined === v || null === v || '' === v || colourKey( v, palette ) === sectionOf( t );
	const rootColour = ( t ) => ROOT_COLOUR.exec( String( t.attributes.sgsCustomCss ?? '' ) )?.[ 1 ] ?? null;
	const part = {};
	const disagreements = [];
	const pageColour = new Map();
	const keys = [ ...new Set( trails.flatMap( ( [ , t ] ) => Object.keys( t.attributes ) ) ) ].filter( ( k ) => ! PAGE_KEYS.includes( k ) ).sort();
	for ( const key of keys ) {
		// A colour equal to its own section's text colour on every page is left unset: the plugin draws the section's colour.
		if ( COLOURS.includes( key ) && trails.every( ( [ , t ] ) => isSection( t, t.attributes[ key ] ) ) ) {
			continue;
		}
		if ( 'sgsCustomCss' === key && trails.every( ( [ , t ] ) => undefined === t.attributes[ key ] || ( null !== rootColour( t ) && isSection( t, rootColour( t ) ) ) ) ) {
			continue;
		}
		const values = held( trails, ( t ) => t.attributes[ key ] );
		// A hover colour that is the section's own on most pages follows the section: the part leaves it unset, so a page whose
		// section has another text colour is not hovered in the first pages' one. A page's meta holds no hover colour.
		if ( COLOURS.includes( key ) && ! REST_COLOURS.includes( key ) && trails.filter( ( [ , t ] ) => isSection( t, t.attributes[ key ] ) ).length * 2 > trails.length ) {
			disagreements.push( { setting: key, chosen: 'each page keeps its section\'s own colour', values } );
			continue;
		}
		if ( 1 === values.length ) {
			part[ key ] = values[ 0 ].value;
			continue;
		}
		// Resting colours that differ page by page are each page's own `colour`, where it is not the section's.
		if ( REST_COLOURS.includes( key ) ) {
			trails.filter( ( [ , t ] ) => ! isSection( t, t.attributes[ key ] ) ).forEach( ( [ s, t ] ) => pageColour.set( s, pageColour.get( s ) ?? t.attributes[ key ] ) );
			disagreements.push( { setting: key, chosen: 'each page holds its own colour', values } );
			continue;
		}
		undefined !== values[ 0 ].value && ( part[ key ] = values[ 0 ].value );
		disagreements.push( { setting: key, chosen: values[ 0 ].value ?? null, values } );
	}
	// The plugin fills what the part leaves unset (class-page-breadcrumbs.php::draw): a hover underline, and hover colours in the
	// section's colour. A placed block's own look is no underline, and a link colour of its own keeps it on hover.
	part.linkUnderline || ( part.linkUnderline = 'none' );
	part.linkColour && undefined === part.linkColourHover && trails.every( ( [ , t ] ) => undefined === t.attributes.linkColourHover ) && ( part.linkColourHover = part.linkColour );
	const spoken = rowsSpoken( { recorded, surfaces, rows } );
	// A template surface is walked at one post of its type, so that post's drawn trail also carries the template's ref.
	const templateRefs = Object.entries( recorded ).filter( ( [ k, t ] ) => t?.ref && 'fill' === surfaces[ k ]?.copy?.from && TEMPLATE_ROWS[ surfaces[ k ].target?.template ] )
		.map( ( [ k, t ] ) => [ TEMPLATE_ROWS[ surfaces[ k ].target.template ], t.ref ] );
	const types = [ ...new Set( spoken.filter( ( s ) => recorded[ s.surface ] ).map( ( s ) => s.type ) ) ].sort();
	const pages = [];
	for ( const { surface, row, type } of spoken ) {
		if ( ! types.includes( type ) ) {
			continue;
		}
		const t = recorded[ surface ];
		if ( ! t ) {
			pages.push( { postType: row.postType, slug: row.slug, surface, meta: { hide: true } } );
			continue;
		}
		const meta = {};
		const { middleCrumbLabel: label, middleCrumbUrl: url, currentCrumbLabel: current } = t.attributes;
		const parent = parentRow( rows, row );
		if ( label && ! ( parent && lower( parent.title ) === lower( label ) && address( parent ) === ( url ?? '' ) ) ) {
			Object.assign( meta, { sectionLabel: label, sectionUrl: url ?? '' } );
		}
		! label && parent && ( meta.hideLayers = [ 'section' ] );
		current && lower( current ) !== lower( row.title ) && ( meta.label = current );
		pageColour.has( surface ) && ( meta.colour = pageColour.get( surface ) );
		const refs = [ ...new Set( [ t.ref, ...templateRefs.filter( ( [ of ] ) => of === row.postType ).map( ( [ , ref ] ) => ref ) ].filter( Boolean ) ) ];
		refs.length && ( meta.className = refs.join( ' ' ) );
		pages.push( { postType: row.postType, slug: row.slug, surface, meta } );
	}
	return { block: trails[ 0 ][ 1 ].block, part, option: { mode: 'automatic', types }, pages: pages.sort( ( a, b ) => `${ a.postType }/${ a.slug }`.localeCompare( `${ b.postType }/${ b.slug }` ) ), disagreements };
}

export const partTree = ( plan ) => [ { name: plan.block, attributes: plan.part, innerBlocks: [] } ];

// The writes Solve asked of the site's one look, across the surfaces that compared it (`asks`: { surface: [ { attr, value } ] },
// a surface that asks nothing listed with none). A write every one of at least two surfaces asks, at one value, goes to the part;
// any other is reported. { apply: { attr: value }, report: [ { attr, value, surfaces } ] }. The part's margin is the space the
// draft leaves under its trail, which Fill reads from the boxes (a parent's gap included), so a computed margin asks nothing of
// it: those writes are only reported.
const FILL_HOLDS = [ 'margin' ];
export function mergeAsks( asks ) {
	const compared = Object.keys( asks );
	const by = new Map();
	for ( const [ surface, writes ] of Object.entries( asks ) ) {
		for ( const { attr, value } of writes ) {
			const k = `${ attr }\n${ canon( value ?? null ) }`;
			by.set( k, { attr, value, surfaces: [ ...new Set( [ ...( by.get( k )?.surfaces ?? [] ), surface ] ) ] } );
		}
	}
	const out = { apply: {}, report: [] };
	for ( const ask of by.values() ) {
		if ( compared.length > 1 && ask.surfaces.length === compared.length && ! PAGE_KEYS.includes( ask.attr ) && ! FILL_HOLDS.includes( ask.attr ) ) {
			out.apply[ ask.attr ] = ask.value;
		} else {
			out.report.push( ask );
		}
	}
	return out;
}
