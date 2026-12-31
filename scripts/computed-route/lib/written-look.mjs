// The look an element states, for a block composed from the draft's markup. A view the draft shows only in a state of its own
// (a list that comes up empty, a saved password) is read by no browser pass, so the element's literal `style` and `style-hover`
// declarations are the block's reading: each goes to the block's own setting through Fill's resolver
// (lib/resolve.mjs::resolve), a value the block already paints by default is left to it, and only what no setting holds is the
// block's Custom CSS. A view states one value for every width. What cannot be written as it stands (a value the draft's logic
// fills, one of the draft's own variables, movement, another state) is returned by name, for the run's notes.
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import { loadCalibration } from './cache.mjs';
import { INHERITED } from './calibrate-props.mjs';
import { samePaint } from './css-equivalence/tolerance.mjs';
import { openDb } from './db.mjs';
import { loadSnapshot } from './normalise.mjs';
import { calibrationForNode } from './paint-state.mjs';
import { defaultPaint, resolve } from './resolve.mjs';
import { scopedCssPuts } from './scoped-css-puts.mjs';
import { prepareLooks } from './setting-record.mjs';
import { setAttr } from './tree.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..' );
const WIDTHS = [ 375, 768, 1440 ];
const SIDES = [ 'top', 'right', 'bottom', 'left' ];

// `&` is the block's own element: includes/custom-css.php puts the scope class on the first element the block prints.
const STATES = { style: '&', 'style-hover': '&:hover' };

function whyNot( property, value ) {
	if ( value.includes( '{{' ) ) {
		return 'filled by the draft\'s logic';
	}
	if ( /var\(\s*--[^,)]*\)/.test( value ) ) {
		return 'a variable of the draft\'s own';
	}
	if ( property.startsWith( 'transition' ) ) {
		return 'movement';
	}
	return /[{}<]/.test( value ) ? 'not plain CSS' : null;
}

// { css, left, rules } for one element, `rules` the same declarations by state ({ '&': [ [ property, value ] ] }). `taken( property )`: a setting of the composed block already holds that resting declaration.
export function writtenLook( element, taken = () => false ) {
	const rules = [];
	const byState = {};
	const left = [];
	for ( const [ attr, style ] of Object.entries( element?.attrs || {} ) ) {
		if ( ! /^style(-|$)/.test( attr ) ) {
			continue;
		}
		if ( ! STATES[ attr ] ) {
			left.push( `${ attr } (a state that is not written)` );
			continue;
		}
		const at = 'style' === attr ? '' : ' on hover';
		const kept = [];
		for ( const declaration of String( style ).split( ';' ).map( ( d ) => d.trim() ).filter( Boolean ) ) {
			const [ , property, value ] = /^([a-zA-Z-]+)\s*:\s*(.*)$/s.exec( declaration ) || [];
			if ( ! property ) {
				left.push( `a whole declaration${ at } (${ declaration.includes( '{{' ) ? 'filled by the draft\'s logic' : 'not plain CSS' })` );
				continue;
			}
			const name = property.toLowerCase();
			if ( 'style' === attr && taken( name ) ) {
				continue;
			}
			const why = whyNot( name, value );
			why ? left.push( `${ name }${ at } (${ why })` ) : kept.push( declaration );
		}
		if ( kept.length ) {
			rules.push( `${ STATES[ attr ] }{${ kept.join( ';' ) }}` );
			byState[ STATES[ attr ] ] = kept.map( ( d ) => [ d.slice( 0, d.indexOf( ':' ) ).trim().toLowerCase(), d.slice( d.indexOf( ':' ) + 1 ).trim() ] );
		}
	}
	return { css: rules.join( ' ' ), left, rules: byState };
}

// What the resolver needs to answer for one client: the framework database, the client's snapshot and each block's record
// and site look. Null for a client with no theme snapshot, whose written looks are all Custom CSS.
export function lookContext( { client, repo = REPO, db = null } = {} ) {
	const file = client ? path.join( repo, 'sites', String( client ), 'theme-snapshot.json' ) : null;
	if ( ! file || ! fs.existsSync( file ) ) {
		return null;
	}
	const records = new Map();
	return {
		db: db ?? openDb(),
		snapshot: loadSnapshot( file ),
		calibration: ( block ) => {
			if ( ! records.has( block ) ) {
				prepareLooks( [ block ], client, { repo } );
				records.set( block, loadCalibration( null, block, client ) );
			}
			return records.get( block );
		},
	};
}

// The tokens of a value, a function's own spaces kept inside it.
const tokens = ( value ) => value.match( /(?:[^\s()]+(?:\((?:[^()]|\([^()]*\))*\))?)+/g ) ?? [];
const length = ( v ) => ( '0' === v ? '0px' : v );

// A declaration as the longhands the resolver is asked about, or null for a shorthand that is not split here.
export function longhands( property, value ) {
	const parts = tokens( value );
	if ( /!important/.test( value ) || ! parts.length ) {
		return null;
	}
	if ( 'padding' === property || 'margin' === property ) {
		const [ top, right = top, bottom = top, left = right ] = parts;
		return parts.length > 4 ? null : [ top, right, bottom, left ].map( ( v, i ) => [ `${ property }-${ SIDES[ i ] }`, length( v ) ] );
	}
	// A border shorthand states all four sides, a side's shorthand that side.
	const side = /^border(?:-(top|right|bottom|left))?$/.exec( property );
	if ( side ) {
		const none = 1 === parts.length && /^(0|none)$/.test( parts[ 0 ] );
		const [ width, style, ...colour ] = parts;
		const stated = none ? [ [ 'width', '0px' ] ] : [ [ 'width', width ], [ 'style', style ], [ 'color', colour[ 0 ] ] ];
		const sides = side[ 1 ] ? [ side[ 1 ] ] : SIDES;
		return none || 1 === colour.length ? sides.flatMap( ( s ) => stated.map( ( [ what, v ] ) => [ `border-${ s }-${ what }`, v ] ) ) : null;
	}
	if ( 'background' === property ) {
		return 1 === parts.length && /^(#|rgb|hsl|none$|transparent$)/.test( value ) ? [ [ 'background-color', 'none' === value ? 'transparent' : value ] ] : null;
	}
	return [ [ property, value ] ];
}

// Writes each declaration `ctx` has a setting for onto `node` and returns the rule text of the rest.
function toSettings( node, rules, ctx ) {
	const calibration = calibrationForNode( ctx.calibration( node.name ), node );
	const paint = ( property ) => ( calibration ? defaultPaint( calibration, '', property ) : {} );
	const size = ( rules[ '&' ] || [] ).find( ( [ p ] ) => 'font-size' === p )?.[ 1 ] ?? paint( 'font-size' )[ 1440 ];
	const every = ( v ) => Object.fromEntries( WIDTHS.map( ( w ) => [ w, v ] ) );
	const fontPx = /px$/.test( size ?? '' ) ? every( parseFloat( size ) ) : {};
	const rest = [];
	for ( const [ selector, declarations ] of Object.entries( rules ) ) {
		const state = '&' === selector ? null : 'hover';
		// The element's other declarations, which tell settings apart (a flex row is not a stack). CSS draws a flex box that
		// states no direction as a row.
		const stated = Object.fromEntries( declarations.flatMap( ( [ p, v ] ) => longhands( p, v ) ?? [] ) );
		if ( /flex$/.test( stated.display ?? '' ) ) {
			stated[ 'flex-direction' ] ??= 'row';
		}
		const siblings = Object.fromEntries( Object.entries( stated ).map( ( [ p, v ] ) => [ p, every( v ) ] ) );
		// Longhands an earlier declaration wrote: a later one is written even where it equals the default.
		const touched = new Set();
		const kept = declarations.filter( ( [ property, value ] ) => {
			const asked = longhands( property, value );
			const trial = { ...node, attributes: structuredClone( node.attributes || {} ) };
			const held = asked?.every( ( [ p, v ] ) => {
				const own = paint( p );
				// An inherited property is always written: its default paint is the record's surroundings, not this node's.
				if ( ! state && ! INHERITED.includes( p ) && ! touched.has( p ) && WIDTHS.every( ( w ) => undefined !== own[ w ] && samePaint( p, own[ w ], v ) ) ) {
					return true;
				}
				const answer = calibration && resolve( { block: node.name, slot: '', prop: p, state, perWidth: every( v ), siblings, fontPx, current: trial.attributes }, { db: ctx.db, snapshot: ctx.snapshot, calibration } );
				answer?.writes?.forEach( ( w ) => setAttr( trial, w ) );
				answer?.writes?.length && touched.add( p );
				return !! answer?.writes?.length;
			} );
			if ( held ) {
				node.attributes = trial.attributes;
			}
			return ! held;
		} );
		kept.length && rest.push( `${ selector }{${ kept.map( ( [ p, v ] ) => `${ p }:${ v }` ).join( ';' ) }}` );
	}
	return rest.join( ' ' );
}

// Writes one element's look on `node`: its settings first (with `ctx`, lookContext), then as Custom CSS what no setting holds,
// with `also`, the rules the composer adds of its own. With no `index` the scope key comes from the rule text, so two nodes
// share a key only when they hold the same rule.
export function putLook( node, look, { ctx = null, also = '', label, why, index } ) {
	const own = ctx && look?.rules ? toSettings( node, look.rules, ctx ) : look?.css ?? '';
	const css = [ own, also ].filter( Boolean ).join( ' ' );
	if ( ! css ) {
		return node;
	}
	for ( const put of scopedCssPuts( node, { css, label, why, index: index ?? createHash( 'sha1' ).update( css ).digest( 'hex' ).slice( 0, 10 ) } ) ) {
		node.attributes = { ...node.attributes, [ put.attr ]: put.value };
	}
	return node;
}
