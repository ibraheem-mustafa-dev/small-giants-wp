// What a surface mounted inside another surface inherits from the place it is mounted (Spec 48 FR-48-117). A header's mega
// panel is its own surface, Filled alone, but the clone renders it inside the header's menu block, so an inherited text property
// (font, size, weight, tracking, case, colour, line height) reaches the panel from the header's own containers. Fill judged the
// panel's draft values against the theme, so a value equal to the theme (`text-transform: none`) was left unwritten while the
// header's container painted another (uppercase): the clone showed the host's paint.
//
// The host's Fill writes `host-paint.json` beside its report: for each menu block (the block that places mega panels), what
// reaches the panel mounted in it, per inherited property and tier width, as the clone shows it with nothing written on the menu's
// own root (menuPaints). The panel's Fill reads the newest one of its host surface (hostPaintFor), picks the menu that holds its
// panel (mountedMenu) and judges the surface's top nodes against that value in place of the theme's (`host`, lib/fill-resolve-
// state.mjs::baselineSourceFn). A value that equals what reaches the node stays unwritten.
import fs from 'node:fs';
import path from 'node:path';
import { TIER_WIDTHS, INHERITED } from './fill-prop.mjs';

export const HOST_FILE = 'host-paint.json';

// The slot of a menu's top-level item (the element a mega panel is mounted in): `.<block>__bar > .<block>__item:nth-of-type(N)`.
export const ITEM_SLOT = /^\.[\w-]+__bar > \.[\w-]+__item:nth-of-type\((\d+)\)$/;

// The menu blocks of a Fill and what reaches a panel mounted in each. nodes: Fill's node records ({ index, name, targets }); flat: the
// tree's nodes by index; refOf( node ): its ref; isMenu( block ): whether the block places mega panels; valueAt( rec, prop, width ):
// the value the menu's root shows with nothing written on it, or undefined; itemAt( target, prop, width ): the value the draft
// draws on a top-level item's element (the clone's item is made to show it), or undefined. Returns [ { node, side, afterItemId,
// inherits: { prop: { width: value } }, items: { N: { prop: { width: value } } } } ], empty when the block has no menu. An item
// whose own element differs from the menu's (a nav item drawn uppercase in a menu that is not) is the nearer host of the panel in it.
export function menuPaints( { nodes, flat, refOf, isMenu, valueAt, itemAt = () => undefined } ) {
	const atWidths = ( get ) => Object.fromEntries( TIER_WIDTHS.map( ( w ) => [ w, get( w ) ] ).filter( ( [ , v ] ) => undefined !== v && null !== v ) );
	return nodes.filter( ( rec ) => isMenu( rec.name ) ).map( ( rec ) => {
		const a = flat[ rec.index ]?.attributes || {};
		const inherits = {};
		for ( const prop of INHERITED ) {
			const at = atWidths( ( w ) => valueAt( rec, prop, w ) );
			Object.keys( at ).length && ( inherits[ prop ] = at );
		}
		const items = {};
		for ( const t of rec.targets || [] ) {
			const n = ITEM_SLOT.exec( t.slot ?? '' )?.[ 1 ];
			for ( const prop of n ? INHERITED : [] ) {
				const at = atWidths( ( w ) => itemAt( t, prop, w ) );
				Object.keys( at ).length && ( ( items[ n ] ??= {} )[ prop ] = at );
			}
		}
		return { node: refOf( flat[ rec.index ] ), side: a.splitSide ?? null, afterItemId: a.splitAfterItemId ?? null, inherits, items };
	} );
}

// The menu a panel is mounted in. One menu holds every panel. A menu drawn in two halves (`splitSide`, the item the split falls
// after) holds the panel whose slot is at or before the split in its `before` half and a later one in its `after` half; a panel
// whose slot or split is unknown has no mount (null), never a guess. position: the panel's slot in the menu; afterPosition: the slot
// of the item the split falls after.
export function mountedMenu( { menus, position, afterPosition } ) {
	if ( 1 === menus.length ) {
		return menus[ 0 ];
	}
	const halves = menus.filter( ( m ) => 'before' === m.side || 'after' === m.side );
	if ( halves.length !== menus.length || ! Number.isFinite( position ) || ! Number.isFinite( afterPosition ) ) {
		return null;
	}
	return menus.find( ( m ) => m.side === ( position <= afterPosition ? 'before' : 'after' ) ) ?? null;
}

// The value an inherited property has on a node at the top of a mounted surface, from the chosen menu: the menu's value at the
// width (1920 reads as 1440; a width between the tiers is not measured, so the theme answers there), a line height carried as its ratio of the menu's font size (an element inherits the ratio's px at its own size).
export function hostValue( host, prop, width, ownFontPx ) {
	const w = 1920 === width ? 1440 : width;
	const v = host?.menu?.inherits?.[ prop ]?.[ w ];
	if ( undefined === v || 'line-height' !== prop || ! ownFontPx ) {
		return v;
	}
	const hostFs = parseFloat( host.menu.inherits[ 'font-size' ]?.[ w ] );
	const px = parseFloat( v );
	return hostFs && ! Number.isNaN( px ) ? `${ Math.round( ( px / hostFs ) * ownFontPx * 100 ) / 100 }px` : v;
}

// The surface key a menu panel's host is: the surface whose intake record is the parent of this surface's record in the fact
// record. surfaces: surfaces.json; skeletons: intake.json `skeletons`; facts: the fact record. Null for a surface that is not a
// menu panel, has no parent, or whose parent no surface of the client holds.
export function hostSurfaceKey( { surfaces, skeletons, facts, key } ) {
	const mine = skeletons?.[ surfaces?.[ key ]?.intakeSurface ];
	const fact = facts?.surfaces?.[ mine?.id ];
	if ( 'menu' !== fact?.kind || ! fact.parent ) {
		return null;
	}
	return Object.keys( surfaces ).find( ( k ) => k !== key && skeletons?.[ surfaces[ k ].intakeSurface ]?.id === fact.parent ) ?? null;
}

// The newest host-paint.json a surface's Fill saved under sites/<client>/build/qa/fill/<surface>/, or null.
export function savedHostPaint( { buildDir, surface } ) {
	const root = path.join( buildDir, 'qa', 'fill', surface );
	const stamps = fs.existsSync( root ) ? fs.readdirSync( root ).filter( ( d ) => fs.existsSync( path.join( root, d, HOST_FILE ) ) ).sort() : [];
	return stamps.length ? { stamp: stamps.at( -1 ), ...JSON.parse( fs.readFileSync( path.join( root, stamps.at( -1 ), HOST_FILE ), 'utf8' ) ) } : null;
}

const positionOf = ( row ) => ( row?.menus || [] ).map( ( m ) => m.position ).find( ( p ) => Number.isFinite( p ) );

// What a panel surface inherits from its host: { from: '<host surface> <menu node>', menu } or { note } where nothing is known.
// pages: the page map's rows (`slug`, `id`, `menus: [ { position } ]`). saved: a host's saved host-paint.json ({ menus }), null when
// the host never Filled.
export function hostPaintFor( { key, hostKey, saved, pages } ) {
	if ( ! hostKey ) {
		return null;
	}
	if ( ! saved?.menus?.length ) {
		return { note: `host ${ hostKey } has no saved Fill with a menu block, so ${ key } is judged against the theme` };
	}
	const row = ( pages || [] ).find( ( p ) => p.slug === key );
	const afterIds = [ ...new Set( saved.menus.map( ( m ) => m.afterItemId ).filter( Boolean ) ) ];
	const after = afterIds.length ? ( pages || [] ).find( ( p ) => `id:${ p.id }` === afterIds[ 0 ] ) : null;
	const menu = mountedMenu( { menus: saved.menus, position: positionOf( row ), afterPosition: positionOf( after ) } );
	const slot = 'after' === menu?.side ? positionOf( row ) - positionOf( after ) : positionOf( row );
	const item = menu?.items?.[ slot ];
	return menu ? { from: `${ hostKey } ${ menu.node }${ item ? ` item ${ slot }` : '' }`, menu: item ? { ...menu, inherits: { ...menu.inherits, ...item } } : menu } : { note: `${ key } cannot be placed in one of ${ hostKey }'s ${ saved.menus.length } menus (its slot or the split's is unknown), so it is judged against the theme` };
}
