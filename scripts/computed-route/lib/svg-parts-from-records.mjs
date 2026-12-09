// The SVG part animation (the `svgParts` document of src/shared/svg-parts/svg-parts.js, stored as a hero's
// `backgroundSvgParts` and a logo's `svgParts`) read from the draft's animation records of an inlined SVG. Each record names
// its SVG elements (`inlined SVG → [id="a"], [id="b"]`, or the draft script's scoped `#il<N>_a`, with `> *` for each child)
// and holds the keyframes, duration, delay or stagger, easing and trigger the draft's script plays; a part is the same motion
// in the document's terms (src/shared/svg-parts/frames.js):
//   - a loop: an endless linear turn from 0deg is `loopRotate` every `loopDuration` ms;
//   - a stroke draw: stroke-dashoffset 1 to 0 is `draw`;
//   - an entrance: the start keyframe is the from-look (`fromOpacity`, `fromX`/`fromY`, `fromRotate`, `fromScale`, `fromFill`,
//     `fromClip`), a middle keyframe at the element's own look is `settleAt` (the first) and `holdUntil` (the last; only
//     `holdUntil` when the part starts at its own look), and an end keyframe away from it is the end look (`toScale`, `toFill`);
//   - a hover: a bob out to one peak and back is `hoverScale`/`hoverX`/`hoverY`/`hoverRotate` over `hoverDuration`; a hover
//     that speeds the loop up is `hoverRate` for `hoverRateDuration` ms; the trigger's "last N ms" is the hover cooldown.
// Each child of an element (`> *`) is `eachChild` with the stagger as `stagger` (`hoverStagger` on a hover); several named
// elements take each its own delay. A path the SVG draws with no shape (`d=""`) takes `copyShapeFrom` from the record's
// element that has one, as the draft's script copies it before playing. An id the draft's script scoped (spaces made `_`) is
// written as the markup's own id. A record the document cannot express is refused with the reason, never approximated.
import fs from 'node:fs';

const CAMEL = { strokeDashoffset: 'stroke-dashoffset', clipPath: 'clip-path' };
const KNOWN = new Set( [ 'opacity', 'translate', 'rotate', 'scale', 'fill', 'stroke-dashoffset', 'clip-path' ] );
const NO_CLIP = 'inset(0 0 0 0)';
const REST = { opacity: 1, translate: '0,0', rotate: 0, scale: 1, 'clip-path': NO_CLIP };
const TRIGGERS = { mount: 'load', load: 'load', 'scroll-into-view': 'visible' };
const FRAMES_SRC = new URL( '../../../plugins/sgs-blocks/src/shared/svg-parts/frames.js', import.meta.url );
const EASING_SRC = new URL( '../../../plugins/sgs-blocks/includes/helpers-motion-easing.php', import.meta.url );
const num = ( v ) => ( Number.isFinite( Number( v ) ) ? Number( v ) : null );
const norm = ( s ) => String( s ?? '' ).replace( /\s+/g, '' ).replace( /(^|[(,])0?\./g, '$10.' ).toLowerCase();

// The named curves and clip wipes a part can hold: frames.js's EASINGS that sgs_motion_easing_values() allows (the stored
// names the server keeps), and frames.js's CLIPS. Read from the source, so a curve added there is known here.
export function svgPartsVocabulary( frames = fs.readFileSync( FRAMES_SRC, 'utf8' ), php = fs.readFileSync( EASING_SRC, 'utf8' ) ) {
	const map = ( name ) => Object.fromEntries( [ ...( new RegExp( `const ${ name } = \\{([\\s\\S]*?)\\};` ).exec( frames )?.[ 1 ] ?? '' ).matchAll( /'?([a-z-]+)'?\s*:\s*'([^']+)'/g ) ].map( ( m ) => [ m[ 1 ], m[ 2 ] ] ) );
	const allowed = new Set( [ ...( /function sgs_motion_easing_values\(\)[^{]*\{\s*return array\(([^)]*)\)/.exec( php )?.[ 1 ] ?? '' ).matchAll( /'([^']+)'/g ) ].map( ( m ) => m[ 1 ] ) );
	return { easings: Object.fromEntries( Object.entries( map( 'EASINGS' ) ).filter( ( [ n ] ) => allowed.has( n ) ) ), clips: map( 'CLIPS' ) };
}

// The elements a record's selector names, in its order: { id, eachChild }. A draft script's scoped id (`#il<N>_x`) is the id
// after its scope.
export function svgTargetsOf( r ) {
	const sel = String( r.element?.selector ?? '' );
	const at = sel.search( /inlined SVG/ );
	if ( at < 0 ) {
		return [];
	}
	const rest = sel.slice( at ).replace( /^inlined SVG\s*\S+\s*/, '' );
	return rest.split( /\s*,\s*/ ).map( ( t ) => {
		const m = /^(?:\[id="([^"]+)"\]|#(?:[A-Za-z]*<N>_)?([^\s>]+))(\s*>\s*\*)?$/.exec( t.trim() );
		return m ? { id: m[ 1 ] ?? m[ 2 ], eachChild: !! m[ 3 ] } : null;
	} ).filter( Boolean );
}

// The SVG ids a record's selector names, in its order.
export const svgIdsOf = ( r ) => svgTargetsOf( r ).map( ( t ) => t.id );

// The tpl ids a record's element is nearest to (one, or a list when the same SVG is drawn in several places).
export const nearestOf = ( r ) => [].concat( r.element?.nearest_tpl_id ?? [] ).map( String );

// The markup's own id for a record's id: the same id, else the one the draft's script scoped by turning spaces to `_`.
export function markupId( markup, id ) {
	const all = [ ...String( markup ?? '' ).matchAll( /\sid="([^"]+)"/g ) ].map( ( m ) => m[ 1 ] );
	return all.includes( id ) ? id : all.find( ( a ) => a.replace( /\s+/g, '_' ) === id ) ?? id;
}

// One keyframe value in a comparable form: numbers for opacity, scale, rotate (deg) and the dash offset, "x,y" px for
// translate, the colour as written for fill; undefined when it is not one the document can hold.
function valueOf( prop, v ) {
	if ( 'translate' === prop ) {
		const parts = String( v ).trim().split( /\s+/ ).map( ( t ) => /^(-?[\d.]+)(px)?$/.exec( t ) );
		return parts.length <= 2 && parts.every( Boolean ) ? `${ Number( parts[ 0 ][ 1 ] ) },${ Number( parts[ 1 ]?.[ 1 ] ?? 0 ) }` : undefined;
	}
	if ( 'rotate' === prop ) {
		const m = /^(-?[\d.]+)(deg)?$/.exec( String( v ).trim() );
		return m ? Number( m[ 1 ] ) : undefined;
	}
	if ( 'fill' === prop ) {
		return String( v ).trim() || undefined;
	}
	if ( 'clip-path' === prop ) {
		return String( v ).trim().replace( /\s+/g, ' ' ) || undefined;
	}
	return num( v ) ?? undefined;
}

// The record's keyframes with every offset set (WAAPI spaces unset ones evenly between set neighbours) and its values read.
function framesOf( r ) {
	const keyed = ( r.properties || [] ).find( ( p ) => Array.isArray( p.keyframes ) && p.keyframes.length );
	const raw = keyed ? keyed.keyframes : [ 0, 1 ].map( ( i ) => Object.fromEntries( ( r.properties || [] ).map( ( p ) => [ p.property, i ? p.to : p.from ] ) ) );
	const frames = raw.map( ( f ) => {
		const out = { offset: num( f.offset ) };
		for ( const [ k, v ] of Object.entries( f ) ) {
			const prop = CAMEL[ k ] ?? k;
			if ( 'offset' !== k && 'composite' !== k && 'easing' !== k ) {
				out[ prop ] = KNOWN.has( prop ) ? valueOf( prop, v ) : Symbol.for( 'unknown' );
			}
		}
		return out;
	} );
	frames[ 0 ].offset ??= 0;
	frames[ frames.length - 1 ].offset ??= 1;
	for ( let i = 1; i < frames.length - 1; i++ ) {
		if ( null === frames[ i ].offset ) {
			const next = frames.findIndex( ( f, j ) => j > i && null !== f.offset );
			frames[ i ].offset = frames[ i - 1 ].offset + ( frames[ next ].offset - frames[ i - 1 ].offset ) / ( next - i + 1 );
		}
	}
	return frames;
}

// The value a property holds at a keyframe that does not set it: the element's own look at the first and last keyframe, the
// shared value of its set neighbours in between (undefined when they differ: the value is then mid-way, no stage).
function settled( frames, i, prop, rest ) {
	if ( prop in frames[ i ] ) {
		return frames[ i ][ prop ];
	}
	if ( 0 === i || frames.length - 1 === i ) {
		return rest[ prop ];
	}
	const before = frames.slice( 0, i ).reverse().find( ( f ) => prop in f )?.[ prop ] ?? rest[ prop ];
	const after = frames.slice( i + 1 ).find( ( f ) => prop in f )?.[ prop ] ?? rest[ prop ];
	return before === after ? before : undefined;
}

// The curve a part plays with: a named easing (`named`: svgPartsVocabulary's easings) whose curve is the record's, else
// `custom` with the record's curve.
export function easingOf( css, named ) {
	const name = Object.keys( named ).find( ( n ) => norm( named[ n ] ) === norm( css ) );
	if ( name ) {
		return { easing: name };
	}
	const m = /^cubic-bezier\(([^)]*)\)$/.exec( norm( css ) );
	return m ? { easing: 'custom', easingCustom: `cubic-bezier(${ m[ 1 ].split( ',' ).map( Number ).join( ', ' ) })` } : null;
}

// The element with `id` in `markup`: its tag text, else null.
const tagOf = ( markup, id ) => new RegExp( `<[a-zA-Z][^>]*\\sid="${ id.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' ) }"[^>]*>` ).exec( String( markup ?? '' ) )?.[ 0 ] ?? null;
const hasShape = ( tag ) => /\sd="[^"]+"/.test( tag ?? '' );

const looped = ( r ) => 'infinite' === r.iterations || Infinity === r.iterations;
const frameProps = ( frames ) => [ ...new Set( frames.flatMap( ( f ) => Object.keys( f ).filter( ( k ) => 'offset' !== k ) ) ) ];
const unknownOf = ( frames ) => frameProps( frames ).filter( ( p ) => ! KNOWN.has( p ) || frames.some( ( f ) => p in f && ( undefined === f[ p ] || 'symbol' === typeof f[ p ] ) ) );

// A record's delay on its `i`th element and the stagger its children take: several named elements each take the base plus
// i steps; each child of one element (`eachChild`) takes the base, and the step is the part's stagger.
function timingOf( r, t, i ) {
	const step = Number.isFinite( r.stagger?.ms ) ? r.stagger.ms : null;
	if ( 'number' === typeof r.delay_ms ) {
		return { delay: r.delay_ms, stagger: null };
	}
	if ( null === step ) {
		return { delay: null, stagger: null };
	}
	const base = r.stagger.base_ms ?? 0;
	return t.eachChild ? { delay: base, stagger: step } : { delay: base + i * step, stagger: null };
}

// The part a record plays on its `i`th element `t`, or { refused } with the reason.
function partOf( r, t, i, vocab ) {
	const id = t.id;
	const head = { target: id, ...( t.eachChild ? { eachChild: true } : {} ) };
	const frames = framesOf( r );
	const props = frameProps( frames );
	const unknown = unknownOf( frames );
	if ( unknown.length ) {
		return { refused: `it animates ${ unknown.join( ', ' ) } with a value no SVG part field holds` };
	}
	if ( looped( r ) ) {
		const turn = 'rotate' === props.join() && 2 === frames.length && 0 === frames[ 0 ].rotate && 'linear' === norm( r.easing );
		return turn ? { part: { ...head, loopRotate: frames[ 1 ].rotate, loopDuration: r.duration_ms } } : { refused: 'it repeats endlessly as something other than a linear turn from 0deg, the only loop an SVG part has' };
	}
	if ( 1 !== Number( r.iterations ?? 1 ) ) {
		return { refused: `it plays ${ r.iterations } times; an SVG part entrance plays once` };
	}
	const { delay, stagger } = timingOf( r, t, i );
	const timing = easingOf( r.easing, vocab.easings );
	if ( ! Number.isFinite( r.duration_ms ) || ! Number.isFinite( delay ) || ! timing ) {
		return { refused: `its duration (${ r.duration_ms }), delay (${ r.delay_ms }) or easing (${ r.easing }) is not a number or curve a part holds` };
	}
	const tail = { duration: r.duration_ms, delay, ...( null !== stagger ? { stagger } : {} ), ...timing };
	if ( 'stroke-dashoffset' === props.join() ) {
		const draws = 2 === frames.length && 1 === frames[ 0 ][ 'stroke-dashoffset' ] && 0 === frames[ 1 ][ 'stroke-dashoffset' ];
		return draws ? { part: { ...head, draw: true, ...tail } } : { refused: 'its stroke-dashoffset is not the 1 to 0 stroke draw' };
	}
	if ( props.includes( 'stroke-dashoffset' ) ) {
		return { refused: 'it draws the stroke together with other properties, which a draw part does not play' };
	}
	const rest = { ...REST, fill: frames[ 0 ].fill };
	const at = ( j ) => Object.fromEntries( props.map( ( p ) => [ p, settled( frames, j, p, rest ) ] ) );
	const start = at( 0 );
	const end = at( frames.length - 1 );
	const part = { ...head };
	const [ x, y ] = String( start.translate ?? '0,0' ).split( ',' ).map( Number );
	undefined !== start.opacity && 1 !== start.opacity && ( part.fromOpacity = start.opacity );
	x && ( part.fromX = x );
	y && ( part.fromY = y );
	start.rotate && ( part.fromRotate = start.rotate );
	undefined !== start.scale && 1 !== start.scale && ( part.fromScale = start.scale );
	undefined !== start.fill && ( part.fromFill = start.fill );
	if ( undefined !== start[ 'clip-path' ] && NO_CLIP !== start[ 'clip-path' ] ) {
		const wipe = Object.keys( vocab.clips ).find( ( k ) => vocab.clips[ k ] === start[ 'clip-path' ] );
		if ( ! wipe ) {
			return { refused: `it starts clipped to ${ start[ 'clip-path' ] }, which is no wipe a part holds (${ Object.values( vocab.clips ).join( ', ' ) })` };
		}
		part.fromClip = wipe;
	}
	const away = [ [ 'opacity', 1 ], [ 'translate', '0,0' ], [ 'rotate', 0 ], [ 'clip-path', NO_CLIP ] ].filter( ( [ p, v ] ) => undefined !== end[ p ] && v !== end[ p ] ).map( ( [ p ] ) => p );
	if ( away.length ) {
		return { refused: `it ends with ${ away.join( ', ' ) } away from the element's own look, and a part's end look holds only scale and fill` };
	}
	const middle = frames.slice( 1, -1 ).map( ( f, j ) => ( { offset: f.offset, look: at( j + 1 ) } ) );
	const off = middle.filter( ( m ) => props.some( ( p ) => m.look[ p ] !== rest[ p ] ) );
	if ( off.length ) {
		return { refused: `its keyframe at ${ off[ 0 ].offset } is neither the start look nor the element's own look, which no stage of a part holds` };
	}
	const startsAtRest = props.every( ( p ) => start[ p ] === rest[ p ] );
	if ( middle.length ) {
		startsAtRest || ( part.settleAt = middle[ 0 ].offset );
		( startsAtRest || middle.length > 1 ) && ( part.holdUntil = middle[ middle.length - 1 ].offset );
	}
	undefined !== end.scale && 1 !== end.scale && ( part.toScale = end.scale );
	undefined !== end.fill && end.fill !== start.fill && ( part.toFill = end.fill );
	if ( startsAtRest && undefined === part.toScale && undefined === part.toFill ) {
		return { refused: 'it starts and ends at the element\'s own look, so a part would play nothing' };
	}
	return { part: { ...part, ...tail } };
}

// The hover fields a hover record gives its element `t`, or { refused }: a speed-up of the loop (`playbackRate`) is the
// hover rate; a bob out to one peak half way and back to the element's own look is the hover peak.
function hoverOf( r, t, vocab ) {
	const rate = ( r.properties || [] ).find( ( p ) => /^playbackRate\b/.test( p.property ) );
	if ( rate ) {
		return 1 === num( rate.from ) && num( rate.to ) > 0 && Number.isFinite( r.duration_ms ) ? { fields: { hoverRate: num( rate.to ), hoverRateDuration: r.duration_ms }, rate: true } : { refused: `its playback rate ${ rate.from } to ${ rate.to } is no speed-up of the loop a part holds` };
	}
	const frames = framesOf( r );
	const props = frameProps( frames );
	const unknown = unknownOf( frames );
	if ( unknown.length || props.some( ( p ) => ! [ 'scale', 'translate', 'rotate' ].includes( p ) ) ) {
		return { refused: `it moves ${ props.join( ', ' ) } on hover; a part's hover bob moves only scale, translate and rotate` };
	}
	const at = ( j ) => Object.fromEntries( props.map( ( p ) => [ p, settled( frames, j, p, REST ) ] ) );
	const bob = 3 === frames.length && 0.5 === frames[ 1 ].offset && [ 0, 2 ].every( ( j ) => props.every( ( p ) => at( j )[ p ] === REST[ p ] ) );
	const { delay, stagger } = timingOf( r, t, 0 );
	const timing = easingOf( r.easing, vocab.easings );
	if ( ! bob || 1 !== Number( r.iterations ?? 1 ) ) {
		return { refused: 'its hover is not one bob out to a peak half way and back to the element\'s own look, the only hover move a part plays' };
	}
	if ( 0 !== delay || ! Number.isFinite( r.duration_ms ) || ! timing ) {
		return { refused: `its hover delay (${ r.delay_ms }), duration (${ r.duration_ms }) or easing (${ r.easing }) is not one a part's hover bob holds (it starts at once)` };
	}
	const peak = at( 1 );
	const [ x, y ] = String( peak.translate ?? '0,0' ).split( ',' ).map( Number );
	const fields = {};
	undefined !== peak.scale && 1 !== peak.scale && ( fields.hoverScale = peak.scale );
	x && ( fields.hoverX = x );
	y && ( fields.hoverY = y );
	peak.rotate && ( fields.hoverRotate = peak.rotate );
	fields.hoverDuration = r.duration_ms;
	null !== stagger && ( fields.hoverStagger = stagger );
	fields.hoverEasing = timing.easing;
	timing.easingCustom && ( fields.hoverEasingCustom = timing.easingCustom );
	return { fields };
}

// { parts, trigger, hoverCooldown, refused: [ { record, why } ] } for the records of one inlined SVG whose markup is `markup`;
// `vocab` is svgPartsVocabulary(). A hover record adds its fields to the part of the same element (a new part when the
// element has no entrance or loop); the loop and the hover set no trigger.
export function svgPartsFromRecords( records, markup, vocab ) {
	const parts = [];
	const refused = [];
	const triggers = new Set();
	const keyOf = ( p ) => `${ p.target }|${ !! p.eachChild }`;
	const hovers = [];
	let hoverCooldown = null;
	for ( const r of records ) {
		const targets = svgTargetsOf( r ).map( ( t ) => ( { ...t, id: markupId( markup, t.id ) } ) );
		if ( 'hover' === r.trigger?.type ) {
			hovers.push( { r, targets } );
			continue;
		}
		const trigger = looped( r ) ? null : TRIGGERS[ r.trigger?.type ];
		if ( ! looped( r ) && ! trigger ) {
			refused.push( { record: r.id, why: `${ r.id } starts on ${ r.trigger?.type }, which no SVG part trigger is (load, visible)` } );
			continue;
		}
		const made = targets.map( ( t, i ) => ( { id: t.id, ...partOf( r, t, i, vocab ) } ) );
		const bad = made.find( ( m ) => m.refused );
		if ( bad ) {
			refused.push( { record: r.id, why: `${ r.id } on ${ bad.id }: ${ bad.refused }` } );
			continue;
		}
		trigger && triggers.add( trigger );
		const source = targets.map( ( t ) => t.id ).find( ( id ) => hasShape( tagOf( markup, id ) ) );
		for ( const { part } of made ) {
			const tag = tagOf( markup, part.target );
			parts.push( tag && /^<path\b/.test( tag ) && ! hasShape( tag ) && source && source !== part.target ? { ...part, copyShapeFrom: source } : part );
		}
	}
	for ( const { r, targets } of hovers ) {
		const made = targets.map( ( t ) => ( { t, ...hoverOf( r, t, vocab ) } ) );
		const bad = made.find( ( m ) => m.refused ) ?? made.find( ( m ) => m.rate && ! parts.some( ( p ) => keyOf( p ) === keyOf( { target: m.t.id, eachChild: m.t.eachChild } ) && p.loopRotate ) );
		if ( bad ) {
			refused.push( { record: r.id, why: `${ r.id } on ${ bad.t.id }: ${ bad.refused ?? 'it speeds up a loop the part does not play' }` } );
			continue;
		}
		for ( const { t, fields } of made ) {
			const key = keyOf( { target: t.id, eachChild: t.eachChild } );
			const i = parts.findIndex( ( p ) => keyOf( p ) === key );
			i < 0 ? parts.push( { target: t.id, ...( t.eachChild ? { eachChild: true } : {} ), ...fields } ) : ( parts[ i ] = { ...parts[ i ], ...fields } );
		}
		const wait = /last (\d+)\s*ms/i.exec( r.trigger?.detail ?? '' );
		wait && null === hoverCooldown && ( hoverCooldown = Number( wait[ 1 ] ) );
	}
	if ( triggers.size > 1 ) {
		return { parts: [], trigger: null, hoverCooldown: null, refused: [ ...refused, { record: records.map( ( r ) => r.id ).join( ', ' ), why: `the SVG's records start on ${ [ ...triggers ].join( ' and ' ) }, and one SVG part document has one trigger` } ] };
	}
	return { parts, trigger: [ ...triggers ][ 0 ] ?? null, hoverCooldown, refused };
}

// The tpl ids of the inventory element `key` and of every element around it, as strings (a record's nearest_tpl_id may name
// any of them). An element the inventory lacks gives its own tpl from the key alone.
export function tplChain( elements, key ) {
	const byKey = new Map( ( elements || [] ).map( ( e ) => [ e.key, e ] ) );
	const out = [];
	for ( let e = byKey.get( key ); e; e = byKey.get( e.parentKey ) ) {
		out.push( String( e.tpl ?? /\/(\d+)#\d+$/.exec( e.key )?.[ 1 ] ) );
	}
	return out.length ? out : [ /\/(\d+)#\d+$/.exec( String( key ) )?.[ 1 ] ].filter( Boolean );
}

// The custom element a record's selector starts from (`<brand-logo> → inlined SVG → …`): the record is that component's own
// code, so it plays on every instance of the element, recorded or not. A plain tag (`<div>`) names no component.
export const hostOf = ( r ) => /^<([a-z][a-z0-9]*-[a-z0-9-]*)>/.exec( String( r.element?.selector ?? '' ).trim() )?.[ 1 ] ?? null;

// The tags of the inventory element `key` and of every element inside it.
function tagsWithin( elements, key ) {
	const kids = new Map();
	for ( const e of elements || [] ) {
		kids.set( e.parentKey, [ ...( kids.get( e.parentKey ) ?? [] ), e ] );
	}
	const tags = new Set();
	const visit = ( e ) => {
		e.tag && tags.add( String( e.tag ).toLowerCase() );
		( kids.get( e.key ) ?? [] ).forEach( visit );
	};
	const self = ( elements || [] ).find( ( e ) => e.key === key );
	self && visit( self );
	return tags;
}

// The records of an inlined SVG's parts drawn on the element `key` or inside an element around it, and those of a component
// (a custom element) the element is or holds.
export const svgRecordsAround = ( records, elements, key ) => {
	const chain = new Set( tplChain( elements, key ) );
	const tags = tagsWithin( elements, key );
	return ( records || [] ).filter( ( r ) => svgIdsOf( r ).length && ( nearestOf( r ).some( ( id ) => chain.has( id ) ) || tags.has( hostOf( r ) ) ) );
};
