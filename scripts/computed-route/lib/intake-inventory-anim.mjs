// The re-derived animations inventory (Spec 48 FR-48-25, METHOD.md §4, §5, §8): one record per effect, built from the
// census rows (lib/intake-census.mjs) and the census's own parse of the logic: an A record per Web Animations call in
// a draft's logic (L in a helmet script), a J record per JS style, text, scroll or playback writer, and the template
// and stylesheet records of lib/intake-inventory-tpl.mjs. Every record keeps the census rows it covers, so each
// counted occurrence maps to record IDs (`occurrences`), and the five METHOD.md §4 counts are taken from the census.
import { codeModel, offsetOf, nodeAt, lineOf, textOf, functionName, triggerOf, reducedMotionOf } from './intake-inventory-code.mjs';
import { targetOf, animatedTarget, waapiEffect, writerSites } from './intake-inventory-target.mjs';
import { partTarget } from './intake-inventory-part.mjs';
import { callPaths } from './intake-inventory-calls.mjs';
import { templateRecords, animationRecord, applyReducedMotion, traceOf } from './intake-inventory-tpl.mjs';
import { parseTransition, parseAnimation } from './intake-inventory-css.mjs';
import { holeValues, WIDTHS, WIDTH_NAMES } from './intake-inventory-holes.mjs';
import { tweenOf } from './intake-inventory-tween.mjs';
import { mergeStaggered } from './intake-inventory-stagger.mjs';

// The template elements that hold a renderVals value built in code: the tpl ids of the component's `{{ }}` bindings whose
// expression starts with one of the value's renderVals key names.
const holeHosts = ( rows, names ) => [ ...new Set( rows.filter( ( x ) => 'binding' === x.kind && names.includes( String( x.detail.expression ).split( '.' )[ 0 ] ) ).map( ( x ) => x.draftId.split( ':' ).pop() ).filter( ( n ) => /^\d+$/.test( n ) ) ) ];

const isCode = ( r ) => r.draftId.includes( ':js:' );

// The interval timer call that schedules a record, when its trigger names one (a state a timer changes,
// lib/intake-inventory-trigger.mjs::schedulingTimer), as `source.timer`: the record holds the timer's delay as code
// (lib/motion-record-text.mjs::timerMs) apart from its own `source.code`, which the recognisers read as the effect's.
const timerField = ( p, trg ) => ( trg.timer ? { timer: `${ p.text.slice( trg.timer.start, trg.timer.end ) };` } : {} );
const compOf = ( r ) => ( isCode( r ) ? r.draftId.split( ':js:' )[ 0 ] : r.component );
const pad = ( prefix, i ) => `${ prefix }-${ String( i ).padStart( /^(TR|PS)$/.test( prefix ) ? 3 : 2, '0' ) }`;

// The METHOD.md §4 categories (the master schema's `counts`) and the census rows each counts.
export const CATEGORIES = {
	animate_calls: ( r ) => 'waapi' === r.kind,
	inline_transitions: ( r ) => 'transition' === r.kind && ! isCode( r ) && 'transition' === r.detail.property,
	pseudo_rules: ( r ) => 'style-hover' === r.kind,
	css_animations: ( r ) => 'keyframes' === r.kind,
};

// The animations records of a census ({ rows, sources }; rows with the runtime pass applied when it ran).
// `notDefects` (the draft-defect stage's list, optional) marks a construct proved dead code. Returns { records (with
// IDs, no internal fields), census: Map(census row id → [record id]), sites: [{ key, comp, recordId }] (one per JS
// writer), counts, unresolved, meta: Map(record id → { comp, tpl, via, members }) }.
export function animationRecords( census, { notDefects = [] } = {} ) {
	const model = codeModel( census );
	const dead = new Map( notDefects.filter( ( d ) => 'dead-code' === d.why ).map( ( d ) => [ d.censusId, d.note ] ) );
	const list = [];
	const metaOf = new Map();
	const covers = new Map();
	const add = ( prefix, rec, rows = [], meta = {} ) => {
		rec._prefix = prefix;
		list.push( rec );
		metaOf.set( rec, { tpl: [], via: [], members: [], ...meta } );
		add.map( rec, rows );
		const d = rows.map( ( r ) => dead.get( r.id ) ).find( Boolean );
		if ( d && 'active' === rec.status ) {
			rec.status = 'dead-code';
			rec.notes = [ rec.notes, `dead code: ${ d }` ].filter( Boolean ).join( '; ' );
		}
		return rec;
	};
	add.map = ( rec, rows ) => rows.forEach( ( r ) => covers.set( r.id, [ ...( covers.get( r.id ) || [] ), rec ] ) );
	const unresolved = [];
	const code = ( comp ) => {
		const p = model.progs.get( comp );
		const owner = p?.file ? model.scriptOwner.get( comp ) : comp;
		return { p, owner, file: p?.file ? comp : model.sourceOf.get( comp )?.file ?? comp };
	};
	const element = ( comp, owner, t, describe ) => ( {
		dc: owner, template_tpl_id: t.tpl.length ? ( 1 === t.tpl.length ? t.tpl[ 0 ] : t.tpl ) : null,
		...( t.near?.length ? { nearest_tpl_id: 1 === t.near.length ? t.near[ 0 ] : t.near } : {} ),
		selector: t.selector, ...( t.rule ? { selection_rule: t.rule } : {} ), description: describe,
	} );
	const triggerField = ( tr ) => ( { type: tr.type, detail: tr.detail, ...( tr.state_keys?.length ? { state_keys: tr.state_keys } : {} ) } );
	// The reduced-motion rule that forces every transition to about zero, and the properties each component transitions: a
	// JS style write with no guard of its own still lands, instantly, when its property is transitioned (a smoothing).
	// A universal rule that forces transitions to about nothing (the census rows carry no @media, so `!important` marks the
	// reduced-motion override): a duration of at most one millisecond.
	const tiny = ( v ) => {
		const m = /^\s*(\d*\.?\d+)(ms|s)\b\s*!important\s*$/.exec( String( v ) );
		return !! m && Number( m[ 1 ] ) * ( 's' === m[ 2 ] ? 1000 : 1 ) <= 1;
	};
	const zeroed = census.rows.some( ( x ) => 'transition' === x.kind && 'stylesheet' === x.detail?.via && /^\s*\*/.test( x.detail.selector || '' ) && 'transition-duration' === x.detail.property && tiny( x.detail.value ) );
	const transitioned = new Map();
	const timings = new Map();
	for ( const x of census.rows.filter( ( y ) => 'transition' === y.kind && 'transition' === y.detail?.property ) ) {
		const set = transitioned.get( compOf( x ) ) || new Set();
		const byProp = timings.get( compOf( x ) ) || new Map();
		const own = timings.get( x.draftId ) || new Map();
		for ( const item of parseTransition( x.detail.value ) ) {
			set.add( item.property );
			byProp.set( item.property, [ ...( byProp.get( item.property ) || [] ), `${ item.duration_ms }|${ item.easing }` ] );
			own.set( item.property, [ ...( own.get( item.property ) || [] ), `${ item.duration_ms }|${ item.easing }` ] );
		}
		timings.set( x.draftId, own );
		transitioned.set( compOf( x ), set );
		timings.set( compOf( x ), byProp );
	}
	// The smoothing a written property gets from the draft's CSS: its duration and easing when every transition of that
	// property in the component agrees; { duration_ms, easing } as one value, or "400 (opacity) / 500 (scale)" for several.
	const smoothing = ( comp, props, tpls = [] ) => {
		// On a known template element its own transitions decide; otherwise a property every transition of the component agrees on.
		const of = ( q ) => tpls.length ? tpls.flatMap( ( n ) => timings.get( `${ comp }:${ n }` )?.get( q ) || [] ) : timings.get( comp )?.get( q ) || [];
		const rows = props.map( ( q ) => [ q.property, [ ...new Set( of( q.property ) ) ] ] ).filter( ( [ , v ] ) => 1 === v.length );
		if ( ! rows.length ) {
			return null;
		}
		const pick = ( i ) => {
			const vals = rows.map( ( [ q, v ] ) => [ q, v[ 0 ].split( '|' )[ i ] ] );
			const all = [ ...new Set( vals.map( ( [ , v ] ) => v ) ) ];
			return 1 === all.length ? ( 0 === i ? Number( all[ 0 ] ) : all[ 0 ] ) : vals.map( ( [ q, v ] ) => `${ v } (${ q })` ).join( ' / ' );
		};
		return { duration_ms: pick( 0 ), easing: pick( 1 ) };
	};
	// On a known template element only its own transitions count; with none known, the component's.
	const smoothed = ( rm, comp, props, tpls = [] ) => {
		const covers = ( q ) => tpls.length ? tpls.some( ( n ) => timings.get( `${ comp }:${ n }` )?.has( q.property ) || timings.get( `${ comp }:${ n }` )?.has( 'all' ) )
			: transitioned.get( comp )?.has( q.property ) || transitioned.get( comp )?.has( 'all' );
		return 'unchanged' === rm.behaviour && zeroed && props.some( covers )
			? { behaviour: 'final-state', detail: 'still written; its CSS transition is forced to about zero by the reduced-motion rule' } : rm;
	};
	// A helper called from several triggers is one record per caller.
	const triggersOf = ( tr ) => [ { ...tr, others: undefined }, ...( tr.others || [] ) ];
	const statusOf = ( tr ) => ( false === tr.called ? 'dead-code' : 'active' );

	// A and L: one record per Web Animations call site.
	for ( const r of census.rows.filter( ( x ) => 'waapi' === x.kind ) ) {
		const comp = compOf( r );
		const { p, owner, file } = code( comp );
		const call = p && nodeAt( p, offsetOf( p, r.draftId ), /^CallExpression$/ );
		if ( ! call || 'animate' !== ( call.callee.property?.name ) ) {
			unresolved.push( { item: r.id, reason: 'the census row names no .animate() call in the parsed program' } );
			add( p?.file ? 'L' : 'A', fallback( owner, file, r, 'waapi' ), [ r ] );
			continue;
		}
		const fn = functionName( p, call );
		const owners = p.file ? census.rows.filter( ( x ) => 'helmet-script' === x.kind && x.detail.src && x.detail.src.endsWith( comp ) ).map( ( x ) => x.draftId.split( ':' ).pop() ) : [];
		// A helper that forwards its parameters into the call is one record per call path, each with that call site's values.
		for ( const path of callPaths( p, call ) ) {
		const fx = waapiEffect( p, call, path );
		const calls = [ ...path.values() ];
		const outer = calls[ calls.length - 1 ] ?? call;
		const tr = triggerOf( model, comp, outer );
		// A part of content the code injects (an id inside a fetched SVG or a custom element's own content) is the stamped
		// holder plus the part's id (lib/intake-inventory-part.mjs::partTarget): one record per component that stamps the holder.
		const part = partTarget( model, comp, call.callee.object );
		const targets = part ? part.byComp.map( ( h ) => ( { ...part, tpl: h.tpl, comp: h.comp } ) )
			: [ p.file ? { tpl: [], selector: textOf( p, call.callee.object ), rule: `inside ${ comp }: ${ textOf( p, call.callee.object ) }` } : animatedTarget( model, comp, call, path ) ];
		const chain = calls.map( ( c ) => `${ functionName( p, c ) } (line ${ lineOf( c ) }): ${ textOf( p, c ) }` );
		// The guard nearest the path's own trigger names it: the outermost call first, the effect's own call last.
		const rm = [ ...calls.slice().reverse(), call ].map( ( c ) => reducedMotionOf( p, c ) );
		for ( const t of targets ) {
		for ( const trg of triggersOf( tr ) ) {
		const notes = [ chain.length ? `called from ${ chain.join( '; from ' ) }` : null, null != trg.delay ? `started after setTimeout ${ trg.delay }` : null ].filter( Boolean ).join( '; ' );
		add( p.file ? 'L' : 'A', {
			name: `Web Animation in ${ fn }${ calls.length ? ` from ${ functionName( p, outer ) }` : '' } on ${ t.selector }${ part?.byComp.length > 1 ? ` in ${ t.comp }` : '' }`, mechanism: 'waapi',
			element: element( comp, part ? t.comp : owner, p.file && ! part ? { ...t, near: owners } : t, `animated element: ${ t.selector }` ),
			source: { file, function: fn, ref: /^ref /.test( t.selector ) ? t.selector.slice( 4 ) : null, line: lineOf( call ), code: textOf( p, call ), ...timerField( p, trg ) },
			trigger: triggerField( trg ), properties: fx.properties, duration_ms: fx.timing.duration, delay_ms: fx.timing.delay ?? 0, stagger: null,
			easing: fx.timing.easing, iterations: fx.timing.iterations, direction: fx.timing.direction, fill: fx.timing.fill,
			reduced_motion: rm.find( ( x ) => 'skip' === x.behaviour ) ?? rm[ 0 ], status: statusOf( trg ), trace: traceOf( [ r ] ),
			...( notes ? { notes } : {} ),
		}, [ r ], { comp: part ? t.comp : comp, tpl: t.tpl.map( ( n ) => `${ t.comp }:${ n }` ), via: trg.via.map( ( o ) => `${ comp }@${ o }` ), members: trg.members.map( ( m ) => `${ comp }:${ m }` ), trigger: trg } );
		}
		}
		}
	}

	// J: one record per JS writer site; a census transition or keyframes row inside a writer folds into it.
	const sites = [];
	const codeMotion = census.rows.filter( ( r ) => isCode( r ) && [ 'transition', 'keyframes' ].includes( r.kind ) );
	const folded = new Set();
	for ( const [ comp, p ] of model.progs ) {
		const { owner, file } = code( comp );
		for ( const w of writerSites( p ) ) {
			const tr = triggerOf( model, comp, w.node );
			const t = ! w.target ? { tpl: [], selector: 'window', rule: 'the window scroll position' } : p.file ? { tpl: [], selector: textOf( p, w.target ), rule: `inside ${ comp }` } : targetOf( model, comp, w.target );
			const inside = codeMotion.filter( ( r ) => compOf( r ) === comp && ( ( o ) => w.node.start <= o && o < w.node.end )( offsetOf( p, r.draftId ) ) );
			inside.forEach( ( r ) => folded.add( r.id ) );
			const fn = functionName( p, w.node );
			// A writer inside a tween states its own timing (duration, curve, per-item delay); a stylesheet transition of the same
			// property does not time a value the code writes frame by frame.
			const tween = tweenOf( p, w.node );
			const recs = triggersOf( tr ).map( ( trg ) => add( 'J', {
				name: `${ w.mechanism } in ${ fn } on ${ t.selector }`, mechanism: w.mechanism,
				element: element( comp, owner, t, `written element: ${ t.selector }` ),
				source: { file, function: fn, ref: /^ref /.test( t.selector ) ? t.selector.slice( 4 ) : null, line: lineOf( w.node ), code: textOf( p, w.node ) },
				trigger: triggerField( trg ), properties: w.properties.map( ( x ) => ( { property: x.property, from: null, to: x.to ?? null, ...( x.formula ? { formula: x.formula } : {} ), ...( x.expanded ? { expanded: x.expanded } : {} ) } ) ),
				duration_ms: tween ? tween.duration_ms : smoothing( comp, w.properties, t.tpl )?.duration_ms ?? 0, delay_ms: tween?.delay_ms ?? ( 'number' === typeof trg.delay ? trg.delay : 0 ), stagger: tween?.stagger ?? null, easing: tween ? tween.easing ?? tween.easing_expr : smoothing( comp, w.properties, t.tpl )?.easing ?? null, iterations: 'interval' === trg.type || 'loop' === trg.type ? 'infinite' : 1,
				direction: null, fill: null, reduced_motion: smoothed( reducedMotionOf( p, w.node ), comp, w.properties, t.tpl ), status: statusOf( trg ),
				trace: { observed: 'not-instrumented', note: 'the census does not trace style writes; timer and frame writers are sampled (inventory.samples)' },
			}, inside, { comp, tpl: t.tpl.map( ( n ) => `${ t.comp }:${ n }` ), via: trg.via.map( ( o ) => `${ comp }@${ o }` ), members: trg.members.map( ( m ) => `${ comp }:${ m }` ), trigger: trg } ) );
			const rec = recs[ 0 ];
			sites.push( { key: `${ comp }:js:${ lineOf( w.node ) }:${ w.node.loc.start.column }`, comp, rec } );
		}
	}

	// Template and stylesheet records, then code-built transition and animation strings no writer holds.
	const { rmRecords, defs } = templateRecords( census, add );
	// An `animation: {{ key }}` hole carries the animation strings the code builds for that renderVals key: the template
	// record that could only name the hole takes the first, and each further string is a record of its own, with the widths
	// the code's conditions apply it at.
	for ( const r of census.rows.filter( ( x ) => 'keyframes' === x.kind && /^-?(?:webkit-)?animation$/.test( x.detail?.property ?? '' ) && /^\s*\{\{\s*[\w.]+\s*\}\}\s*$/.test( String( x.detail.value ) ) ) ) {
		const key = /\{\{\s*([\w.]+)\s*\}\}/.exec( r.detail.value )[ 1 ];
		const built = holeValues( code( r.component ).p, key ).map( ( v ) => ( { ...v, a: parseAnimation( v.text )[ 0 ] } ) );
		const values = built.filter( ( v ) => v.a?.name && 'none' !== v.a.name );
		const holder = ( covers.get( r.id ) || [] ).find( ( k ) => 'K' === k._prefix );
		if ( ! holder ) {
			continue;
		}
		if ( built.length && ! values.length ) {
			Object.assign( holder, { status: 'no-op', notes: `every string the code builds for {{ ${ key } }} is animation: none` } );
		}
		values.forEach( ( v, i ) => {
			const rec = 0 === i ? holder : animationRecord( add, r, holder.element, holder.source, { tpl: metaOf.get( holder ).tpl } );
			const bp = v.widths && v.widths.length && v.widths.length < WIDTHS.length ? v.widths.map( ( w ) => WIDTH_NAMES[ w ] ) : null;
			Object.assign( rec, {
				name: `CSS animation ${ v.a.name } on ${ holder.element.description }`, duration_ms: v.a.duration_ms, delay_ms: v.a.delay_ms, easing: v.a.easing, iterations: v.a.iterations,
				direction: v.a.direction, fill: v.a.fill, status: 'active', ...( bp ? { breakpoints: bp } : {} ),
				notes: `the value of {{ ${ key } }} is built in code as "${ v.text }"${ bp ? `, which applies at ${ bp.join( ', ' ) }` : '' }`,
			} );
			rec.properties = [ { property: 'animation-name', from: null, to: v.a.name } ];
			metaOf.get( rec ).names = [ v.a.name ];
		} );
	}
	for ( const raw of codeMotion.filter( ( x ) => ! folded.has( x.id ) ) ) {
		const r = { ...raw, detail: { ...raw.detail, property: raw.detail.property?.replace( /[A-Z]/g, ( c ) => `-${ c.toLowerCase() }` ), value: String( raw.detail.value ?? '' ).replace( /^(['"`])([\s\S]*)\1$/, '$2' ) } };
		const comp = compOf( r );
		const { p, owner, file } = code( comp );
		const node = nodeAt( p, offsetOf( p, r.draftId ), /./ ) || p.nodes[ 0 ];
		const tr = triggerOf( model, comp, node );
		const hosts = holeHosts( model.rowsByComp.get( comp ) || [], tr.holes || [] );
		const element = { dc: owner, template_tpl_id: null, ...( hosts.length ? { nearest_tpl_id: 1 === hosts.length ? hosts[ 0 ] : hosts } : {} ), selector: 'a style value built in code', selection_rule: `bound or inserted by ${ functionName( p, node ) }`, description: `code-built ${ r.detail.property ?? 'stylesheet' } string` };
		const source = { file, function: functionName( p, node ), ref: null, line: Number( r.draftId.split( ':js:' )[ 1 ].split( ':' )[ 0 ] ), code: `${ r.detail.property ? `${ r.detail.property }: ` : '' }${ r.detail.value }` };
		const meta = { comp, via: tr.via.map( ( o ) => `${ comp }@${ o }` ), members: tr.members.map( ( m ) => `${ comp }:${ m }` ), trigger: tr };
		if ( 'keyframes' === r.kind && ! r.detail.property ) {
			defs.push( { comp: owner, rows: [ r ], source: () => source, code: true } );
		} else if ( 'keyframes' === r.kind ) {
			const k = animationRecord( add, r, element, source, { trigger: { type: tr.type, detail: tr.detail }, status: statusOf( tr ) } );
			// A string the runtime pass saw executing at some tested widths only (Mama's trust bar builds its marquee below 768)
			// runs only there.
			const seen = WIDTHS.filter( ( w ) => ( r.widths || [] ).includes( w ) );
			seen.length && seen.length < WIDTHS.length && ( k.breakpoints = seen.map( ( w ) => WIDTH_NAMES[ w ] ) );
		} else {
			const items = 'transition' === r.detail.property ? parseTransition( r.detail.value ) : [ { property: r.detail.property, duration_ms: null, delay_ms: null, easing: null, raw: r.detail.value } ];
			add( 'TR', {
				name: `Code-built transition in ${ source.function }`, mechanism: 'css-transition', element, source, trigger: triggerField( tr ),
				properties: items.map( ( x ) => ( { property: x.property, from: null, to: null, duration_ms: x.duration_ms, delay_ms: x.delay_ms, easing: x.easing, ...( x.raw ? { formula: x.raw } : {} ) } ) ),
				duration_ms: 'per property', delay_ms: 'per property', stagger: null, easing: 'per property', iterations: 1, direction: null, fill: null,
				reduced_motion: reducedMotionOf( p, node ), status: statusOf( tr ), trace: traceOf( [ r ] ),
			}, [ r ], meta );
		}
	}

	// An @keyframes rule maps to the K records naming it; one nothing names is its own dead-code record.
	const named = list.filter( ( x ) => 'K' === x._prefix );
	for ( const d of defs ) {
		const r = d.rows[ 0 ];
		const name = r.detail.name ?? /@keyframes\s+([\w-]+)/.exec( r.detail.value || '' )?.[ 1 ] ?? null;
		const users = named.filter( ( k ) => metaOf.get( k ).names?.includes( name ) );
		const animated = keyframeProperties( r.detail.stops );
		if ( users.length ) {
			users.forEach( ( k ) => {
				add.map( k, [ r ] );
				k.properties = [ k.properties[ 0 ], ...animated ];
			} );
		} else {
			const element = { dc: d.comp, template_tpl_id: null, selector: `@keyframes ${ name }`, description: `keyframes ${ name }` };
			animationRecord( add, { ...r, detail: { property: 'animation-name', value: name ?? 'unnamed' } }, element, d.source( `@keyframes ${ name }` ), { status: 'dead-code' } );
			add.map( list[ list.length - 1 ], [ r ] );
			list[ list.length - 1 ].notes = `no animation declaration names @keyframes ${ name }`;
			list[ list.length - 1 ].properties.push( ...animated );
		}
	}

	// A run of sibling elements the draft staggers by their own delays is one list record (lib/intake-inventory-stagger.mjs).
	mergeStaggered( { list, covers, metaOf: ( x ) => metaOf.get( x ), elementsOf: ( comp ) => census.sources.find( ( s ) => s.component === comp )?.stamped.elements || [] } );

	// IDs per prefix in build order, then the fields that need them.
	const next = {};
	for ( const rec of list ) {
		next[ rec._prefix ] = ( next[ rec._prefix ] || 0 ) + 1;
		rec.id = pad( rec._prefix, next[ rec._prefix ] );
	}
	applyReducedMotion( list, rmRecords, ( x ) => metaOf.get( x ) );
	const ids = new Map( [ ...covers ].map( ( [ k, recs ] ) => [ k, [ ...new Set( recs.map( ( x ) => x.id ) ) ] ] ) );
	const meta = new Map( list.map( ( x ) => [ x.id, { prefix: x._prefix, ...metaOf.get( x ) } ] ) );
	const records = list.map( ( { _prefix, ...rec } ) => ( void _prefix, order( rec ) ) );
	const counts = {};
	for ( const [ cat, pick ] of Object.entries( CATEGORIES ) ) {
		const rows = census.rows.filter( pick );
		counts[ cat ] = countOf( rows.map( ( r ) => [ compOf( r ), ids.get( r.id ) || [] ] ) );
	}
	counts.js_style_writers = countOf( sites.map( ( s ) => [ s.comp, [ s.rec.id ] ] ) );
	return { records, census: ids, sites: sites.map( ( s ) => ( { key: s.key, comp: s.comp, recordId: s.rec.id } ) ), counts, unresolved, meta };
}

// The animated properties of an @keyframes rule's stops (census detail `stops`: [ { key, decls: [[property, value]] } ]):
// one { property, from, to } per CSS property in order of first appearance, from the property's first and last stop;
// a property with more than two stops also carries `keyframes`: [ { offset (0 to 1), value } ] in offset order. `from`
// and `to` are offsets 0 and 1, a percentage is percent / 100, and a comma list (`0%, 100%`) gives every offset the
// block. A stop that sets the property twice at one offset keeps the later value. A property with a single stop is
// `from` at offset 0 and `to` at offset 1 (the other end is the element's own value, so null); a single stop between
// them keeps `keyframes` so the offset is not lost. `animation-*` declarations inside a stop are not animated values.
export function keyframeProperties( stops = [] ) {
	const offsetOf = ( key ) => ( 'from' === key ? 0 : 'to' === key ? 1 : parseFloat( key ) / 100 );
	const by = new Map();
	for ( const stop of stops ) {
		const offsets = String( stop.key ).split( ',' ).map( ( k ) => k.trim().toLowerCase() ).filter( Boolean ).map( offsetOf ).filter( Number.isFinite );
		for ( const [ property, value ] of stop.decls ) {
			if ( /^-?(?:webkit-)?animation/.test( property ) ) {
				continue;
			}
			const seen = by.get( property ) || new Map();
			offsets.forEach( ( o ) => seen.set( Math.round( o * 10000 ) / 10000, value ) );
			by.set( property, seen );
		}
	}
	return [ ...by ].filter( ( [ , seen ] ) => seen.size ).map( ( [ property, seen ] ) => {
		const frames = [ ...seen ].sort( ( a, b ) => a[ 0 ] - b[ 0 ] ).map( ( [ offset, value ] ) => ( { offset, value } ) );
		if ( 1 === frames.length ) {
			const [ f ] = frames;
			return { property, from: 0 === f.offset ? f.value : null, to: 1 === f.offset ? f.value : null, ...( 0 === f.offset || 1 === f.offset ? {} : { keyframes: frames } ) };
		}
		return { property, from: frames[ 0 ].value, to: frames[ frames.length - 1 ].value, ...( frames.length > 2 ? { keyframes: frames } : {} ) };
	} );
}

// A count object of the master schema from [component, record IDs] per occurrence.
function countOf( pairs ) {
	const by = {};
	pairs.forEach( ( [ c ] ) => ( by[ c ] = ( by[ c ] || 0 ) + 1 ) );
	return { by_dc: by, total: pairs.length, record_ids: [ ...new Set( pairs.flatMap( ( [ , ids ] ) => ids ) ) ] };
}

const ORDER = [ 'id', 'name', 'group', 'mechanism', 'element', 'source', 'trigger', 'properties', 'duration_ms', 'delay_ms', 'stagger', 'easing', 'iterations', 'direction', 'fill', 'reduced_motion', 'breakpoints', 'routes', 'status', 'trace', 'notes' ];
const order = ( rec ) => Object.fromEntries( ORDER.filter( ( k ) => k in rec ).map( ( k ) => [ k, rec[ k ] ] ) );

// A record for a census row the parsed program could not place.
function fallback( owner, file, r, mechanism ) {
	return {
		name: `Unplaced ${ r.kind } ${ r.draftId }`, mechanism, element: { dc: owner, template_tpl_id: null, selector: r.detail.target ?? r.draftId, description: 'not placed in the parsed program' },
		source: { file, function: 'unknown', ref: null, line: Number( r.draftId.split( ':js:' )[ 1 ]?.split( ':' )[ 0 ] ) || null }, trigger: { type: 'state', detail: 'unknown' },
		properties: [ { property: 'unknown', from: null, to: null } ], duration_ms: null, delay_ms: null, stagger: null, easing: null, iterations: 1, direction: null, fill: null,
		reduced_motion: { behaviour: 'unchanged', detail: 'not read' }, status: 'active', trace: traceOf( [ r ] ),
	};
}
