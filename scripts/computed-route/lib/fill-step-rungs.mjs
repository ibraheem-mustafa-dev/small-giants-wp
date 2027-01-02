// A step between the read widths that the written setting cannot hold (Spec 48 FR-48-50, FR-48-8) for Fill. A setting written
// per device holds the value read at 375, 768 and 1440 for the tier around it, so a draft value that changes between two read
// widths (a nav item's padding `w < 1200 ? 10px : 15px`: 10px from 1024 to 1199, the desktop tier read 15px) is wrong across
// the stretch the tier read does not represent. The 16px sweep (lib/fill-read.mjs, `reads.sweep`) records every width's value;
// this pass compares each written property's sweep with the tier read it was written from and, for every stretch where they
// disagree next to a real step (lib/fill-values.mjs::breakpointSteps; a fluid ramp is not a step; a property whose written value is the
// draft's own fluid expression, `isFluidWrite`, has no stretch to cover), adds a scoped `@media` rule
// on the instance at the draft's threshold, snapped to a tier within 5% (a `breakpoint-snap` ledger entry), through the same
// Additional CSS writer as lib/fill-width-ladder.mjs. Any property, block and setting: only the writes and the sweep decide.
// Each rule also returns a gaps row naming the native control it could become (Spec 48 FR-48-86: a custom-CSS write
// carries one). Returns { writes, notes, ledger, gaps }.
import { setAttr } from './tree.mjs';
import { breakpointSteps } from './fill-values.mjs';
import { mediaRule, scopedCssPuts, snapThreshold, snapEntry, TIER_RANGES } from './fill-width-gate.mjs';
import { rowTarget } from './fill-regap.mjs';
import { onRootClass, scopedSelector } from './fill-scoped-selector.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';
import { safeSlot, SAFE_VALUE } from './fill-width-ladder.mjs';
import { autoTrackRanges } from './fill-auto-tracks.mjs';
import { declaredTracks, statedTrackList, tierValueAt, tracksSetting } from './normalise.mjs';
import { ruleSlot } from './menu-item-box.mjs';
import { blockSchema } from './resolve.mjs';
import { hasBand } from './fill-gutter.mjs';
import { needsArgument } from './needs-argument.mjs';
import { isAbsent } from './fill-read-alternates.mjs';
import { PRESENT } from './fill-read.mjs';

// The layout properties a block built on the shared container wrapper paints on its content band, not its root, when it draws one.
const BAND_PROPS = /^(?:grid-template-(?:columns|rows)|(?:row-|column-)?gap|flex-(?:direction|wrap)|justify-(?:content|items)|align-(?:items|content))$/;
const BAND_SLOT = '> .sgs-container__inner';

// Where this block instance paints a root layout property: its content band when it lays its items out (`layout`) and draws
// a band (lib/fill-gutter.mjs::hasBand: a content width other than `full`, or a padding), else the root.
function paintSlot( db, name, attributes, slot, prop ) {
	const schema = blockSchema( name );
	const laidOut = [ 'grid', 'flex', 'stack' ].includes( attributes?.layout ?? schema?.layout?.default );
	return '' === slot && BAND_PROPS.test( prop ) && laidOut && hasBand( db, { attributes }, name ) ? BAND_SLOT : slot;
}

// A property's sweep with no value at the widths the draft does not show the element: what a hidden element reads (a gap of 0 below
// the width that shows a link) is no step of the design, and the show/hide rule alone speaks for those widths.
function shownSeries( byProp, prop ) {
	const series = byProp?.[ prop ];
	const at = ( name ) => new Map( ( byProp?.[ name ] ?? [] ).map( ( x ) => [ x.width, x.value ] ) );
	const [ present, display ] = [ at( PRESENT ), at( 'display' ) ];
	return series?.map( ( x ) => ( isAbsent( { missing: 'absent' === present.get( x.width ), styles: { display: display.get( x.width ) } } ) ? { ...x, value: undefined } : x ) );
}

// The writes whose value a read width stands for: a per-device or single value written from the tier reads, or a value per
// device where some devices hold the draft's own statement.
const READ_HOW = [ 'tiers', 'single', 'declared-device' ];
const TIER_READ = { mobile: 375, tablet: 768, desktop: 1440 };

// A value that is the draft's own fluid expression: repeat(auto-fill | auto-fit, ...), clamp(), min(), max(), calc() or a vw length.
// The browser works it out at every width, so it reproduces the draft's sweep where per-tier values cannot.
const FLUID = /^\s*(?:repeat\(\s*auto-(?:fill|fit)\b|(?:clamp|min|max|calc)\(|-?[\d.]+vw\s*$)/i;
const valuesOf = ( after ) => ( after && 'object' === typeof after ? Object.values( after ) : [ after ] ).filter( ( v ) => '' !== v && null !== v && undefined !== v );
// Whether every value a write holds (one value, or one per device) is a declared fluid expression.
export const isFluidWrite = ( after ) => valuesOf( after ).length > 0 && valuesOf( after ).every( ( v ) => 'string' === typeof v && FLUID.test( v ) );

// Whether every value a write holds is `auto` (a margin the draft leaves to the free space): the browser resolves it at every width
// as the draft's own rule does, so the px the draft's sweep reads between the tier widths are that rule's result, not steps to cover
// (a pinned box's `margin-top: auto` read 118px at 351px and 169px at 767px, and a px rule for them would undo the `auto`).
const leaves = ( v ) => ( v && 'object' === typeof v ? Object.values( v ).flatMap( leaves ) : [ v ] );
const held = ( v ) => '' !== v && null !== v && undefined !== v;
export function holdsAuto( after, prop = '' ) {
	// A margin setting holds every side in one object per device, so the write of one side (`margin-top`) is judged by that side's values.
	const side = /^margin-(top|right|bottom|left)$/.exec( prop )?.[ 1 ];
	const values = side && after && 'object' === typeof after ? Object.values( after ).map( ( tier ) => tier?.[ side ] ).filter( held ) : leaves( after ).filter( held );
	return values.length > 0 && values.every( ( v ) => 'auto' === v );
}

const tierOf = ( w ) => Object.keys( TIER_RANGES ).find( ( t ) => TIER_RANGES[ t ][ 0 ] <= w && w < TIER_RANGES[ t ][ 1 ] );
const px = ( v ) => ( /^-?[\d.]+px$/.test( String( v ) ) ? parseFloat( v ) : null );
const sameValue = ( a, b ) => ( null !== px( a ) && null !== px( b ) ? Math.abs( px( a ) - px( b ) ) <= PX_TOL : String( a ) === String( b ) );
const rangeText = ( [ lo, hi ] ) => ( 0 === lo && Infinity === hi ? 'every width' : Infinity === hi ? `${ lo }px and up` : `${ lo }-${ hi - 1 }px` );

// The stretches of a sweep series where the draft's value differs from the tier read that stands for it, each next to a step:
// [ { range: [lo, hi), value } ], one per run of widths of one value that no tier read stands for. `tierValue(tier)` is the read value of a tier.
export function stepStretches( prop, series, tierValue ) {
	const steps = new Set( breakpointSteps( prop, series ).map( ( s ) => s.at ) );
	const off = series.map( ( s ) => undefined !== s.value && undefined !== tierValue( tierOf( s.width ) ) && ! sameValue( s.value, tierValue( tierOf( s.width ) ) ) );
	const out = [];
	for ( let i = 0; i < series.length; i++ ) {
		if ( ! off[ i ] ) {
			continue;
		}
		let j = i;
		while ( j + 1 < series.length && off[ j + 1 ] && sameValue( series[ j + 1 ].value, series[ i ].value ) ) {
			j++;
		}
		const touches = steps.has( series[ i ].width ) || ( j + 1 < series.length && steps.has( series[ j + 1 ].width ) );
		touches && out.push( { range: [ 0 === i ? 0 : series[ i ].width, j + 1 < series.length ? series[ j + 1 ].width : Infinity ], value: series[ i ].value } );
		i = j;
	}
	return out;
}

// A grid's column list as its structure (the count and the proportions, `repeat(3, minmax(0, 1fr))`), so that widths showing
// the same columns at different px are one value; anything that is no list of px tracks stays as read.
const trackStructure = ( v ) => ( undefined === v ? v : tracksSetting( v ).value ?? v );

// The snap of each edge of one track stretch: a tier boundary takes the edge only where no sampled width between the two
// would get columns the draft does not show there.
function trackSnaps( s, series, tierValue ) {
	return s.range.map( ( edge, i ) => {
		const snap = 0 === edge || Infinity === edge ? null : snapThreshold( edge );
		if ( ! snap ) {
			return null;
		}
		const [ lo, hi ] = [ Math.min( edge, snap.tier ), Math.max( edge, snap.tier ) ];
		const gains = 0 === i ? snap.tier < edge : snap.tier > edge;
		return series.every( ( x ) => x.width < lo || x.width >= hi || undefined === x.value || x.value === ( gains ? s.value : tierValue( tierOf( x.width ) ) ) ) ? snap : null;
	} );
}

// The devices each written property holds as the draft's own statement: a fluid value on that device, or a width in the
// text's own units (ch, em) beside a font size held so. The sweep on such a device is that statement's result, not a step.
const TEXT_UNIT = /^\s*-?[\d.]+(?:ch|em)\s*$/;
function heldDevices( writes ) {
	const found = ( test ) => writes.flatMap( ( w ) => {
		const tiers = Object.entries( tierValues( w ) );
		// A box holds every side per device: the write of one side is judged by that side's value.
		const side = /^(?:padding|margin)-(top|right|bottom|left)$/.exec( w.prop )?.[ 1 ];
		return tiers.map( ( [ tier, v ] ) => [ tier, side && v && 'object' === typeof v ? v[ side ] : v ] ).filter( ( [ , v ] ) => test( w, v ) ).map( ( [ tier ] ) => ( { key: `${ w.node }|${ w.slot ?? '' }|${ w.prop }`, part: `${ w.node }|${ w.slot ?? '' }`, tier } ) );
	} );
	const fluid = found( ( w, v ) => leaves( v ).filter( held ).length > 0 && leaves( v ).filter( held ).every( ( x ) => 'string' === typeof x && FLUID.test( x ) ) );
	const sized = new Set( fluid.filter( ( f ) => f.key.endsWith( '|font-size' ) ).map( ( f ) => `${ f.part }|${ f.tier }` ) );
	const relative = found( ( w, v ) => 'string' === typeof v && TEXT_UNIT.test( v ) ).filter( ( f ) => sized.has( `${ f.part }|${ f.tier }` ) );
	const out = new Map();
	for ( const { key, tier } of [ ...fluid, ...relative ] ) {
		out.set( key, ( out.get( key ) || new Set() ).add( tier ) );
	}
	return out;
}

// A stretch with the held devices' widths cut out of it.
const cutStretch = ( s, devices ) => [ ...( devices || [] ) ].reduce( ( parts, tier ) => {
	const [ a, b ] = TIER_RANGES[ tier ];
	return parts.flatMap( ( p ) => [ [ p.range[ 0 ], Math.min( p.range[ 1 ], a ) ], [ Math.max( p.range[ 0 ], b ), p.range[ 1 ] ] ].filter( ( [ lo, hi ] ) => lo < hi ).map( ( range ) => ( { ...p, range } ) ) );
}, [ s ] );

// A write's value per device: the object it holds by device, else the one device its setting's name says.
const tierValues = ( w ) => ( w.after && 'object' === typeof w.after && Object.keys( w.after ).some( ( k ) => k in TIER_RANGES ) ? w.after : { [ /Mobile$/.test( w.attr ) ? 'mobile' : /Tablet$/.test( w.attr ) ? 'tablet' : 'desktop' ]: w.after } );

// Whether the saved column list itself lays out the tracks read at this width: a list with a fixed or content-sized
// column keeps it as the shared column changes, so the proportions differ and nothing steps. An auto-fit list agrees
// with any count and is followed by autoTrackRanges.
const laidOutBySaved = ( saved, { width, value } ) => {
	const list = statedTrackList( tierValueAt( saved, width ) );
	return !! list && ! list.auto && !! declaredTracks( tierValueAt( saved, width ), value );
};

// The writes of a Fill run grouped by node, slot and property: [ { node, slot, prop, attrs (the settings written) } ].
function written( writes ) {
	const out = new Map();
	for ( const w of writes ) {
		if ( ! READ_HOW.includes( w.how ) || w.state || w.restores || ! w.prop || ! w.node ) {
			continue;
		}
		const key = `${ w.node }|${ w.slot ?? '' }|${ w.prop }`;
		const g = out.get( key ) || { node: w.node, slot: w.slot ?? '', prop: w.prop, attrs: [], saved: {}, fluid: true };
		g.attrs.includes( w.attr ) || g.attrs.push( w.attr );
		Object.assign( g.saved, tierValues( w ) );
		g.fluid = g.fluid && ( isFluidWrite( w.after ) || holdsAuto( w.after, w.prop ) );
		out.set( key, g );
	}
	return [ ...out.values() ];
}

// A slot with its position in a repeated set removed (`.bar > .item:nth-of-type(3) > .link` -> `.bar > .item > .link`): the
// selector of every sibling of the measured one.
const SIBLING_POS = /:nth-(?:of-type|child)\(\d+\)/g;
export const siblingSlot = ( slot ) => slot.replace( SIBLING_POS, '' );

// The measured elements of one setting that share a repeated set, as the rules each needs: when every measured sibling of a set shows the
// same stretches, the rule goes on the whole set (a per-device setting is one block-level attribute, so the unmeasured siblings
// carry the same draft value as the measured ones); a sibling that disagrees keeps its own rule and the set is not generalised.
function placeRules( members ) {
	const sig = ( m ) => JSON.stringify( m.stretches.map( ( x ) => [ x.snapped, x.value ] ) );
	const same = members.every( ( m ) => sig( m ) === sig( members[ 0 ] ) );
	const set = siblingSlot( members[ 0 ].g.slot );
	return same && members[ 0 ].stretches.length && set !== members[ 0 ].g.slot ? [ { ...members[ 0 ], slot: set, covers: members.length } ] : members.map( ( m ) => ( { ...m, slot: m.g.slot, covers: 0 } ) );
}

// held: more devices a property is already held on, by `node|slot|property` (a strip side the root holds).
export function stepRungWrites( { db = needsArgument( 'stepRungWrites', 'db' ), nodes, flat, refOf, reads, writes, held = new Map(), calFor = () => null, scope = '', entries = [], date = new Date().toISOString().slice( 0, 10 ) } ) {
	const out = { writes: [], notes: [], ledger: [], gaps: [] };
	const rules = new Map();
	const sets = new Map();
	const devices = heldDevices( writes );
	held.forEach( ( tiers, key ) => devices.set( key, new Set( [ ...( devices.get( key ) || [] ), ...tiers ] ) ) );
	for ( const g of written( writes ) ) {
		if ( g.fluid ) {
			continue;
		}
		const hit = rowTarget( { nodes, flat, refOf }, { node: g.node, slot: g.slot } );
		const series = hit ? shownSeries( reads.sweep?.[ hit.target.id ], g.prop ) : null;
		if ( ! series?.length || ! /^[a-z-]+$/.test( g.prop ) || ! safeSlot( g.slot ) ) {
			continue;
		}
		const tracks = 'grid-template-columns' === g.prop;
		const tierValue = ( tier ) => {
			const v = reads.widths?.[ TIER_READ[ tier ] ]?.[ hit.target.id ]?.styles?.[ g.prop ];
			return tracks ? trackStructure( v ) : v;
		};
		const sampled = tracks ? series.map( ( x ) => ( { ...x, value: undefined === x.value ? undefined : ( laidOutBySaved( g.saved, x ) && tierValue( tierOf( x.width ) ) ) || trackStructure( x.value ) } ) ) : series;
		// A grid the draft declares as an auto-fill or auto-fit track list is followed at every width by that list itself: one rule over
		// every width replaces the windows around the sweep's steps, which put each flip within 16px of the draft's. Where the draft
		// declares another list on another device, each list is one rule over that device's widths.
		const stepped = stepStretches( g.prop, sampled, tierValue );
		const auto = tracks && stepped.length ? autoTrackRanges( { reads, target: hit.target } ) : null;
		const stretches = ( auto && auto.every( ( a ) => SAFE_VALUE.test( a.list ) ) ? auto.map( ( a ) => ( { range: a.range, value: a.list, auto: true } ) ) : stepped ).flatMap( ( s ) => cutStretch( s, devices.get( `${ g.node }|${ g.slot }|${ g.prop }` ) ) ).filter( ( s ) => SAFE_VALUE.test( s.value ) && ! /url\(|expression|javascript|@import/i.test( s.value ) )
			.map( ( s ) => ( { ...s, snaps: s.auto ? [ null, null ] : tracks ? trackSnaps( s, sampled, tierValue ) : s.range.map( ( edge ) => ( 0 === edge || Infinity === edge ? null : snapThreshold( edge ) ) ) } ) )
			.map( ( s ) => ( { ...s, snapped: s.range.map( ( edge, i ) => ( s.snaps[ i ] ? s.snaps[ i ].tier : edge ) ) } ) );
		// The rule goes where the property paints (a menu item's box, not its link; a laid-out container's content band, not its
		// root), so items measured through different wrappers are one set.
		const slot = ruleSlot( paintSlot( db, hit.rec.name, flat[ hit.rec.index ]?.attributes, g.slot, g.prop ), g.prop );
		const key = `${ g.node }|${ siblingSlot( slot ) }|${ g.prop }`;
		sets.set( key, [ ...( sets.get( key ) || [] ), { g: { ...g, slot }, hit, stretches } ] );
	}
	for ( const members of sets.values() ) {
		for ( const m of placeRules( members ) ) {
			for ( const s of m.stretches ) {
				s.snaps.forEach( ( snap, i ) => {
					// A snap already in the ledger (a sibling property's stretch at the same edge) gives no entry.
					const e = snap && snapEntry( { scope, ref: m.g.node, snap: { draft: s.range[ i ], tier: snap.tier, distance: snap.distance }, entries: [ ...entries, ...out.ledger ], date } );
					e && out.ledger.push( e );
				} );
				// A stretch the snap to a tier absorbs entirely is the tier boundary's: nothing is left to write.
				if ( s.snapped[ 0 ] >= s.snapped[ 1 ] ) {
					continue;
				}
				const key = `${ m.g.node }|${ m.slot }|${ s.snapped.join( '-' ) }`;
				const rule = rules.get( key ) || { node: m.g.node, rec: m.hit.rec, slot: m.slot, range: s.snapped, decls: [], props: [], attrs: [], covers: m.covers };
				const decl = `${ m.g.prop }: ${ s.value };`;
				rule.decls.includes( decl ) || rule.decls.push( decl );
				rule.auto = rule.auto || !! s.auto;
				rule.props.includes( m.g.prop ) || rule.props.push( m.g.prop );
				m.g.attrs.forEach( ( a ) => rule.attrs.includes( a ) || rule.attrs.push( a ) );
				rules.set( key, rule );
			}
		}
	}
	const byNode = new Map();
	for ( const r of rules.values() ) {
		byNode.set( r.node, [ ...( byNode.get( r.node ) || [] ), r ] );
	}
	for ( const [ ref, list ] of byNode ) {
		const rec = list[ 0 ].rec;
		const node = flat[ rec.index ];
		const ruleCss = ( r ) => {
			const body = `${ onRootClass( scopedSelector( r.slot, '', { block: rec.name, cal: calFor( rec.name, rec ) } ), rec.name ) } { ${ r.decls.join( ' ' ) } }`;
			return 0 === r.range[ 0 ] && Infinity === r.range[ 1 ] ? body : mediaRule( r.range, body );
		};
		const css = list.map( ruleCss ).join( ' ' );
		const label = `Step ladder: ${ list.map( ( r ) => `${ r.slot || 'root' } ${ rangeText( r.range ) } ${ r.decls.join( ' ' ) }` ).join( ', ' ) }`;
		for ( const x of scopedCssPuts( node, { css, index: rec.index, why: 'step ladder', label } ) ) {
			const { before, after } = setAttr( node, { attr: x.attr, value: x.value } );
			out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop: x.prop, attr: x.attr, before, after, widths: [], how: 'width-gate' } );
		}
		out.gaps.push( ...list.map( ( r ) => gapRow( r, rec, ref, ruleCss( r ) ) ) );
		out.notes.push( `${ ref } ${ rec.name }: the draft changes ${ [ ...new Set( list.flatMap( ( r ) => r.decls.map( ( d ) => d.split( ':' )[ 0 ] ) ) ) ].join( ', ' ) } between the read widths, which a per-device setting cannot hold; written as scoped @media rules in Additional CSS (${ list.map( ( r ) => `${ rangeText( r.range ) }${ r.covers ? ` on every sibling of ${ r.covers } measured` : '' }` ).join( ', ' ) })` );
	}
	return out;
}

// The gaps row of one written rule: the native control it could become is the per-device setting the tier reads were
// written to, given a step at the rule's own thresholds (the edges that are not a tier boundary).
function gapRow( r, rec, ref, css ) {
	if ( r.auto ) {
		return {
			node: ref, block: rec.name, slot: r.slot, properties: r.props, range: r.range, css, how: 'auto tracks',
			control: `a minimum column width setting on ${ rec.name } (the draft's auto-fill track list: as many columns as fit)`,
			reason: `custom-css: ${ r.props.join( ', ' ) } is the draft's own auto-fill track list in Additional CSS because ${ r.attrs.join( ', ' ) } holds a column count per device tier, which follows the draft's column flips only to within a sweep step; native once the block takes a minimum column width`,
		};
	}
	const tiers = Object.values( TIER_RANGES ).flat();
	const edges = r.range.filter( ( e ) => 0 !== e && Infinity !== e && ! tiers.includes( e ) );
	const at = edges.length ? edges.map( ( e ) => `${ e }px` ).join( ' and ' ) : rangeText( r.range );
	return {
		node: ref, block: rec.name, slot: r.slot, properties: r.props, range: r.range, css, how: 'step ladder',
		control: `${ r.attrs.join( ', ' ) } with a step at ${ at }`,
		reason: `custom-css: ${ r.props.join( ', ' ) } ${ rangeText( r.range ) } is a scoped @media rule in Additional CSS because ${ r.attrs.join( ', ' ) } holds one value per device tier; native once ${ 1 === r.attrs.length ? 'that setting takes' : 'those settings take' } a step at ${ at }`,
	};
}
