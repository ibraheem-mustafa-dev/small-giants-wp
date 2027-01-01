// What Fill leaves unjudged on one measured node (FR-47-4 step 5): every setting the block's setting record or the
// framework database knows that no read reached and no decision judged, with the reason, so nothing is dropped
// silently. Four kinds:
//   element   a style setting whose recorded element no draftRef or draftSlots finder read;
//   presence  a visibility setting the record holds no presence for, or whose shown or hidden element no finder read;
//   text/link a content setting the record has no reading for;
//   structure an enum setting with no CSS property (a layout or a mode) calibration reads no presence for, so the draft
//             cannot choose its value.
// A setting the skeleton sets itself, or that Fill wrote, is never listed. Content settings come from the database's
// roles (lib/calibrate-content.mjs::contentRowsFor), never a list of names.
// Two more kinds are not about a setting: `node`, a skeleton node that names no draft element (lib/fill-resolve.mjs), and
// `condition`, a part of the draft only a data state shows that no surface's inventory holds (unshownConditions).
import fs from 'node:fs';
import path from 'node:path';
import { contentRowsFor, STRUCTURE_ROLES, STRUCTURE_WHERE, isStructureRow, structureValues } from './calibrate-content.mjs';
import { LOOSE } from './resolve.mjs';
import { calSameBox } from './fill-same-box.mjs';
import { knownPaths } from './fill-prop.mjs';
import { parseTemplate } from './shop-parts-read.mjs';
import { logicOf, valuesOf } from './shop-parts-logic.mjs';
import { snippet } from './intake-ast.mjs';
import { SERVED_ROOT } from './key-space.mjs';

export { STRUCTURE_ROLES };

const COLS = 'attr_name, attr_type, enum_values, role, css_property';

// A block's structure settings, the ones calibration reads value by value (lib/calibrate-content.mjs::isStructureRow):
// SGS-owned, no css_property, a string enum in a STRUCTURE_ROLES role or a choice among numbers. A setting of another type
// (an object setting whose enum names its keys) is never read for presence, so it is not listed as unread.
// db: lib/db.mjs::openDb.
export function structureRowsFor( db, block ) {
	return db.prepare( `SELECT ${ COLS } FROM block_attributes WHERE block_slug = ? AND source IN ( 'sgs', 'sgs-ext' ) AND ${ STRUCTURE_WHERE }` ).all( block ).filter( ( r ) => isStructureRow( r ) ).map( ( r ) => ( { ...r } ) );
}

// Whether a finder read one of a setting's element paths on a node: ( paths ) => boolean. cal: the block's calibration; slots: the
// element paths read on the node ('' is the draftRef element). The content band counts as read with the root where the look holds
// the two as one box (`cal.contentBand`, lib/fill-same-box.mjs::calSameBox).
export function pathReader( cal, slots = [] ) {
	const read = new Set( slots.map( LOOSE ) );
	cal?.contentBand && read.has( '' ) && calSameBox( cal, '', cal.contentBand ) && read.add( LOOSE( cal.contentBand ) );
	return ( paths ) => paths.some( ( p ) => read.has( LOOSE( p ) ) );
}

// The element paths a calibrated setting paints.
export const settingPaths = ( s ) => ( s?.slots?.length ? s.slots : [ s?.slot ?? '' ] );

// The last step of a part's path, its position dropped: the part's own name, whatever holds it.
const lastStep = ( p ) => LOOSE( p ).split( ' > ' ).pop();

// One node's unjudged settings. A finder whose path is none of the block's calibrated ones (lib/fill-prop.mjs::knownPaths), ending in
// the name of a part nobody read, is a wrong name and throws: the draft element was found and its look would be dropped. cal: the block's calibration; attributes: the skeleton node's own attributes; slots:
// the element paths a finder read on this node ('' is the draftRef element); written: the settings Fill wrote on it. The
// draft's one element is the block's root and its content band where the look holds the two as one box (`cal.contentBand`,
// lib/fill-same-box.mjs::calSameBox, the test lib/fill-same-box.mjs::layoutHome writes the band's layout by), so a root that was
// read is the band read too; the band's children are elements of their own.
// owned: the visibility settings another writer decides (lib/fill-hover-cover.mjs::ownedSwitches), which have no presence reading by design.
// Returns [ { kind, slot, settings: [ attr ], reason } ].
export function unreadOf( { db, block, cal, attributes = {}, slots = [], written = new Set(), owned = new Set() } ) {
	const out = [];
	const decided = ( a ) => Object.prototype.hasOwnProperty.call( attributes, a ) || written.has( a );
	const reached = pathReader( cal, slots );

	const byElement = new Map();
	for ( const [ attr, s ] of Object.entries( cal?.settings || {} ) ) {
		const paths = settingPaths( s );
		if ( decided( attr ) || reached( paths ) ) {
			continue;
		}
		byElement.has( paths[ 0 ] ) || byElement.set( paths[ 0 ], [] );
		byElement.get( paths[ 0 ] ).push( attr );
	}
	const known = new Set( knownPaths( cal ).map( LOOSE ) );
	for ( const [ slot, settings ] of byElement ) {
		const misnamed = slots.find( ( s ) => s && ! known.has( LOOSE( s ) ) && lastStep( s ) === lastStep( slot ) );
		if ( misnamed ) {
			throw new Error( `${ block }: the finder "${ misnamed }" names no part of the block; the part is "${ slot }", so ${ settings.length } settings would keep the block's own look` );
		}
		out.push( { kind: 'element', slot, settings, reason: `no draftSlots finder names "${ slot }", so the draft element these settings paint was never read` } );
	}

	const content = contentRowsFor( db, block );
	// A setting that replaces the whole block (the record's `replacesBlock`: a reference link, a visibility condition) has no
	// presence reading on purpose (lib/setting-record.mjs::choosablePresence): no draft element shows or hides it.
	const replacing = new Set( cal?.replacesBlock || [] );
	for ( const row of content.presence ) {
		const attr = row.attr_name;
		if ( decided( attr ) || replacing.has( attr ) || ( owned.has( attr ) && ! cal?.presence?.[ attr ] ) ) {
			continue;
		}
		const p = cal?.presence?.[ attr ];
		if ( ! p ) {
			out.push( { kind: 'presence', slot: '', settings: [ attr ], reason: `the site look has no presence reading for ${ attr } (give it a precondition in the setting record's fixtures.json)` } );
			continue;
		}
		const paths = [ ...( p.shows || [] ), ...( p.hides || [] ) ];
		if ( paths.length && ! reached( paths ) ) {
			out.push( { kind: 'presence', slot: paths[ 0 ], settings: [ attr ], reason: `no draftSlots finder names an element it shows or hides ("${ paths[ 0 ] }"), so the draft gave no evidence` } );
		}
	}
	for ( const kind of [ 'text', 'link' ] ) {
		for ( const row of content[ kind ] ) {
			if ( ! decided( row.attr_name ) && ! cal?.[ kind ]?.[ row.attr_name ] ) {
				out.push( { kind, slot: '', settings: [ row.attr_name ], reason: `calibration has no ${ kind } reading for ${ row.attr_name }` } );
			}
		}
	}
	const presenceKeys = Object.keys( cal?.presence || {} );
	for ( const row of structureRowsFor( db, block ) ) {
		const attr = row.attr_name;
		if ( decided( attr ) || presenceKeys.some( ( k ) => k.startsWith( `${ attr }=` ) ) ) {
			continue;
		}
		out.push( { kind: 'structure', slot: '', settings: [ attr ], reason: `calibration has no presence reading for its values (${ structureValues( row ).join( ', ' ) }), so the draft cannot choose one` } );
	}
	return out;
}

// What every surface read from one draft file showed: the elements and revealed elements of their inventories
// (`<buildDir>/skeleton/<surface>.inventory.json`), for the surfaces of `surfaces` whose `draftIndex` is `draftIndex`.
export function inventoriesOfDraft( { buildDir, surfaces, draftIndex } ) {
	const out = { elements: [], revealed: [] };
	for ( const [ key, entry ] of Object.entries( surfaces || {} ) ) {
		const file = path.join( buildDir, 'skeleton', `${ key }.inventory.json` );
		if ( entry?.draftIndex === draftIndex && fs.existsSync( file ) ) {
			const inventory = JSON.parse( fs.readFileSync( file, 'utf8' ) );
			out.elements.push( ...( inventory.elements || [] ) );
			out.revealed.push( ...( inventory.revealed || [] ) );
		}
	}
	return out;
}

// The parts of a draft file that only a condition shows and no read showed: [ { kind: 'condition', slot: the `<sc-if>` value,
// settings: [], reason } ]. A condition counts as shown when the inventory holds any element inside it, visible at some width,
// in the opening state or a revealed one (`elements`, `revealed`); only the outermost unshown one is listed. The reason names
// what forces it: the value itself and, for a plain name, what the draft's logic works it out from. source: the draft file's
// text; component: the name its elements carry where they are not the served root's.
export function unshownConditions( { source, inventory, component = '' } ) {
	const hosts = [ component, SERVED_ROOT ];
	const shown = new Set( [ ...( inventory?.elements || [] ), ...( inventory?.revealed || [] ) ].filter( ( e ) => hosts.includes( e.template ) && Object.values( e.visible || {} ).some( Boolean ) ).map( ( e ) => Number( e.tpl ) ) );
	const L = logicOf( source );
	const out = [];
	const inside = ( n ) => ( n.children || [] ).flatMap( ( c ) => ( c.tag ? [ c, ...inside( c ) ] : [] ) );
	const walk = ( n ) => ( n.children || [] ).forEach( ( c ) => {
		if ( ! c.tag ) {
			return;
		}
		const drawn = 'sc-if' === c.tag ? inside( c ).filter( ( e ) => null !== e.tpl && ! /^sc-/.test( e.tag ) ) : [];
		if ( ! drawn.length || drawn.some( ( e ) => shown.has( e.tpl ) ) ) {
			walk( c );
			return;
		}
		const value = String( c.attrs.value ?? '' ).replace( /\s+/g, ' ' ).trim();
		const name = value.replace( /^\{\{\s*|\s*\}\}$/g, '' );
		const from = /^[A-Za-z_$][\w$]*$/.test( name ) ? valuesOf( L, name )[ 0 ] : null;
		out.push( { kind: 'condition', slot: value, settings: [], reason: `the draft draws this only when "${ value }" holds, which no read of the surface showed, so nothing in it was read${ from ? `; the draft's logic gives ${ name } = ${ snippet( L, from, 100 ) }` : '' }` } );
	} );
	walk( parseTemplate( source ) );
	return out;
}

// The end-of-run list of parts whose settings were never read, one line per block and part with the surfaces that have it.
// runs: [ { key, out (the Fill run folder) } ]. Writes the whole list to `file` and returns { rows, line }, line null when
// every part was read.
export function unreadParts( { runs, file = null, top = 15 } ) {
	const parts = new Map();
	for ( const { key, out } of runs ) {
		const report = path.join( out, 'fill-report.json' );
		const { unread = [], writes = [] } = fs.existsSync( report ) ? JSON.parse( fs.readFileSync( report, 'utf8' ) ) : {};
		// A part read after the block's own reads (a form's parts) has a setting written on its node, so it is not listed.
		const written = new Set( writes.map( ( w ) => `${ w.node } ${ w.attr }` ) );
		for ( const u of unread ) {
			const settings = u.settings || [];
			if ( 'element' !== u.kind || settings.some( ( a ) => written.has( `${ u.node } ${ a }` ) ) ) {
				continue;
			}
			const name = `${ u.block } ${ u.slot }`;
			const row = parts.get( name ) || { block: u.block, slot: u.slot, settings, surfaces: new Set() };
			row.surfaces.add( key );
			parts.set( name, row );
		}
	}
	const rows = [ ...parts.values() ].map( ( r ) => ( { ...r, surfaces: [ ...r.surfaces ] } ) ).sort( ( a, b ) => b.surfaces.length - a.surfaces.length );
	if ( ! rows.length ) {
		return { rows, line: null };
	}
	const say = ( r ) => `  ${ r.block } ${ r.slot.split( ' > ' ).pop() } (${ r.settings.length } settings, ${ r.surfaces.join( ', ' ) })`;
	file && fs.writeFileSync( file, `${ rows.map( ( r ) => `${ r.block } | ${ r.slot } | ${ r.settings.join( ' ' ) } | ${ r.surfaces.join( ' ' ) }` ).join( '\n' ) }\n` );
	return { rows, line: [ `parts never read: ${ rows.length }${ file ? `, the whole list in ${ file }` : '' }`, ...rows.slice( 0, top ).map( say ), ...( rows.length > top ? [ `  and ${ rows.length - top } more` ] : [] ) ].join( '\n' ) };
}
