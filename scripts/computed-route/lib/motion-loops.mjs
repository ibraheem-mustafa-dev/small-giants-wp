// A draft's endless animations as effect layers (Spec 48 FR-48-78; Spec 38A FR-38A-44, FR-38A-52): the effects whose
// owned channels (`fx_effects`) cover the channels a loop moves are tried smallest first, and an effect is chosen only
// when its values reproduce the loop's motion. A one-axis, linear, one-way translate is a marquee, its speed the
// travel over the loop time in px/s. A <marquee> element and SVG animation elements are loops too. A loop no effect
// reproduces is reported as a Spec 38 gap. The chosen effect is written through lib/motion-effects.mjs::writeEffect.
import { propertyChannels, filterChannels, keyframeStops } from './motion-channels.mjs';

export const COVERAGE_WRITES = [
	'html-attr:marquee.behavior',
	'html-attr:marquee.direction',
	'html-attr:marquee.scrollamount',
	'html-attr:marquee.scrolldelay',
	'html-attr:marquee.truespeed',
	'svg:animate',
	'svg:animateTransform',
];

const RANDOM = /Math\.random|\brnd\(/;
const camel = ( k ) => k.replace( /-([a-z])/g, ( _, c ) => c.toUpperCase() );

// The channel family of a channel: the `fx_effects.owned_properties` channel names.
const FAMILY = { translateX: 'translate', translateY: 'translate', scale: 'scale', scaleX: 'scale', scaleY: 'scale', rotate: 'rotate', rotateX: 'rotate', rotateY: 'rotate', opacity: 'opacity', blur: 'filter', grayscale: 'filter', brightness: 'filter' };

// One measured keyframe's channels: { channels, unsupported, other }.
function frameChannels( frame ) {
	const out = { channels: {}, unsupported: [], other: [] };
	for ( const [ k, v ] of Object.entries( frame ) ) {
		if ( 'offset' === k ) {
			continue;
		}
		const p = 'boxShadow' === k ? 'box-shadow' : k;
		const c = propertyChannels( p, v );
		if ( c.other ) {
			out.other.push( p );
		} else {
			Object.assign( out.channels, c.channels );
			out.unsupported.push( ...c.unsupported );
		}
	}
	return out;
}

// The measured endless animation that is this record's: a CSS animation by its name, a Web Animation by the
// properties it animates.
export function measuredLoopOf( record, measured ) {
	const loops = measured?.loops || [];
	if ( 'css-animation' === record.mechanism ) {
		const name = ( record.properties || [] ).find( ( p ) => 'animation-name' === p.property )?.to;
		return loops.find( ( l ) => l.css && l.name === name ) || null;
	}
	const props = ( record.properties || [] ).map( ( p ) => camel( p.property ) );
	return loops.find( ( l ) => ! l.css && props.every( ( p ) => l.frames.some( ( f ) => p in f ) ) ) || null;
}

// The widest sampled width the element exists at: one with a sample of it whose box is not empty. A drawer's part has none at
// desktop, where the draft draws no drawer; 1440 where no width holds a sample. `byWidth`: sampleMotion()'s loops for one target.
export const existsAt = ( byWidth ) => [ 1440, 768, 375 ].find( ( w ) => byWidth?.[ w ] && ! ( byWidth[ w ].box && ! byWidth[ w ].box.width && ! byWidth[ w ].box.height ) ) ?? 1440;

// A CSS animation record whose animation is a template value (`animation:{{ tickerAnim }}`: the record names the value,
// not a keyframes rule, and holds no time) as the endless animation the render shows on its element: when the measured
// widths show exactly one CSS animation name running there, the record is that loop, its name, keyframes, time and easing
// read from the render (lib/motion-loops.mjs::resolvedLoop) and the widths it runs at deciding its range
// (lib/fill-motion-element.mjs::elementEffects). Any other record, a value the render never shows running, or two
// different animations measured on the element, or a loop another of the element's records (`others`) already names, is
// returned unchanged, as is any record when the width its element is read at (existsAt) was not sampled (the
// widths it does not run at are then unknown). byWidth: sampleMotion()'s { 375, 768, 1440 }.
export function templateValueLoop( record, byWidth, others = [] ) {
	if ( 'css-animation' !== record?.mechanism || 'infinite' === record.iterations || Infinity === record.iterations || ! byWidth?.[ existsAt( byWidth ) ] ) {
		return record;
	}
	const named = ( record.properties || [] ).find( ( p ) => 'animation-name' === p.property )?.to;
	const holes = [ ...String( record.source?.code || '' ).matchAll( /\banimation(?:-name)?\s*:\s*\{\{\s*([\w.$]+)\s*\}\}/g ) ].map( ( m ) => m[ 1 ] );
	if ( ! named || ! holes.includes( named ) || ( record.properties || [] ).length !== 1 ) {
		return record;
	}
	const names = new Set( Object.values( byWidth || {} ).flatMap( ( m ) => ( m?.loops || [] ).filter( ( l ) => l.css && l.name ).map( ( l ) => l.name ) ) );
	if ( 1 !== names.size ) {
		return record;
	}
	const [ name ] = names;
	// The loop belongs to another record of the element: its own stylesheet animation by that name, or a record whose
	// measured loop is that CSS loop. A record matching some other measured loop (a script loop beside it) claims nothing.
	const namesIt = ( o ) => 'css-animation' === o.mechanism && ( o.properties || [] ).some( ( p ) => 'animation-name' === p.property && p.to === name );
	const matches = ( o ) => Object.values( byWidth ).some( ( m ) => {
		const l = measuredLoopOf( o, m );
		return !! l && l.css && l.name === name;
	} );
	const claimed = ( others || [] ).some( ( o ) => o !== record && o.id !== record.id && ( namesIt( o ) || matches( o ) ) );
	if ( claimed ) {
		return record;
	}
	return { ...record, iterations: 'infinite', duration_ms: null, delay_ms: null, easing: null, direction: null, properties: [ { property: 'animation-name', from: null, to: name } ], templateValue: named };
}

// Whether the code states the record's values: no property is a formula, and a CSS animation names a rule whose
// keyframes the record also lists (an `animation-name` row with no other property means the keyframes were not read).
function statesValues( record ) {
	const props = record.properties || [];
	return ! props.some( ( p ) => null !== ( p.formula ?? null ) ) && ( ! props.some( ( p ) => 'animation-name' === p.property ) || props.some( ( p ) => 'animation-name' !== p.property ) );
}

// A record's loop with every value known: from the code where it states them, else (a value the code computes at run
// time, a CSS animation's keyframes) from the animation the draft's code made, read at one width. { loop } or
// { unmapped }. A loop: { frames: [channels], duration, delay, direction, easing, box, other, unsupported }.
export function resolvedLoop( record, measured ) {
	const texts = [ record.duration_ms, record.delay_ms, ...( record.properties || [] ).flatMap( ( p ) => [ p.from, p.to, p.formula ] ) ].filter( ( x ) => 'string' === typeof x );
	// A loop the draft randomises per element is stored as the values sampled on this element (FR-48-77: rings); with no
	// matching endless animation measured on the element there is nothing to sample.
	const random = texts.some( ( t ) => RANDOM.test( t ) );
	if ( random && ! measuredLoopOf( record, measured ) ) {
		return { unmapped: 'the draft randomises this loop per element (Math.random in its values or timing), and the render showed no matching endless animation on this element to sample its values from; no effect randomises its values, a Spec 38 gap' };
	}
	const computed = random || ! statesValues( record ) || 'number' !== typeof record.duration_ms;
	const m = measuredLoopOf( record, measured );
	if ( computed && ! m ) {
		return { unmapped: 'its values are computed in the code and the render showed no matching endless animation on this element' };
	}
	let frames;
	let offsets;
	const other = [];
	const unsupported = [];
	if ( computed ) {
		offsets = m.frames.map( ( f, i ) => ( 'number' === typeof f.offset ? f.offset : i / Math.max( 1, m.frames.length - 1 ) ) );
		frames = m.frames.map( ( f ) => {
			const c = frameChannels( f );
			other.push( ...c.other );
			unsupported.push( ...c.unsupported );
			return c.channels;
		} );
	} else {
		const from = {};
		const to = {};
		for ( const p of ( record.properties || [] ).filter( ( x ) => 'animation-name' !== x.property ) ) {
			const f = propertyChannels( p.property, p.from );
			const t = propertyChannels( p.property, p.to );
			if ( f.other ) {
				other.push( p.property );
				continue;
			}
			Object.assign( from, f.channels );
			Object.assign( to, t.channels );
			unsupported.push( ...f.unsupported, ...t.unsupported );
		}
		const stops = keyframeStops( record.properties );
		const staged = stops && ! stops.computed.length;
		frames = staged ? stops.stops.map( ( s ) => s.channels ) : [ from, to ];
		offsets = staged ? stops.stops.map( ( s ) => s.offset / 100 ) : [ 0, 1 ];
	}
	return {
		loop: {
			frames,
			offsets,
			duration: 'number' === typeof record.duration_ms ? record.duration_ms : m.duration,
			delay: 'number' === typeof record.delay_ms ? record.delay_ms : m?.delay ?? 0,
			direction: record.direction || m?.direction || 'normal',
			easing: record.easing ?? m?.easing ?? ( 'css-animation' === record.mechanism ? 'ease' : 'linear' ),
			// A loop measured on an element the code builds inside the target carries that element's box (lib/fill-entrance.mjs).
			box: m?.box || measured?.box || null,
				...( random ? { sampled: true } : {} ),
			other: [ ...new Set( other ) ],
			unsupported: [ ...new Set( unsupported ) ],
		},
	};
}

// The channel families a loop moves (channels that change between frames).
export function loopFamilies( loop ) {
	const keys = new Set( loop.frames.flatMap( ( f ) => Object.keys( f ) ) );
	const moving = [ ...keys ].filter( ( k ) => new Set( loop.frames.map( ( f ) => JSON.stringify( f[ k ] ?? null ) ) ).size > 1 );
	return { moving, families: [ ...new Set( moving.map( ( k ) => FAMILY[ k ] ) ) ] };
}

const px = ( v, along ) => ( 'number' === typeof v ? v : /%$/.test( String( v ) ) && along ? ( Number( String( v ).slice( 0, -1 ) ) / 100 ) * along : null );
const round = ( n, p = 3 ) => Math.round( n * 10 ** p ) / 10 ** p;
const isLinear = ( e ) => null === e || 'linear' === e;
const zero = ( v ) => 0 === v || '0px' === v || '0%' === v;
// The note for a start offset an effect with no phase or delay field cannot hold: [] when the loop starts at once.
const delayNotes = ( loop ) => ( ! loop.delay ? [] : [ loop.delay < 0 ? `the draft's loop starts ${ -loop.delay }ms part-way through its cycle; that start offset is not kept (the effect starts at once)` : `the draft's ${ loop.delay }ms start offset is not kept (the effect starts at once)` ] );

// A float written as three keyframes that leave and return to the same pose at the half (`0%, 100% { y: 0 } 50% { y: -10px }`,
// run forwards) is the two-keyframe float run to and fro at half the cycle: the same motion with the leg as its period.
// Any other three-keyframe loop is returned as it was.
function symmetricFloat( loop ) {
	const [ a, b, c ] = loop.frames;
	const same = 3 === loop.frames.length && 'normal' === loop.direction && Math.abs( ( loop.offsets?.[ 1 ] ?? 0.5 ) - 0.5 ) <= 0.01
		&& [ ...new Set( [ ...Object.keys( a ), ...Object.keys( c ) ] ) ].every( ( k ) => JSON.stringify( a[ k ] ?? null ) === JSON.stringify( c[ k ] ?? null ) );
	return same ? { ...loop, frames: [ a, b ], offsets: [ 0, 1 ], direction: 'alternate', duration: loop.duration / 2, fromThreeKeyframes: true } : loop;
}
// A translate end as px (0 for a zero), or null for a percentage the element's size would have to resolve.
const pxEnd = ( v ) => ( zero( v ?? 0 ) ? 0 : 'number' === typeof v ? v : null );

// Each builder: a loop (and its moving channels) as the effect's values, { values, notes }, or null when the effect
// cannot draw that loop's motion.
export const LOOP_BUILDERS = {
	marquee( loop, moving ) {
		const k = moving[ 0 ];
		if ( 1 !== moving.length || ! /^translate[XY]$/.test( k ) || 2 !== loop.frames.length || ! zero( loop.frames[ 0 ][ k ] ?? 0 ) || ! isLinear( loop.easing ) || ! /^(normal|reverse)$/.test( loop.direction ) ) {
			return null;
		}
		const along = 'translateX' === k ? loop.box?.width : loop.box?.height;
		const dist = px( loop.frames[ 1 ][ k ], along );
		if ( ! dist || ! loop.duration ) {
			return null;
		}
		const sign = Math.sign( dist ) * ( 'reverse' === loop.direction ? -1 : 1 );
		const direction = 'translateX' === k ? ( sign < 0 ? 'left' : 'right' ) : ( sign < 0 ? 'up' : 'down' );
		return { values: { speed: round( Math.abs( dist ) / ( loop.duration / 1000 ), 1 ), direction }, notes: [ `marquee speed ${ round( Math.abs( dist ), 1 ) }px over ${ round( loop.duration, 0 ) }ms`, ...delayNotes( loop ) ] };
	},
	'ambient-float'( given, moving ) {
		const loop = symmetricFloat( given );
		if ( ! moving.every( ( k ) => /^translate[XY]$/.test( k ) ) || 2 !== loop.frames.length || ! /^(normal|alternate)$/.test( loop.direction ) ) {
			return null;
		}
		const [ from, to ] = loop.frames;
		if ( ! moving.every( ( k ) => zero( from[ k ] ?? 0 ) ) || loop.duration < 500 || loop.duration > 60000 ) {
			return null;
		}
		const both = 2 === moving.length;
		const axis = both ? 'both' : 'translateX' === moving[ 0 ] ? 'x' : 'y';
		const values = { axis, travel: to[ both || 'x' === axis ? 'translateX' : 'translateY' ], period: loop.duration, direction: loop.direction, easing: loop.easing };
		if ( both ) {
			values.travelY = to.translateY;
		}
		const notes = loop.fromThreeKeyframes && ! /^(?:linear|ease-in-out)$/.test( String( loop.easing ?? '' ).trim() ) ? [ `the draft eases each leg of its three keyframes with ${ loop.easing }; the float runs the return leg as the mirror of the first` ] : [];
		const cycle = ( 'alternate' === loop.direction ? 2 : 1 ) * loop.duration;
		if ( loop.delay < 0 ) {
			values.phase = Math.round( -loop.delay % cycle );
		} else if ( loop.delay > 0 ) {
			values.phase = Math.round( ( cycle - ( loop.delay % cycle ) ) % cycle );
			notes.push( `the draft starts the float ${ loop.delay }ms late; the phase gives the same motion from then on, and the float moves during those first ${ loop.delay }ms` );
		}
		return { values, notes };
	},
	'svg-loop'( loop, moving ) {
		if ( 1 !== moving.length || 'opacity' !== moving[ 0 ] ) {
			return null;
		}
		const ops = loop.frames.map( ( f ) => f.opacity ?? 1 );
		const two = 2 === ops.length && 'alternate' === loop.direction && 1 === ops[ 0 ] && ops[ 1 ] < 1;
		const three = 3 === ops.length && 'normal' === loop.direction && 1 === ops[ 0 ] && 1 === ops[ 2 ] && ops[ 1 ] < 1 && Math.abs( ( loop.offsets?.[ 1 ] ?? 0.5 ) - 0.5 ) <= 0.01;
		const amplitude = round( ( 1 - ops[ 1 ] ) / 0.5 );
		if ( ( ! two && ! three ) || amplitude > 5 ) {
			return null;
		}
		const notes = [ ...( 'ease' === loop.easing ? [] : [ `the pulse eases ease between its keyframes; the draft's ${ loop.easing } is not kept` ] ), ...delayNotes( loop ) ];
		return { values: { motion: 'pulse', duration: two ? 2 * loop.duration : loop.duration, amplitude }, notes };
	},
	'ken-burns'( loop, moving ) {
		const [ from, to ] = loop.frames;
		if ( ! loop.box?.surface || ! moving.includes( 'scale' ) || ! moving.every( ( k ) => /^(scale|translate[XY])$/.test( k ) ) || 2 !== loop.frames.length || 'alternate' !== loop.direction ) {
			return null;
		}
		const zoomStart = round( ( from.scale ?? 1 ) * 100, 1 );
		const zoomEnd = round( ( to.scale ?? 1 ) * 100, 1 );
		if ( [ zoomStart, zoomEnd ].some( ( z ) => z < 100 || z > 200 ) ) {
			return null;
		}
		// The pan is the end pose less the start pose in px; a percentage end or a start away from zero has no distance to hold.
		const ends = [ 'translateX', 'translateY' ].map( ( k ) => [ pxEnd( from[ k ] ), pxEnd( to[ k ] ), from[ k ] !== to[ k ] ] );
		const [ x, y ] = ends.map( ( [ a, b ] ) => ( null === a || null === b ? 0 : b - a ) );
		const panDirection = ! x && ! y ? 'none' : Math.abs( x ) >= Math.abs( y ) ? ( x < 0 ? 'left' : 'right' ) : y < 0 ? 'up' : 'down';
		const unheld = ends.some( ( [ a, b ] ) => null === a || null === b || 0 !== a );
		if ( 'none' === panDirection && ends.some( ( [ a, b, moves ] ) => moves && ( null === a || null === b || 0 !== a || 0 !== b ) ) ) {
			return null;
		}
		const values = { mode: 'loop', zoomStart, zoomEnd, panDirection, duration: loop.duration, easing: loop.easing };
		const pan = 'none' === panDirection ? [] : [ unheld ? 'Ken Burns pans by a share of the element, so the draft\'s pan distance is not kept, and a percentage or non-zero start translate is not held (only the pan direction is)' : 'Ken Burns pans by a share of the element, so the draft\'s pan distance is not kept' ];
		return { values, notes: [ ...pan, ...delayNotes( loop ) ] };
	},
};

const IDENTITY = { opacity: 1, translateX: 0, translateY: 0, scale: 1, scaleX: 1, scaleY: 1, rotate: 0, rotateX: 0, rotateY: 0, blur: 0, grayscale: 0, brightness: 1 };
// Notes for the channels a loop holds at one value that is not the channel's identity: no effect carries them.
function restingNotes( loop, moving ) {
	const keys = new Set( loop.frames.flatMap( ( f ) => Object.keys( f ) ) );
	const resting = ( k ) => k in IDENTITY && IDENTITY[ k ] !== loop.frames[ 0 ][ k ] && ! ( 0 === IDENTITY[ k ] && zero( loop.frames[ 0 ][ k ] ) );
	return [ ...keys ].filter( ( k ) => ! moving.includes( k ) && resting( k ) ).map( ( k ) => `a resting ${ k } of ${ loop.frames[ 0 ][ k ] } the effect does not hold (left to the block's own settings)` );
}

// The effect that draws a loop: { effect, values, devices, trigger, notes } or { unmapped }. `narrow` is { tablet,
// mobile: the same loop at 768 and 375, or null }; a narrower width whose numbers differ by more than 2% overrides them
// (writeEffect keeps only the fields the DB marks per-device). The effects tried are those with a builder whose
// `fx_effects` owned channels cover the families the loop moves, smallest first, after any that own no channel (the
// marquee moves a lane of its own).
export function chooseEffect( loop, narrow, { mdb } ) {
	if ( loop.unsupported.length || loop.other.length ) {
		return { unmapped: `the loop animates ${ [ ...loop.unsupported, ...loop.other ].join( ', ' ) }, which no effect owns: a Spec 38 gap` };
	}
	const { moving, families } = loopFamilies( loop );
	const owners = mdb.effects().filter( ( e ) => LOOP_BUILDERS[ e ] && mdb.effect( e ).panels.includes( 'effects' ) ).map( ( e ) => ( { e, owned: mdb.effect( e ).owned.channels } ) );
	const candidates = [ ...owners.filter( ( o ) => ! o.owned.length ), ...owners.filter( ( o ) => o.owned.length && families.every( ( f ) => o.owned.includes( f ) ) ).sort( ( a, b ) => a.owned.length - b.owned.length ) ].map( ( o ) => o.e );
	for ( const effect of candidates ) {
		const built = LOOP_BUILDERS[ effect ]( loop, moving );
		if ( ! built ) {
			continue;
		}
		const devices = {};
		for ( const [ tier, other ] of Object.entries( narrow || {} ) ) {
			const b = other && LOOP_BUILDERS[ effect ]( other, loopFamilies( other ).moving );
			for ( const [ k, v ] of Object.entries( b?.values || {} ) ) {
				const base = built.values[ k ];
				if ( 'number' === typeof v && 'number' === typeof base && Math.abs( v - base ) > 0.02 * Math.abs( base ) ) {
					devices[ tier ] = { ...( devices[ tier ] || {} ), [ k ]: v };
				}
			}
		}
		const trigger = mdb.effect( effect ).triggers.includes( 'load' ) ? 'load' : null;
		return { effect, values: built.values, devices, trigger, notes: [ ...built.notes, ...restingNotes( loop, moving ) ] };
	}
	return { unmapped: `no effect draws this loop (${ families.join( ' and ' ) || 'nothing' } moving, ${ loop.direction }, ${ loop.duration }ms; tried ${ candidates.join( ', ' ) || 'none' }): a Spec 38 gap` };
}

// A draft's endless animation record as an effect (chooseEffect), its values from the code or, where the code
// computes them, from the animation measured at each width (`measuredByWidth`: { 375, 768, 1440: { loops, box } }
// from lib/fill-entrance.mjs::sampleMotion). `anchor` is the width the values are read at (the widest width the loop
// runs at); only the narrower widths override them.
export function loopEffect( record, measuredByWidth, { mdb, anchor = 1440 } ) {
	const at = ( w ) => resolvedLoop( record, measuredByWidth?.[ w ] || null );
	const wide = at( anchor );
	if ( wide.unmapped ) {
		return wide;
	}
	if ( wide.loop.sampled ) {
		// Each width is its own page load with its own random numbers, so the 1440 sample is stored for every width. The
		// float effect holds the drift (translate) only; a moving scale or turn is named, not kept.
		const kept = ( k ) => /^translate[XY]$/.test( k );
		const lost = loopFamilies( wide.loop ).moving.filter( ( k ) => ! kept( k ) );
		const drift = { ...wide.loop, frames: wide.loop.frames.map( ( f ) => Object.fromEntries( Object.entries( f ).filter( ( [ k ] ) => kept( k ) ) ) ) };
		const e = chooseEffect( drift, null, { mdb } );
		return e.unmapped ? e : { ...e, notes: [ `the draft randomises this loop per element; the values sampled on this element are stored (${ Object.entries( e.values ).map( ( [ k, v ] ) => `${ k } ${ v }` ).join( ', ' ) })`, ...( lost.length ? [ `the draft's moving ${ lost.join( ', ' ) } is not held by ${ e.effect } (a Spec 38 gap)` ] : [] ), ...e.notes ] };
	}
	const narrow = [ [ 768, 'tablet' ], [ 375, 'mobile' ] ].filter( ( [ w ] ) => w < anchor ).map( ( [ w, tier ] ) => [ tier, at( w ).loop || null ] );
	return chooseEffect( wide.loop, Object.fromEntries( narrow ), { mdb } );
}

// The effect field that limits an effect to the widths below a breakpoint, and its value for the widest sampled width a
// loop runs at (768: tablet and below, 375: mobile only). OVERFLOW is the field's choice that runs the effect wherever its
// content does not fit its box, at any width (src/shared/effects/fx-marquee.js measures the un-duplicated set).
const BELOW = { path: 'values.belowBreakpoint', 768: 'tablet', 375: 'mobile' };
const OVERFLOW = 'overflow';

// Every word the element draws at `anchor`, where it moves, stands still at each wider sampled width: the element is
// found there, runs no loop and draws them all.
export function standsStillAbove( loops, anchor ) {
	const moving = loops?.[ anchor ]?.words;
	return !! moving?.length && [ 768, 1440 ].filter( ( w ) => w > anchor ).every( ( w ) => loops[ w ] && ! loops[ w ].loops?.length && moving.every( ( word ) => loops[ w ].words?.includes( word ) ) );
}

// An effect for a loop the render shows running only at `anchor` and narrower: limited to those widths through the
// effect's own range field, or { unmapped } when the effect has none (written as it is, it would run at every width).
// `box` is the moving element's measured box at `anchor`. A loop whose moving content is wider than the width it runs at
// moves because the content does not fit there, so where the field offers OVERFLOW it runs wherever the content overflows:
// the clone keeps every item at every width, and a width where the draft's code drops items to fit (a static row) would
// otherwise overflow with nothing moving. A loop whose content fits, or whose box is unknown, keeps the width range, and so
// does one the draft stands still with every word at each wider width (`still`, standsStillAbove).
export function limitedBelow( e, anchor, { mdb, box = null, still = false } ) {
	const field = mdb.field( 'effects', BELOW.path, e.effect );
	if ( ! field ) {
		return { unmapped: `the render shows this loop running only at ${ anchor }px and below, and ${ e.effect } has no width range to hold it to those widths: a Spec 38 gap` };
	}
	const key = BELOW.path.split( '.' ).pop();
	if ( Array.isArray( field.choices ) && field.choices.includes( OVERFLOW ) && Number( box?.width ) > anchor && ! still ) {
		return { ...e, values: { ...e.values, [ key ]: OVERFLOW }, notes: [ ...e.notes, `the render shows this loop running at ${ anchor }px and below only, where its content (${ Math.round( box.width ) }px) is wider than the screen, so it runs wherever the content does not fit` ] };
	}
	return { ...e, values: { ...e.values, [ key ]: BELOW[ anchor ] }, notes: [ ...e.notes, `the render shows this loop running at ${ anchor }px and below only, so it is limited to ${ BELOW[ anchor ] } widths` ] };
}

// The render check of a loop the code states in full: the endless animation measured on the element at each width
// against the code's duration and keyframes. Returns one line per width that differs (by more than 100ms or 10% in
// duration, or in any keyframe channel), [] when every measured width agrees or nothing was measured.
export function loopCheck( record, measuredByWidth ) {
	const literal = statesValues( record ) && 'number' === typeof record.duration_ms;
	if ( ! literal ) {
		return [];
	}
	const own = resolvedLoop( record, null ).loop;
	const out = [];
	for ( const [ width, measured ] of Object.entries( measuredByWidth || {} ) ) {
		const m = measured && measuredLoopOf( record, measured );
		if ( ! m || ! own ) {
			continue;
		}
		if ( Math.abs( m.duration - record.duration_ms ) > Math.max( 100, 0.1 * record.duration_ms ) ) {
			out.push( `${ width }: the loop measured ${ Math.round( m.duration ) }ms, the code has ${ record.duration_ms }ms` );
		}
		if ( ! sameFrames( own.frames, m.frames.map( ( f ) => frameChannels( f ).channels ) ) ) {
			out.push( `${ width }: the measured keyframes differ from the code's` );
		}
	}
	return out;
}

const sameFrames = ( a, b ) => a.length === b.length && a.every( ( f, i ) => Object.keys( { ...f, ...b[ i ] } ).every( ( k ) => Math.abs( ( Number( f[ k ] ) || 0 ) - ( Number( b[ i ][ k ] ) || 0 ) ) < 0.01 ) );

// The loop records (among `candidates`, the records whose element the code picks at run time) that are the endless
// animation measured on an element: a CSS animation by name; a Web Animation by its properties, and where the code
// states its keyframes and duration, by those too. [] when none is.
export function runtimeLoopsFor( candidates, measured ) {
	return ( candidates || [] ).filter( ( r ) => {
		const m = measuredLoopOf( r, measured );
		if ( ! m ) {
			return false;
		}
		const own = resolvedLoop( r, { loops: [ m ], box: measured.box } ).loop;
		const literal = statesValues( r );
		return ! literal || ! own || ( sameFrames( own.frames, m.frames.map( ( f ) => frameChannels( f ).channels ) ) && ( 'number' !== typeof r.duration_ms || Math.abs( r.duration_ms - m.duration ) < 1 ) );
	} );
}

const seconds = ( t ) => {
	const m = /^\s*(\d*\.?\d+)\s*(ms|s|min)?\s*$/.exec( String( t ?? '' ) );
	return m ? Number( m[ 1 ] ) * ( { ms: 1, s: 1000, min: 60000 }[ m[ 2 ] || 's' ] ) : null;
};

// One <animateTransform> value as channels. SMIL values are unitless: rotate is degrees (about 0 0 only), translate px,
// scale a ratio; skew, a rotate centre and anything unreadable are unsupported.
function svgTransform( type, value ) {
	const n = String( value ).trim().split( /[\s,]+/ ).filter( Boolean ).map( Number );
	if ( ! n.length || ! n.every( Number.isFinite ) ) {
		return { channels: {}, unsupported: [ String( type ) ] };
	}
	if ( 'rotate' === type ) {
		return 0 === ( n[ 1 ] ?? 0 ) && 0 === ( n[ 2 ] ?? 0 ) ? { channels: { rotate: n[ 0 ] }, unsupported: [] } : { channels: {}, unsupported: [ 'rotate centre' ] };
	}
	if ( 'translate' === type ) {
		return { channels: { translateX: n[ 0 ], translateY: n[ 1 ] ?? 0 }, unsupported: [] };
	}
	if ( 'scale' === type ) {
		const y = n[ 1 ] ?? n[ 0 ];
		return { channels: y === n[ 0 ] ? { scale: n[ 0 ] } : { scaleX: n[ 0 ], scaleY: y }, unsupported: [] };
	}
	return { channels: {}, unsupported: [ String( type ) ] };
}

// An SVG animation element (<animate>, <animateTransform>) that repeats indefinitely as a loop, or null.
export function smilLoop( a, box = null ) {
	if ( 'indefinite' !== a.repeatCount ) {
		return null;
	}
	const vals = a.values ? a.values.split( ';' ).map( ( s ) => s.trim() ).filter( Boolean ) : [ a.from, a.to ].filter( ( x ) => null !== x && undefined !== x );
	const channelsOf = ( v ) => {
		if ( 'animate' === a.tag && 'opacity' === a.attributeName ) {
			return { channels: { opacity: Number( v ) }, unsupported: [] };
		}
		if ( 'animateTransform' === a.tag ) {
			return svgTransform( a.type, v );
		}
		return 'animate' === a.tag && 'filter' === a.attributeName ? filterChannels( v ) : { channels: {}, unsupported: [ a.attributeName ] };
	};
	const frames = vals.map( channelsOf );
	const duration = seconds( a.dur );
	if ( vals.length < 2 || ! duration ) {
		return null;
	}
	const keyTimes = a.keyTimes ? String( a.keyTimes ).split( ';' ).map( ( t ) => Number( t.trim() ) ) : null;
	const offsets = keyTimes?.length === vals.length && keyTimes.every( Number.isFinite ) ? keyTimes : vals.map( ( _, i ) => i / ( vals.length - 1 ) );
	return { frames: frames.map( ( f ) => f.channels ), offsets, duration, delay: 0, direction: 'normal', easing: 'linear', box, other: [], unsupported: [ ...new Set( frames.flatMap( ( f ) => f.unsupported ) ) ] };
}

// A <marquee> element's attributes as the marquee effect's values: scrollamount px every scrolldelay ms (6 and 85 by
// default; a delay under 60 counts as 60 unless truespeed is set, as browsers run it). null for behavior="alternate" or
// "slide", a scrollamount of 0 (it does not scroll) and a counted loop attribute, which no effect draws.
export function marqueeTag( attrs ) {
	if ( attrs.behavior && 'scroll' !== attrs.behavior ) {
		return null;
	}
	const given = ( v, fallback ) => ( null === v || undefined === v || '' === v || ! Number.isFinite( Number( v ) ) ? fallback : Number( v ) );
	const counted = given( attrs.loop, -1 );
	if ( counted > 0 && -1 !== counted ) {
		return null;
	}
	const amount = given( attrs.scrollamount, 6 );
	const raw = given( attrs.scrolldelay, 85 );
	if ( amount <= 0 || raw < 0 ) {
		return null;
	}
	const delay = null === attrs.truespeed || undefined === attrs.truespeed ? Math.max( 60, raw ) : raw;
	if ( 0 === delay ) {
		return null;
	}
	const direction = [ 'left', 'right', 'up', 'down' ].includes( attrs.direction ) ? attrs.direction : 'left';
	return { speed: round( amount / ( delay / 1000 ), 1 ), direction };
}
