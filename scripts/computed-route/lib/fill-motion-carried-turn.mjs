// A turn the draft gives a glyph's box that the block draws as two parts (Spec 38A FR-38A-53; Spec 48 FR-48-81). A draft
// accordion types its toggle glyph straight into a round ring (`<span style="border-radius:999px;transform:rotate({{ f.rot }})">+</span>`)
// and turns the ring when the item opens; the clone draws the ring as one part (`.sgs-accordion-item__icons`) and the glyph
// as another inside it, and only the glyph's part can turn (`turning-icon`, `.sgs-accordion-item__icon-open--rotates`). A
// ring whose turn cannot be seen (a circle with no offset shadow, or a box that paints nothing) shows its turn only as the
// turn of what it holds, so the record goes to the motion part that holds the ring's content:
//   - the part: a declared motion part whose element, less its BEM modifier, is the slot's own element (`__icon-open` for
//     `__icon-open--rotates`, where the ring is also read at the glyph's slot) or the element calibration measured settings
//     at directly inside it (`__icons > __icon-open`); exactly one such part;
//   - the record: a state transition whose `transform` turns and does nothing else; the other values it moves may only be
//     colours (PAINT), which the block's own open-state settings hold, and only the turn is carried;
//   - its poses: literal from and to values, else the template value the draft binds (`from: 'rotate({{ f.rot }})'`, or a
//     formula `state-bound: rotate({{ f.rot }})`)
//     with each answer the fact record holds for that hole across the loop: the answer the target's own resting read
//     shows is the from pose and the one other answer the to pose, the same at every width. A loop whose items all read the
//     same (nothing open at rest) takes the other answer from the draft's code (codeAnswers);
//   - its state: the draft element or an ancestor carries an attribute the state vocabulary names (`aria-expanded`), bound
//     to the same loop item as the turn (`{{ f.open }}` beside `{{ f.rot }}`); the attribute's name joins the record's
//     state keys, so lib/motion-states.mjs::stateTrigger reads the state the block publishes for it. A draft that states no
//     such attribute names the same state where the block is a disclosure (`disclosure`) and the element or an ancestor is
//     the item's own click control.
// Returns { target, record, note } or { refused } (a reason), or null when the record is no turn at all.

import { readWidth } from './per-width.mjs';
import { staticStyle } from './motion-behaviour-settings.mjs';
import { draftLogicOf } from './skeleton-narrowing.mjs';
import { logicReadings } from './skeleton-widgets.mjs';
import { literals } from './intake-inventory-holes.mjs';

const WIDTHS = [ 375, 768, 1440 ];
const WIDEST = 1440;

// The degrees a transform text turns, or null when it does more than turn (a translate, a scale, a skew, two functions).
export function turnOf( text ) {
	const s = String( text ?? '' ).trim();
	if ( '' === s || 'none' === s ) {
		return 0;
	}
	const r = /^rotate(?:Z)?\(\s*(-?\d*\.?\d+)(deg|turn|rad|grad)?\s*\)$/.exec( s );
	if ( r ) {
		const n = Number( r[ 1 ] );
		return { turn: n * 360, rad: ( n * 180 ) / Math.PI, grad: n * 0.9 }[ r[ 2 ] ] ?? ( 0 === n || 'deg' === r[ 2 ] ? n : null );
	}
	const m = /^matrix\(([^)]*)\)$/.exec( s );
	if ( ! m ) {
		return null;
	}
	const [ a, b, c, d, e, f ] = m[ 1 ].split( ',' ).map( Number );
	const near = ( x, y ) => Math.abs( x - y ) < 1e-3;
	if ( ! [ a, b, c, d, e, f ].every( Number.isFinite ) || ! near( e, 0 ) || ! near( f, 0 ) || ! near( a, d ) || ! near( b, -c ) || ! near( a * a + b * b, 1 ) ) {
		return null;
	}
	return Math.round( ( Math.atan2( b, a ) * 180 ) / Math.PI * 1000 ) / 1000;
}

// The properties a turn may move with and still be a turn: colours repaint the box without moving it.
const PAINT = /^(?:color|fill|stroke|background(?:-color)?|outline-color|border(?:-(?:top|right|bottom|left))?-color)$/;
const px = ( v ) => ( /^-?\d*\.?\d+px$/.test( String( v ?? '' ).trim() ) ? Number.parseFloat( v ) : null );
const CORNERS = [ 'top-left', 'top-right', 'bottom-right', 'bottom-left' ];
const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const CLEAR = /^(?:transparent|rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*0\s*\)|initial|none)$/;

// Whether turning the draft element's own box shows nothing, from its declared styles: { unseen, why }. A box that paints no
// border, background or shadow is unseen (`painted`: a transition colours it in some state, so it paints one); a painted one must be a circle (equal px width and height, every corner rounded
// to at least half of it) with no shadow, as an offset shadow swings round with the turn.
export function turnUnseen( element, painted = false ) {
	const get = ( name ) => staticStyle( element, name );
	const shadow = String( get( 'box-shadow' ) ?? 'none' ).trim();
	const border = SIDES.some( ( s ) => ( px( get( `border-${ s }-width` ) ) ?? 0 ) > 0 && ! /^(?:none|hidden|initial)$/.test( String( get( `border-${ s }-style` ) ?? 'none' ).trim() ) );
	const fill = ! CLEAR.test( String( get( 'background-color' ) ?? 'transparent' ).trim() ) || ! /^(?:none|initial)$/.test( String( get( 'background-image' ) ?? 'none' ).trim() );
	if ( ! painted && ! border && ! fill && /^(?:none|initial)$/.test( shadow ) ) {
		return { unseen: true, why: 'the box paints nothing' };
	}
	if ( ! /^(?:none|initial)$/.test( shadow ) ) {
		return { unseen: false, why: `the box casts a shadow (${ shadow }), which would swing round with the turn` };
	}
	const [ w, h ] = [ px( get( 'width' ) ), px( get( 'height' ) ) ];
	if ( null === w || w !== h ) {
		return { unseen: false, why: `the painted box is not a declared square (${ get( 'width' ) } by ${ get( 'height' ) })` };
	}
	const round = CORNERS.every( ( c ) => {
		const r = String( get( `border-${ c }-radius` ) ?? '' ).trim();
		return /%$/.test( r ) ? Number.parseFloat( r ) >= 50 : ( px( r ) ?? 0 ) >= w / 2;
	} );
	return round ? { unseen: true, why: `the box is a ${ w }px circle` } : { unseen: false, why: `the painted ${ w }px box has corners under half its size, so its turn shows` };
}

const classesOf = ( compound ) => new Set( [ ...String( compound ?? '' ).matchAll( /\.([A-Za-z0-9_-]+)/g ) ].map( ( m ) => m[ 1 ] ) );
const compounds = ( sel ) => String( sel ?? '' ).trim().split( /\s*>\s*|\s+/ ).filter( Boolean );

// The declared motion part that holds what the slot's element holds: a part whose element, less its BEM modifier, is the
// slot's own element, or an element calibration measured settings at directly inside it. Returns the target name or null
// (none, or more than one).
export function carriedPart( slot, targets, cal ) {
	const own = classesOf( compounds( slot ).pop() );
	if ( ! own.size ) {
		return null;
	}
	const inside = new Set();
	for ( const s of Object.values( cal?.settings || {} ).map( ( x ) => x?.slot ).filter( ( x ) => 'string' === typeof x ) ) {
		const c = compounds( s );
		const parent = classesOf( c[ c.length - 2 ] );
		c.length > 1 && [ ...own ].every( ( k ) => parent.has( k ) ) && classesOf( c[ c.length - 1 ] ).forEach( ( k ) => inside.add( k ) );
	}
	const hits = ( targets || [] ).filter( ( t ) => {
		const m = /^\.([A-Za-z0-9_]+(?:-[A-Za-z0-9]+)*__[A-Za-z0-9-]+?)--[A-Za-z0-9-]+$/.exec( String( t.cssElement ?? '' ) );
		return 'part' === t.kind && m && ( inside.has( m[ 1 ] ) || own.has( m[ 1 ] ) );
	} );
	return 1 === hits.length ? hits[ 0 ].target : null;
}

// The answers the fact record holds for one hole at one width (strings and numbers), or null.
const answers = ( holes, id, w ) => {
	const a = holes?.[ id ]?.[ w ];
	return Array.isArray( a?.v ) ? [ ...new Set( a.v.filter( ( x ) => [ 'string', 'number' ].includes( x.t ) ).map( ( x ) => String( x.v ) ) ) ] : null;
};

// The strings and numbers the draft's code can answer a template value with, every branch of its conditions: the literals of the value
// `path` names (`a.rot`, `open ? 'rotate(45deg)' : 'none'`). `folder` is the draft folder and `sources` the fact record's.
export function codeAnswers( { folder, sources }, element, path ) {
	const d = folder && element?.component ? draftLogicOf( { folder, record: { sources }, component: element.component } ) : null;
	const node = d ? logicReadings( d ).valueOf( element, path ) : null;
	return node ? [ ...new Set( literals( node, [], [ 'string', 'number' ] ).map( ( l ) => l.text ) ) ] : [];
}

// The record's from and to poses as transform texts: { from, to } or { refused }. Literal poses stand; a state-bound
// template value takes the hole's answers, the target's resting read naming which is the rest. `code`: the answers the
// draft's code holds for a path (codeAnswers).
export function turnPoses( p, { element, holeValues, rest, code = () => [] } ) {
	const BOUND = /\{\{[^}]*\}\}/;
	const bound = [ p.from, p.to ].filter( ( v ) => BOUND.test( String( v ?? '' ) ) );
	if ( null !== ( p.from ?? null ) && null !== ( p.to ?? null ) && ! bound.length ) {
		return { from: String( p.from ), to: String( p.to ) };
	}
	// The bound value: the one pose that holds it (intake's re-derived record, `from: 'rotate({{ f.rot }})'`), else the formula.
	const expr = 1 === bound.length ? String( bound[ 0 ] ).trim() : /^state-bound:\s*(.*?)(?:\s*\(resolved in .*\))?$/.exec( String( p.formula ?? '' ).trim() )?.[ 1 ] ?? null;
	const hole = ( element?.holes || [] ).find( ( h ) => `style:${ p.property }` === h.where );
	if ( ! expr || ! hole || 1 !== ( expr.match( /\{\{[^}]*\}\}/g ) || [] ).length ) {
		return { refused: `the turn's poses are neither literal nor one template value the draft binds (${ expr ?? p.formula ?? 'no formula' })` };
	}
	let by = WIDTHS.map( ( w ) => answers( holeValues, hole.id, w ) );
	const one = by.every( ( a ) => 1 === a?.length && a[ 0 ] === by[ 0 ]?.[ 0 ] ) ? by[ 0 ][ 0 ] : null;
	const both = null === one ? [] : code( hole.path );
	if ( 2 === both.length && both.includes( one ) ) {
		by = WIDTHS.map( () => both );
	}
	if ( by.some( ( a ) => ! a || 2 !== a.length ) || by.some( ( a ) => a.join( '|' ) !== by[ 0 ].join( '|' ) ) ) {
		return { refused: `the bound value ${ hole.path } does not take the same two answers at every width (${ JSON.stringify( by ) })` };
	}
	const pose = ( v ) => expr.replace( /\{\{[^}]*\}\}/, v );
	const restTurn = turnOf( rest );
	const at = by[ 0 ].findIndex( ( v ) => null !== restTurn && turnOf( pose( v ) ) === restTurn );
	if ( at < 0 ) {
		return { refused: `the target's resting turn (${ rest ?? 'not read' }) is neither of the bound answers ${ by[ 0 ].join( ', ' ) }` };
	}
	return { from: pose( by[ 0 ][ at ] ), to: pose( by[ 0 ][ 1 - at ] ) };
}

// The attribute names the state vocabulary lists (`[aria-expanded="true"]` names aria-expanded).
const vocabAttrs = ( rows ) => new Set( ( rows || [] ).map( ( r ) => /^\[\s*([\w-]+)/.exec( String( r.token ?? '' ) )?.[ 1 ] ).filter( Boolean ) );
const itemOf = ( path ) => String( path ?? '' ).split( '.' )[ 0 ];

// The vocabulary attributes the element or an ancestor binds to the turn's own loop item: the state that turns it.
export function boundStateAttrs( key, template, item, rows ) {
	const attrs = vocabAttrs( rows );
	const chain = [ key, ...( template?.elements?.[ key ]?.parentChain || [] ) ];
	for ( const k of chain ) {
		const hit = ( template?.elements?.[ k ]?.holes || [] ).map( ( h ) => ( { name: /^attr:(.+)$/.exec( String( h.where ?? '' ) )?.[ 1 ], h } ) ).filter( ( x ) => x.name && attrs.has( x.name ) && itemOf( x.h.path ) === item );
		if ( hit.length ) {
			return hit.map( ( x ) => x.name );
		}
	}
	return [];
}

// Whether the element or an ancestor is clicked by the loop item the turn's value belongs to.
const clickedByItem = ( key, template, item ) => [ key, ...( template?.elements?.[ key ]?.parentChain || [] ) ].some( ( k ) => ( template?.elements?.[ k ]?.events || [] ).some( ( e ) => 'onClick' === e.name && itemOf( String( e.expr ?? '' ).replace( /^\s*\{\{\s*/, '' ) ) === item ) );

// The carried turn of one record at a slot no declared part is: see the header.
export function carriedTurn( record, { key, slot, targets, cal, template, reads, targetId, rows, draft = {}, disclosure = false } ) {
	const props = ( record.properties || [] ).filter( ( x ) => ! PAINT.test( x.property ) );
	if ( 'css-transition' !== record.mechanism || 'state' !== record.trigger?.type || 1 !== props.length || 'transform' !== props[ 0 ].property ) {
		return null;
	}
	const element = template?.elements?.[ key ];
	const shown = readWidth( reads, targetId );
	const rest = reads?.declared?.[ shown ]?.[ targetId ]?.transform ?? reads?.widths?.[ shown ]?.[ targetId ]?.styles?.transform ?? null;
	const poses = turnPoses( props[ 0 ], { element, holeValues: template?.holeValues?.[ key ], rest, code: ( path ) => codeAnswers( draft, element, path ) } );
	if ( poses.refused ) {
		return poses;
	}
	const [ from, to ] = [ turnOf( poses.from ), turnOf( poses.to ) ];
	if ( null === from || null === to || from === to ) {
		return { refused: `the transition from ${ poses.from } to ${ poses.to } does more than turn the element` };
	}
	const part = carriedPart( slot, targets, cal );
	if ( ! part ) {
		return { refused: 'no declared motion part holds what this element holds' };
	}
	const box = turnUnseen( element, ( record.properties || [] ).some( ( x ) => /^(?:background|border|outline)/.test( x.property ) ) );
	if ( ! box.unseen ) {
		return { refused: `the turn would show on the element's own box, which the ${ part } part does not turn: ${ box.why }` };
	}
	const hole = ( element?.holes || [] ).find( ( h ) => 'style:transform' === h.where );
	const item = itemOf( hole?.path );
	const bound = boundStateAttrs( key, template, item, rows );
	const states = ! bound.length && disclosure && item && clickedByItem( key, template, item ) ? [ 'aria-expanded' ] : bound;
	const p = { ...props[ 0 ], from: poses.from, to: poses.to };
	return {
		target: part,
		record: { ...record, properties: [ p ], trigger: { ...record.trigger, state_keys: [ ...( record.trigger.state_keys || [] ), ...states ] } },
		note: `${ record.id }: the draft turns this element from ${ poses.from } to ${ poses.to }; ${ box.why }, so the turn is the turn of what it holds, the ${ part } part${ bound.length ? `, on the state its ${ states.join( ', ' ) } names` : states.length ? ', on the open state its own click gives the disclosure' : '' }`,
	};
}
