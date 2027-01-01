// The look an element states, for a block composed from the draft's markup. A view the draft shows only in a state of its own
// (a list that comes up empty, a saved password) is read by no browser pass, so the element's literal `style` and `style-hover`
// declarations, with what the opened view shows beyond them (lib/composed-read.mjs), are the block's reading: a hover move goes to the motion panel, each other declaration to the block's own setting through Fill's resolver
// (lib/resolve.mjs::resolve), a value the block already paints by default is left to it, and only what no setting holds is the
// block's Custom CSS. A view states one value for every width. What cannot be written as it stands (a value the draft's logic
// fills, one of the draft's own variables, movement, another state) is returned by name, for the run's notes.
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import { loadCalibration } from './cache.mjs';
import { motionDb } from './motion-db.mjs';
import { INHERITED } from './calibrate-props.mjs';
import { samePaint } from './css-equivalence/tolerance.mjs';
import { openDb } from './db.mjs';
import { loadSnapshot } from './normalise.mjs';
import { readCacheDir } from './fill-read-cache.mjs';
import { calibrationForNode } from './paint-state.mjs';
import { UNSTATED } from './composed-read.mjs';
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

// One value where every width agrees, else one for each width.
const oneOr = ( per ) => ( 1 === new Set( Object.values( per ) ).size ? Object.values( per )[ 0 ] : per );
// A computed movement that only shifts the element, as the draft would state it.
const asMove = ( value ) => value.replace( /^matrix\(1, 0, 0, 1, (-?[\d.]+), (-?[\d.]+)\)$/, 'translate($1px,$2px)' );

// { css, left, rules } for one element, `rules` the same declarations by state ({ '&': [ [ property, value ] ] }). `taken( property )`: a setting of the composed block already holds that resting declaration.
// `read`, `hover`: what the opened view showed at rest and what a style sheet's hover changes (lib/composed-read.mjs), { property: { width: value } }.
export function writtenLook( element, taken = () => false, read = {}, hover = {} ) {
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
			// A value the element's text does not hold is what the opened view showed (`read`), where it was read.
			if ( 'style' === attr && UNSTATED.test( value ) && read[ name ] ) {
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
	// What was read off the opened view (lib/composed-read.mjs): one value where every width agrees, else one for each width.
	const add = ( selector, own ) => {
		if ( own.length ) {
			byState[ selector ] = [ ...( byState[ selector ] || [] ), ...own ];
			const same = own.filter( ( [ , v ] ) => 'string' === typeof v ).map( ( [ p, v ] ) => `${ p }:${ v }` ).join( ';' );
			same && rules.push( `${ selector }{${ same }}` );
		}
	};
	add( '&', Object.entries( read ).filter( ( [ p ] ) => ! taken( p ) ).map( ( [ p, per ] ) => [ p, oneOr( per ) ] ) );
	// The element's own `style-hover` stands over a style sheet's hover rule.
	const said = ( byState[ '&:hover' ] || [] ).map( ( [ p ] ) => p );
	add( '&:hover', Object.entries( hover ).filter( ( [ p ] ) => ! said.some( ( s ) => p === s || p.startsWith( `${ s }-` ) ) )
		.map( ( [ p, per ] ) => [ p, oneOr( 'transform' === p ? Object.fromEntries( Object.entries( per ).map( ( [ w, v ] ) => [ w, asMove( v ) ] ) ) : per ) ] ) );
	return { css: rules.join( ' ' ), left, rules: byState };
}

// What the resolver needs to answer for one client: the framework database, the client's snapshot and each block's record
// and site look. Null for a client with no theme snapshot, whose written looks are all Custom CSS.
// `draftFile`: the draft the composer reads, so that what it fills or inherits can be read off the opened view.
export function lookContext( { client, repo = REPO, db = null, draftFile = null } = {} ) {
	const file = client ? path.join( repo, 'sites', String( client ), 'theme-snapshot.json' ) : null;
	if ( ! file || ! fs.existsSync( file ) ) {
		return null;
	}
	const records = new Map();
	const open = db ?? openDb();
	return {
		db: open,
		motion: motionDb( open ),
		// The blocks asked for that have no default record, for fallbackNote.
		unrecorded: new Set(),
		// Values read off a view that no setting holds, for fallbackNote.
		unheld: [],
		snapshot: loadSnapshot( file ),
		theme: JSON.parse( fs.readFileSync( file, 'utf8' ) ),
		draftFile,
		reads: readCacheDir( path.join( repo, 'sites', String( client ), 'build' ), 'composed-views', { repo } ),
		calibration: ( block ) => {
			if ( ! records.has( block ) ) {
				prepareLooks( [ block ], client, { repo } );
				records.set( block, loadCalibration( null, block, client ) );
			}
			return records.get( block );
		},
	};
}

// Says that written looks went to Custom CSS because the settings could not be asked, or null where they could.
export function fallbackNote( ctx ) {
	if ( ! ctx ) {
		return 'no theme snapshot could be read, so every written look is Custom CSS and none is a block setting';
	}
	const blocks = [ ...( ctx.unrecorded ?? [] ) ];
	const unheld = ctx.unheld?.splice( 0 ) ?? [];
	return [ ...( blocks.length ? [ `${ blocks.join( ', ' ) } has no default record, so its written look is Custom CSS and not a setting` ] : [] ), ...unheld ].join( '; ' ) || null;
}

// A hover move in pixels, the one kind of movement the motion panel's hover state states as two numbers.
const MOVE = /^translate(?:\(\s*(-?[\d.]+)(?:px)?\s*(?:,\s*(-?[\d.]+)(?:px)?\s*)?\)|([XY])\(\s*(-?[\d.]+)(?:px)?\s*\))$/;

// Writes a hover `transform` that only moves the element to the block's motion panel (`sgsMotion`, the block's root), which
// also drops the button style's built-in lift; true when it was written.
function toMotion( node, value, ctx ) {
	const found = MOVE.exec( value );
	const root = ctx.motion?.targetsOf( node.name ).some( ( t ) => 'root' === t.target ) && ctx.motion.field( 'hover.state', 'values.translateX' );
	if ( ! found || ! root || node.attributes?.sgsMotion ) {
		return false;
	}
	const [ , x, y = '0', axis, one ] = found;
	const [ translateX, translateY ] = axis ? ( 'X' === axis ? [ one, 0 ] : [ 0, one ] ) : [ x, y ];
	setAttr( node, { attr: 'sgsMotion', value: { v: 1, elements: { root: { hover: { state: { values: { translateX: Number( translateX ), translateY: Number( translateY ) } } } } } } } );
	return true;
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
	// The container's alignment settings spell the ends of the axis `start` and `end`.
	if ( /^align-(items|content)$/.test( property ) ) {
		return [ [ property, value.replace( /^flex-(start|end)$/, '$1' ) ] ];
	}
	if ( 'background' === property ) {
		return 1 === parts.length && /^(#|rgb|hsl|none$|transparent$)/.test( value ) ? [ [ 'background-color', 'none' === value ? 'transparent' : value ] ] : null;
	}
	return [ [ property, value ] ];
}

// Writes a `padding` or `margin` that differs by width to the block's setting of that name, which holds sides for each
// device; true when it was written.
function toDevices( node, property, value, db ) {
	const attr = /^(padding|margin)$/.test( property ) && db.prepare( "SELECT 1 FROM block_attributes WHERE block_slug = ? AND attr_name = ? AND attr_type = 'object'" ).get( node.name, property );
	const per = attr ? WIDTHS.map( ( w ) => longhands( property, value[ w ] ) ) : [];
	if ( ! attr || ! per.every( Boolean ) ) {
		return false;
	}
	const tiers = [ 'mobile', 'tablet', 'desktop' ].map( ( tier, i ) => [ tier, Object.fromEntries( per[ i ].map( ( [ p, v ] ) => [ p.slice( property.length + 1 ), v ] ) ) ] );
	setAttr( node, { attr: property, value: { ...node.attributes?.[ property ], ...Object.fromEntries( tiers ) } } );
	return true;
}

// Writes each declaration `ctx` has a setting for onto `node` and returns the rule text of the rest.
function toSettings( node, rules, ctx ) {
	const calibration = calibrationForNode( ctx.calibration( node.name ), node );
	calibration || ctx.unrecorded?.add( node.name );
	const paint = ( property ) => ( calibration ? defaultPaint( calibration, '', property ) : {} );
	const size = ( rules[ '&' ] || [] ).find( ( [ p ] ) => 'font-size' === p )?.[ 1 ] ?? paint( 'font-size' );
	// A declaration holds one value for every width, or one for each.
	const every = ( v ) => Object.fromEntries( WIDTHS.map( ( w ) => [ w, 'object' === typeof v ? v[ w ] : v ] ) );
	const fontPx = Object.values( every( size ) ).every( ( v ) => /px$/.test( v ?? '' ) ) ? Object.fromEntries( Object.entries( every( size ) ).map( ( [ w, v ] ) => [ w, parseFloat( v ) ] ) ) : {};
	// A declaration as [ longhand, { width: value } ], or null where it is not split.
	const split = ( property, value ) => {
		const per = WIDTHS.map( ( w ) => longhands( property, every( value )[ w ] ) );
		return per.every( Boolean ) ? per[ 0 ].map( ( [ p ], i ) => [ p, Object.fromEntries( WIDTHS.map( ( w, j ) => [ w, per[ j ][ i ][ 1 ] ] ) ) ] ) : null;
	};
	const rest = [];
	for ( const [ selector, declarations ] of Object.entries( rules ) ) {
		const state = '&' === selector ? null : 'hover';
		// The element's other declarations, which tell settings apart (a flex row is not a stack). CSS draws a flex box that
		// states no direction as a row.
		const siblings = Object.fromEntries( declarations.flatMap( ( [ p, v ] ) => split( p, v ) ?? [] ) );
		const flexAt = WIDTHS.filter( ( w ) => /flex$/.test( siblings.display?.[ w ] ?? '' ) );
		if ( flexAt.length ) {
			siblings[ 'flex-direction' ] ??= Object.fromEntries( flexAt.map( ( w ) => [ w, 'row' ] ) );
		}
		// Longhands an earlier declaration wrote: a later one is written even where it equals the default.
		const touched = new Set();
		const kept = declarations.filter( ( [ property, value ] ) => {
			if ( state && 'transform' === property && toMotion( node, value, ctx ) ) {
				return false;
			}
			// A space the draft draws differently at each width goes to the block's own setting for each device.
			if ( ! state && 'object' === typeof value && toDevices( node, property, value, ctx.db ) ) {
				return false;
			}
			const asked = split( property, value );
			const trial = { ...node, attributes: structuredClone( node.attributes || {} ) };
			const held = asked?.every( ( [ p, v ] ) => {
				const own = paint( p );
				// An inherited property is always written: its default paint is the record's surroundings, not this node's.
				if ( ! state && ! INHERITED.includes( p ) && ! touched.has( p ) && WIDTHS.every( ( w ) => undefined !== own[ w ] && samePaint( p, own[ w ], v[ w ] ) ) ) {
					return true;
				}
				const answer = calibration && resolve( { block: node.name, slot: '', prop: p, state, perWidth: v, siblings, fontPx, current: trial.attributes }, { db: ctx.db, snapshot: ctx.snapshot, calibration } );
				answer?.writes?.forEach( ( w ) => setAttr( trial, w ) );
				answer?.writes?.length && touched.add( p );
				return !! answer?.writes?.length;
			} );
			if ( held ) {
				node.attributes = trial.attributes;
			}
			return ! held;
		} );
		// Custom CSS states one value: one that differs by width and no setting holds is named instead.
		kept.filter( ( [ , v ] ) => 'string' !== typeof v ).forEach( ( [ p ] ) => ctx.unheld?.push( `${ node.name } holds no setting for ${ p }, which the draft draws at a different value on each width` ) );
		const plain = kept.filter( ( [ , v ] ) => 'string' === typeof v );
		plain.length && rest.push( `${ selector }{${ plain.map( ( [ p, v ] ) => `${ p }:${ v }` ).join( ';' ) }}` );
	}
	return rest.join( ' ' );
}

// The hover settings a button holds beside its resting colours, and the declarations that state each.
const HELD = { colourBackground: /^background(-color)?$/, colourText: /^color$/ };

// On hover a button does what its element or style sheets state and nothing else: the button style's own lift is switched off,
// so only a stated movement is painted, and each colour no hover rule states stays as at rest.
function holdStill( node, rules, db ) {
	if ( ! ( rules[ '&' ] || rules[ '&:hover' ] ) || ! db.prepare( "SELECT 1 FROM block_attributes WHERE block_slug = ? AND attr_name = 'builtInHoverLift'" ).get( node.name ) ) {
		return;
	}
	setAttr( node, { attr: 'builtInHoverLift', value: false } );
	for ( const [ rest, states ] of Object.entries( HELD ) ) {
		rest in ( node.attributes || {} ) && ! ( rules[ '&:hover' ] || [] ).some( ( [ p ] ) => states.test( p ) ) && setAttr( node, { attr: `${ rest }Hover`, value: node.attributes[ rest ] } );
	}
}

// Writes one element's look on `node`: its settings first (with `ctx`, lookContext), then as Custom CSS what no setting holds,
// with `also`, the rules the composer adds of its own. With no `index` the scope key comes from the rule text, so two nodes
// share a key only when they hold the same rule.
export function putLook( node, look, { ctx = null, also = '', label, why, index } ) {
	const own = ctx && look?.rules ? toSettings( node, look.rules, ctx ) : look?.css ?? '';
	ctx && look?.rules && holdStill( node, look.rules, ctx.db );
	const css = [ own, also ].filter( Boolean ).join( ' ' );
	if ( ! css ) {
		return node;
	}
	for ( const put of scopedCssPuts( node, { css, label, why, index: index ?? createHash( 'sha1' ).update( css ).digest( 'hex' ).slice( 0, 10 ) } ) ) {
		node.attributes = { ...node.attributes, [ put.attr ]: put.value };
	}
	return node;
}
