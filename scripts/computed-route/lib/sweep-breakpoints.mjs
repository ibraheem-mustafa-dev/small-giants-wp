// The breakpoint half of the group sweep (tools/sweep-matrix.mjs, Spec 48 FR-48-45): every width at which the draft's layout changes,
// whether it lines up with SGS's device switch points, how the route handled it, and whether the clone changes at the same width.
// This REPORTS and VERIFIES; it changes no breakpoint handling (lib/fill-width-gate.mjs does that: an exact setting, a snap with its
// ledger entry, the tier flags, or a scoped @media rule).
// A flip is the first whole pixel at which a condition has changed: `w < 768` holds up to 767 and fails from 768, so it flips at 768;
// `w <= 767` and `w >= 768` and `max-width: 767.98px` flip there too.
import { SGS_TIERS } from './sgs-breakpoints.mjs';
import { templateKey, templateKeyOf } from './fact-key.mjs';

// The first whole pixel at which `width <operator> value` changes (null for an operator that is not a width comparison).
export function flipWidth( operator, value ) {
	const n = Number( value );
	if ( ! Number.isFinite( n ) ) {
		return null;
	}
	switch ( operator ) {
		case '<':
		case '>=':
			return Math.ceil( n );
		case '<=':
		case '>':
			return Math.floor( n ) + 1;
		default:
			return null;
	}
}

// How a flip stands against SGS's device switch points: { aligned (on one), tier (the nearest), distance (px, signed: flip - tier) }.
export function alignment( flip, tiers = SGS_TIERS ) {
	const tier = [ ...tiers ].sort( ( a, b ) => Math.abs( flip - a ) - Math.abs( flip - b ) )[ 0 ];
	return { aligned: flip === tier, tier, distance: flip - tier };
}

// The leaves { w, n } of a width condition (lib/read-logic-conditions.mjs::widthConditions: { w, n } | { all } | { any } | { bp, is, when }).
export function conditionLeaves( c ) {
	if ( ! c || 'object' !== typeof c ) {
		return [];
	}
	if ( c.all || c.any ) {
		return ( c.all || c.any ).flatMap( conditionLeaves );
	}
	if ( undefined !== c.bp ) {
		return conditionLeaves( c.when );
	}
	return c.w && null != c.n ? [ { w: c.w, n: c.n } ] : [];
}

// The draft's flips, one row per distinct width: { flip, range: [ lo, hi ] (the flip lies in (lo, hi]; an exact read has lo = flip - 1),
// sources: [ { kind: 'js' | 'sweep' | 'sc-if', where, detail, basis? } ] }, ascending.
//   intake:  intake.json `breakpoints` ([ { draft, basis, thresholds: [ { value, operator, variable, location } ] } ]) limited to `drafts` (file names; null: all)
//   steps:   the Fill run's breakpoints.json ([ { node, slot, prop, between: [ lo, hi ], at, boundary, onBoundary } ])
//   facts:   intake/facts.json `elements` (template key -> { logic: { width } }) limited to `scIfKeys` (template keys; null: all)
export function draftFlips( { intake = [], drafts = null, steps = [], facts = null, scIfKeys = null } ) {
	const rows = new Map();
	const add = ( flip, range, source ) => {
		const key = `${ flip }|${ range[ 0 ] }`;
		const row = rows.get( key ) ?? rows.set( key, { flip, range, sources: [] } ).get( key );
		row.sources.push( source );
	};
	for ( const d of intake ) {
		if ( drafts && ! drafts.includes( d.draft ) ) {
			continue;
		}
		for ( const t of d.thresholds || [] ) {
			const flip = flipWidth( t.operator, t.value );
			null !== flip && add( flip, [ flip - 1, flip ], { kind: 'js', where: t.location, detail: t.expression ?? `${ t.variable } ${ t.operator } ${ t.value }`, basis: d.basis ?? null } );
		}
	}
	for ( const s of steps ) {
		add( s.at, s.between ?? [ s.at - 1, s.at ], { kind: 'sweep', where: `${ s.node }${ s.slot ? ` ${ s.slot }` : '' }`, detail: `${ s.prop }: ${ s.from } -> ${ s.to }` } );
	}
	for ( const [ key, e ] of Object.entries( facts || {} ) ) {
		if ( scIfKeys && ! scIfKeys.has( key ) ) {
			continue;
		}
		for ( const leaf of conditionLeaves( e?.logic?.width ) ) {
			const flip = flipWidth( leaf.w, leaf.n );
			null !== flip && add( flip, [ flip - 1, flip ], { kind: 'sc-if', where: key, detail: `width ${ leaf.w } ${ leaf.n }` } );
		}
	}
	// A sweep interval holding an exact flip is that flip: the exact row stands, the interval's sources join it.
	const list = [ ...rows.values() ];
	const exact = list.filter( ( r ) => r.range[ 1 ] - r.range[ 0 ] <= 1 );
	const merged = list.filter( ( r ) => r.range[ 1 ] - r.range[ 0 ] > 1 && ! exact.some( ( e ) => e.flip > r.range[ 0 ] && e.flip <= r.range[ 1 ] ) );
	for ( const r of list.filter( ( x ) => x.range[ 1 ] - x.range[ 0 ] > 1 && ! merged.includes( x ) ) ) {
		exact.find( ( e ) => e.flip > r.range[ 0 ] && e.flip <= r.range[ 1 ] ).sources.push( ...r.sources );
	}
	return [ ...exact, ...merged ].sort( ( a, b ) => a.flip - b.flip || a.range[ 0 ] - b.range[ 0 ] ).map( ( r ) => ( { ...r, ...alignment( r.flip ) } ) );
}

// The widths of a scoped `@media` rule's conditions (`(min-width: 768px)`, `(max-width: 1023.98px)`): the flips they make.
export function mediaFlips( css ) {
	const out = [];
	for ( const m of String( css || '' ).matchAll( /\(\s*(min|max)-width\s*:\s*([\d.]+)px\s*\)/g ) ) {
		out.push( flipWidth( 'min' === m[ 1 ] ? '>=' : '<=', m[ 2 ] ) );
	}
	return out.filter( ( x ) => null !== x );
}

// The attributes whose write is a tier flag, and the one a scoped rule is written to.
const HIDE_FLAGS = [ 'sgsHideOnMobile', 'sgsHideOnTablet', 'sgsHideOnDesktop' ];
const CUSTOM_CSS = 'sgsCustomCss';

// How the route handled each flip, from the Fill run's writes (fill-report.json `writes`) and the divergence entries (qa/divergences.json),
// one answer per flip row: { how: 'exact-setting' | 'snap' | 'scoped-media' | 'tier-flags' | 'device-tier' | 'not-handled', evidence }.
// A row whose range holds a handler's flip is handled by it. `surface` limits the divergence entries to its scope.
export function handledBy( row, { writes = [], divergences = [], surface, tiers = SGS_TIERS } ) {
	const inRange = ( f ) => null !== f && f > row.range[ 0 ] && f <= row.range[ 1 ];
	const gate = writes.filter( ( w ) => 'width-gate' === w.how || 'burger-trigger' === w.how );
	const exact = gate.find( ( w ) => ! HIDE_FLAGS.includes( w.attr ) && CUSTOM_CSS !== w.attr && 'sgsCustomCssNote' !== w.attr && /^\d+(?:\.\d+)?(?:px)?$/.test( String( w.after ) ) && ( inRange( Number.parseFloat( w.after ) ) || inRange( Number.parseFloat( w.after ) + 1 ) ) );
	if ( exact ) {
		return { how: 'exact-setting', evidence: `${ exact.node } ${ exact.block } ${ exact.attr } = ${ exact.after }` };
	}
	const snap = divergences.find( ( d ) => 'breakpoint' === d.property && ( ! d.scope || d.scope === surface ) && d.snap && ( inRange( d.snap.draft ) || inRange( d.snap.draft + 1 ) ) );
	if ( snap ) {
		return { how: 'snap', evidence: `${ snap.id }: ${ snap.snap.draft }px to the ${ snap.snap.tier }px tier (${ snap.snap.distance }px)` };
	}
	const css = writes.filter( ( w ) => CUSTOM_CSS === w.attr && mediaFlips( w.after ).some( inRange ) );
	if ( css.length ) {
		return { how: 'scoped-media', evidence: `${ css.length } scoped rule${ 1 === css.length ? '' : 's' } on ${ [ ...new Set( css.map( ( w ) => `${ w.node } ${ w.block }` ) ) ].slice( 0, 3 ).join( ', ' ) }` };
	}
	if ( tiers.includes( row.flip ) ) {
		const flags = writes.filter( ( w ) => HIDE_FLAGS.includes( w.attr ) );
		return flags.length ? { how: 'tier-flags', evidence: `${ flags.length } conditional-visibility flag writes; the flip is the ${ row.flip }px tier` } : { how: 'device-tier', evidence: `the flip is the ${ row.flip }px device tier: the blocks' own per-tier settings change there` };
	}
	return { how: 'not-handled', evidence: `no exact setting, snap entry, scoped rule or tier flag names ${ row.flip }px` };
}

// The widths a flip row is read at: the last width before the switch and the first after (one pixel either side of an exact flip; the two edges of the
// sweep's 16 px interval for a value step the sweep only bracketed).
export const flipReadWidths = ( rows, { min = 320, max = 1920 } = {} ) => [ ...new Set( rows.flatMap( ( r ) => r.range ) ) ].filter( ( w ) => w >= min && w <= max ).sort( ( a, b ) => a - b );

// The width at which a signature first differs from the one at `lo`, found to the pixel between two widths read at the edges of an interval the value
// sweep only bracketed (`lo` < `hi`, the signature at `hi` known to differ from `lo`'s): halve the interval, read the middle (`at( width )`, async, a signature
// string), keep the half that still holds the change. Returns the first whole pixel after the switch (`hi` when the two widths are adjacent), and the widths read.
export async function bisectFlip( { lo, hi, at, edge } ) {
	const read = [];
	let [ a, b ] = [ lo, hi ];
	while ( b - a > 1 ) {
		const mid = Math.floor( ( a + b ) / 2 );
		read.push( mid );
		( await at( mid ) ) === edge ? ( a = mid ) : ( b = mid );
	}
	return { flip: b, read };
}

// Whether each side's layout changed between two reads: the targets whose signature differs ( { draft: [ sig ], live: [ sig ] } at each width).
export function signatureFlips( before, after ) {
	const changed = ( a = [], b = [] ) => a.map( ( s, i ) => ( s !== b[ i ] ? i : -1 ) ).filter( ( i ) => i >= 0 );
	return { draft: changed( before.draft, after.draft ), live: changed( before.live, after.live ) };
}

// The verdict of one flip on one surface from its signature at flip - 1 and at flip: 'match' (both sides change, and at least one target changes on both),
// 'partial' (both change, no target in common), 'clone-misses' (the draft changes, the clone does not), 'clone-extra' (the clone changes, the draft does not)
// or 'no-layout-change' (neither side changes: a flip with no effect on this surface at this width). null with a reason when a read is missing.
export function flipVerdict( before, after ) {
	if ( ! before?.draft || ! after?.draft ) {
		return { verdict: null, reason: 'the surface was not read at both widths of the flip' };
	}
	const f = signatureFlips( before, after );
	const common = f.draft.filter( ( i ) => f.live.includes( i ) );
	const verdict = f.draft.length && f.live.length ? ( common.length ? 'match' : 'partial' ) : f.draft.length ? 'clone-misses' : f.live.length ? 'clone-extra' : 'no-layout-change';
	return { verdict, draftChanged: f.draft.length, liveChanged: f.live.length, common: common.length };
}

// The template keys of the sc-ifs that enclose a surface's drawn elements: the surface inventory's elements' `membership` entries of kind sc-if.
export function surfaceScIfKeys( inventory, rootComponent = null ) {
	const out = new Set();
	for ( const e of inventory?.elements || [] ) {
		const own = templateKeyOf( e.key, rootComponent );
		const dc = own ? own.slice( 0, own.lastIndexOf( '/' ) ) : null;
		for ( const m of e.membership || [] ) {
			'sc-if' === m.kind && dc && out.add( templateKey( { dc, tpl: m.tpl } ) );
		}
	}
	return out;
}
