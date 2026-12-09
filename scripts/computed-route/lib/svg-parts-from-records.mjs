// The SVG part animation (the `svgParts` document of src/shared/svg-parts/svg-parts.js, stored as a hero's
// `backgroundSvgParts`) read from the draft's animation records of an inlined SVG. Each record names its SVG elements by id
// (`inlined SVG → [id="a"], [id="b"]`) and holds the keyframes, duration, delay or stagger, easing and trigger the draft's
// script plays; a part is the same motion in the document's terms (src/shared/svg-parts/frames.js):
//   - a loop: an endless linear turn from 0deg is `loopRotate` every `loopDuration` ms;
//   - a stroke draw: stroke-dashoffset 1 to 0 is `draw`;
//   - an entrance: the start keyframe is the from-look (`fromOpacity`, `fromX`/`fromY`, `fromRotate`, `fromScale`, `fromFill`),
//     a middle keyframe at the element's own look is `settleAt` (the first) and `holdUntil` (the last; only `holdUntil` when
//     the part starts at its own look), and an end keyframe away from it is the end look (`toScale`, `toFill`).
// A path the SVG draws with no shape (`d=""`) takes `copyShapeFrom` from the record's element that has one, as the draft's
// script copies it before playing. A record the document cannot express is refused with the reason, never approximated.
const CAMEL = { strokeDashoffset: 'stroke-dashoffset' };
const KNOWN = new Set( [ 'opacity', 'translate', 'rotate', 'scale', 'fill', 'stroke-dashoffset' ] );
const REST = { opacity: 1, translate: '0,0', rotate: 0, scale: 1 };
const TRIGGERS = { mount: 'load', load: 'load', 'scroll-into-view': 'visible' };
const num = ( v ) => ( Number.isFinite( Number( v ) ) ? Number( v ) : null );
const norm = ( s ) => String( s ?? '' ).replace( /\s+/g, '' ).replace( /(^|[(,])0?\./g, '$10.' ).toLowerCase();

// The SVG ids a record's selector names, in its order.
export const svgIdsOf = ( r ) => ( /inlined SVG/.test( r.element?.selector ?? '' ) ? [ ...r.element.selector.matchAll( /\[id="([^"]+)"\]/g ) ].map( ( m ) => m[ 1 ] ) : [] );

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

// The curve a part plays with: a named easing (`named`: lib/apply-motion-rules.mjs::namedEasings) whose literal is the record's,
// else `custom` with the record's curve.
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

// The part a record plays on its `i`th element, or { refused } with the reason.
function partOf( r, id, i, named ) {
	const delay = 'number' === typeof r.delay_ms ? r.delay_ms : ( Number.isFinite( r.stagger?.ms ) ? ( r.stagger.base_ms ?? 0 ) + i * r.stagger.ms : null );
	const frames = framesOf( r );
	const props = [ ...new Set( frames.flatMap( ( f ) => Object.keys( f ).filter( ( k ) => 'offset' !== k ) ) ) ];
	const unknown = props.filter( ( p ) => ! KNOWN.has( p ) || frames.some( ( f ) => p in f && ( undefined === f[ p ] || 'symbol' === typeof f[ p ] ) ) );
	if ( unknown.length ) {
		return { refused: `it animates ${ unknown.join( ', ' ) } with a value no SVG part field holds` };
	}
	if ( 'infinite' === r.iterations || Infinity === r.iterations ) {
		const turn = 'rotate' === props.join() && 2 === frames.length && 0 === frames[ 0 ].rotate && 'linear' === norm( r.easing );
		return turn ? { part: { target: id, loopRotate: frames[ 1 ].rotate, loopDuration: r.duration_ms } } : { refused: 'it repeats endlessly as something other than a linear turn from 0deg, the only loop an SVG part has' };
	}
	if ( 1 !== Number( r.iterations ?? 1 ) ) {
		return { refused: `it plays ${ r.iterations } times; an SVG part entrance plays once` };
	}
	const timing = easingOf( r.easing, named );
	if ( ! Number.isFinite( r.duration_ms ) || ! Number.isFinite( delay ) || ! timing ) {
		return { refused: `its duration (${ r.duration_ms }), delay (${ r.delay_ms }) or easing (${ r.easing }) is not a number or curve a part holds` };
	}
	const tail = { duration: r.duration_ms, delay, ...timing };
	if ( 'stroke-dashoffset' === props.join() ) {
		const draws = 2 === frames.length && 1 === frames[ 0 ][ 'stroke-dashoffset' ] && 0 === frames[ 1 ][ 'stroke-dashoffset' ];
		return draws ? { part: { target: id, draw: true, ...tail } } : { refused: 'its stroke-dashoffset is not the 1 to 0 stroke draw' };
	}
	if ( props.includes( 'stroke-dashoffset' ) ) {
		return { refused: 'it draws the stroke together with other properties, which a draw part does not play' };
	}
	const rest = { ...REST, fill: frames[ 0 ].fill };
	const at = ( j ) => Object.fromEntries( props.map( ( p ) => [ p, settled( frames, j, p, rest ) ] ) );
	const start = at( 0 );
	const end = at( frames.length - 1 );
	const part = { target: id };
	const [ x, y ] = String( start.translate ?? '0,0' ).split( ',' ).map( Number );
	undefined !== start.opacity && 1 !== start.opacity && ( part.fromOpacity = start.opacity );
	x && ( part.fromX = x );
	y && ( part.fromY = y );
	start.rotate && ( part.fromRotate = start.rotate );
	undefined !== start.scale && 1 !== start.scale && ( part.fromScale = start.scale );
	undefined !== start.fill && ( part.fromFill = start.fill );
	const away = [ [ 'opacity', 1 ], [ 'translate', '0,0' ], [ 'rotate', 0 ] ].filter( ( [ p, v ] ) => undefined !== end[ p ] && v !== end[ p ] ).map( ( [ p ] ) => p );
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

// { parts, trigger, refused: [ { record, why } ] } for the records of one inlined SVG whose markup is `markup`; `named` as easingOf's.
export function svgPartsFromRecords( records, markup, named ) {
	const parts = [];
	const refused = [];
	const triggers = new Set();
	for ( const r of records ) {
		const ids = svgIdsOf( r );
		const trigger = TRIGGERS[ r.trigger?.type ];
		if ( ! trigger ) {
			refused.push( { record: r.id, why: `${ r.id } starts on ${ r.trigger?.type }, which no SVG part trigger is (load, visible)` } );
			continue;
		}
		const made = ids.map( ( id, i ) => ( { id, ...partOf( r, id, i, named ) } ) );
		const bad = made.find( ( m ) => m.refused );
		if ( bad ) {
			refused.push( { record: r.id, why: `${ r.id } on ${ bad.id }: ${ bad.refused }` } );
			continue;
		}
		triggers.add( trigger );
		const source = ids.find( ( id ) => hasShape( tagOf( markup, id ) ) );
		for ( const { part } of made ) {
			const tag = tagOf( markup, part.target );
			parts.push( tag && /^<path\b/.test( tag ) && ! hasShape( tag ) && source && source !== part.target ? { ...part, copyShapeFrom: source } : part );
		}
	}
	if ( triggers.size > 1 ) {
		return { parts: [], trigger: null, refused: [ ...refused, { record: records.map( ( r ) => r.id ).join( ', ' ), why: `the SVG's records start on ${ [ ...triggers ].join( ' and ' ) }, and one SVG part document has one trigger` } ] };
	}
	return { parts, trigger: [ ...triggers ][ 0 ] ?? null, refused };
}
