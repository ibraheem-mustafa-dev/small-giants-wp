// The gap the draft leaves between the header's bottom and a panel the header opens (a mega menu), written on the header
// menu's `submenuTopOffset` (includes/nav-menu-submenu-css.php: the panel's top is the header's bottom plus that offset).
// The gap is measured, not read from a declaration: the shell's top minus the header's bottom in intake's saved inventories
// (sites/<client>/build/intake/inventories/<surface>.json, the shell is the surface's root, lib/intake-skeletons.mjs), at the
// widest width the inventory reads, where the header's menu opens its panels. Every panel the header opens must agree, or
// nothing is written. Fill leaves the same offset off the panel (lib/fill-panel-gap.mjs), so the gap is painted once.
import fs from 'node:fs';
import path from 'node:path';
import { declaredAttr } from './fill-behaviour.mjs';
import { settle } from './apply-chrome-records.mjs';
import { headerOpens } from './header-opens.mjs';

const ATTR = 'submenuTopOffset';
const readJson = ( file ) => ( fs.existsSync( file ) ? JSON.parse( fs.readFileSync( file, 'utf8' ) ) : null );
const round = ( n ) => Math.round( n * 100 ) / 100;

// The gap from the export's records, intake's skeleton slugs and each surface's saved inventory root:
// { px, surfaces, width } when every panel the header opens sits the same distance below it, { conflict } when they differ,
// null when the header opens none or a box is missing. `rootOf( slug )`: the inventory's root element ({ box }) or null.
export function panelGapOf( { records = [], skeletons = {}, rootOf } ) {
	// One handoff record can be several skeletons (a header's one menu record drawn as one surface per panel): every one is measured.
	const slugsOf = ( id ) => Object.keys( skeletons ).filter( ( k ) => skeletons[ k ]?.id === id );
	const header = records.find( ( r ) => 'header' === r.kind && records.some( ( x ) => headerOpens( x, records ) && x.parent === r.id ) );
	const headerRoot = header ? rootOf( slugsOf( header.id )[ 0 ] ) : null;
	const panels = records.filter( ( r ) => header && headerOpens( r, records ) && r.parent === header.id );
	if ( ! headerRoot?.box ) {
		return null;
	}
	const width = Math.max( ...Object.keys( headerRoot.box ).map( Number ) );
	const bottom = headerRoot.box[ width ].y + headerRoot.box[ width ].h;
	const gaps = panels.flatMap( ( r ) => ( slugsOf( r.id ).length ? slugsOf( r.id ) : [ undefined ] ).map( ( slug ) => {
		const box = rootOf( slug )?.box?.[ width ];
		return { slug, gap: box ? round( box.y - bottom ) : null };
	} ) );
	if ( gaps.some( ( g ) => null === g.gap ) ) {
		return null;
	}
	const distinct = [ ...new Set( gaps.map( ( g ) => g.gap ) ) ];
	return 1 === distinct.length ? { px: distinct[ 0 ], surfaces: gaps.map( ( g ) => g.slug ), width } : { conflict: gaps };
}

// The gap for a client from its files (export records, intake.json skeletons, saved inventories), or null.
export function loadPanelGap( repo, client ) {
	const build = path.join( repo, 'sites', client, 'build', 'intake' );
	const records = readJson( path.join( repo, 'sites', client, 'handoff', 'surfaces.json' ) )?.records ?? [];
	const skeletons = readJson( path.join( build, 'intake.json' ) )?.skeletons ?? {};
	return panelGapOf( { records, skeletons, rootOf: ( slug ) => ( slug ? readJson( path.join( build, 'inventories', `${ slug }.json` ) )?.elements?.[ 0 ] ?? null : null ) } );
}

// The header menu's offset below the header, as the draft places the panels it opens.
export function menuPanelGap( { block, saved, clientData, db } ) {
	const gap = clientData?.panelGap;
	if ( ! gap ) {
		return [];
	}
	if ( gap.conflict ) {
		return [ { status: 'no-setting', prop: ATTR, why: `the panels the header opens sit at different distances below it (${ gap.conflict.map( ( g ) => `${ g.slug } ${ g.gap }px` ).join( ', ' ) }); ${ ATTR } holds one` } ];
	}
	if ( ! declaredAttr( block, ATTR, db ) ) {
		return [ { status: 'no-setting', prop: ATTR, why: `${ block } declares no ${ ATTR } for the draft's ${ gap.px }px gap below the header` } ];
	}
	const value = 0 === gap.px ? '' : `${ gap.px }px`;
	return [ settle( { prop: ATTR, why: `the draft opens ${ gap.surfaces.join( ', ' ) } ${ gap.px }px below the header's bottom (at ${ gap.width })`, saved, writes: [ { attr: ATTR, value } ] } ) ];
}
