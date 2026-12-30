// Ties a register item or a listed fault to the things on the page it is about, from what is already on record: the ledger rows the register
// map holds (`register-map.json`, each naming a draft element) and the patterns the cause lists saved for the rows they answered (`found`).
// A tie: { surface?, words?, name?, ref?, part?, kinds, state?, was: [ [ draft, clone ] ] }. `words` is what the thing says, `kinds` the kinds of
// difference that would show the item still stands, `was` the values it was reported with.
import fs from 'node:fs';
import path from 'node:path';
import { PROPERTIES } from './after-clone-judge.mjs';

const readJson = ( file ) => ( fs.existsSync( file ) ? JSON.parse( fs.readFileSync( file, 'utf8' ) ) : null );
export const plain = ( s ) => String( s ?? '' ).toLowerCase().replace( /[’‘]/g, '\'' ).replace( /[^a-z0-9£%]+/g, ' ' ).trim();

const ALSO = { w: [ 'width' ], h: [ 'height' ], 'paint-w': [ 'width' ], 'icon-fill': [ 'color' ], element: [ 'presence' ], padding: [ 'padding-top', 'padding-left' ] };
// The kinds of visible difference a computed property shows as.
export const kindsOf = ( property ) => {
	const all = [ property, ...( ALSO[ property ] ?? [] ) ];
	return Object.keys( PROPERTIES ).filter( ( k ) => all.some( ( p ) => PROPERTIES[ k ].includes( p ) ) );
};

const stateOf = ( s ) => ( 'hover' === s ? '^pointing' : null );
const pairsIn = ( note ) => [ ...String( note ?? '' ).matchAll( /draft (.+?) -> clone (.+?)(?:;|$)/g ) ].map( ( m ) => [ m[ 1 ].trim(), m[ 2 ].trim() ] );

// The register map's rows as ties. `build`: the build folder of the checkout that ran the clone, whose skeleton says what each element holds.
export function mapTies( { map, build } ) {
	const elements = new Map();
	const inventory = ( surface ) => {
		if ( ! elements.has( surface ) ) {
			const list = readJson( path.join( build, 'skeleton', `${ surface }.inventory.json` ) )?.elements ?? [];
			elements.set( surface, new Map( list.map( ( e ) => [ e.key, e ] ) ) );
		}
		return elements.get( surface );
	};
	const out = {};
	for ( const [ id, item ] of Object.entries( map?.items ?? {} ) ) {
		const ties = ( item.rows ?? [] ).flatMap( ( r ) => {
			const e = r.draftKey ? inventory( r.surface ).get( r.draftKey ) : null;
			const words = plain( e?.words || e?.allText );
			const kinds = kindsOf( r.property );
			return kinds.length && ( words || r.ref ) ? [ { surface: r.surface, words, ref: r.ref ? r.ref.replace( /^cr-ref-/, '' ) : null, kinds, state: stateOf( r.state ), was: pairsIn( r.note ) } ] : [];
		} );
		ties.length && ( out[ id ] = ties );
	}
	return out;
}

// What the page comparison calls each kind of row, in the words of this check. Where a thing stands follows from the things before it, so a row
// about position alone ties nothing.
const KIND = { h: 'height', w: 'width', 'height against its words': 'height', 'only on the clone': 'not in the draft', 'only in the draft': 'missing on the clone' };
const POSITION = /^(x|inX|inY|at|run)$/;
const PAGES = { basket: 'cart' };
// The surfaces a page of the comparison stands for: the same name, or the same but for the words a template adds.
const surfacesFor = ( pattern, surfaces ) => {
	const re = new RegExp( `^(?:${ pattern })$`, 'i' );
	const says = ( s ) => [ s, s.replace( /^template-/, '' ), s.replace( /-/g, '' ), `brand-${ s }`, ...Object.keys( PAGES ).filter( ( p ) => s.replace( /^template-/, '' ) === PAGES[ p ] ) ];
	return surfaces.filter( ( s ) => says( s ).some( ( n ) => re.test( n ) ) );
};
export function foundTies( { record, surfaces, names } ) {
	const out = {};
	for ( const f of record.found ?? [] ) {
		for ( const r of names( f.where ) ? f.rows ?? [] : [] ) {
			const what = String( r.what ?? '' ).replace( /\\(.)/g, '$1' ).replace( /^\(|\)$/g, '' ).split( '|' ).filter( ( w ) => ! POSITION.test( w ) ).map( ( w ) => KIND[ w ] ?? w );
			const kinds = [ ...new Set( what ) ].filter( ( k ) => PROPERTIES[ k ] );
			const on = r.page ? surfacesFor( r.page, surfaces ) : [ null ];
			if ( ! kinds.length || ! r.name || ! /[a-z0-9]{2}/i.test( r.name ) || ! on.length ) {
				continue;
			}
			for ( const surface of on ) {
				( out[ f.to ] ??= [] ).push( { surface, name: `^(?:${ r.name })$`, kinds, was: [] } );
			}
		}
	}
	return out;
}
