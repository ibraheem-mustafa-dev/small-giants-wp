// The applier's entrance decision: a target's draft entrance (its Element.animate call per width) against the entrance saved
// in its sgsMotion. The layer comes from the writer's own path (lib/fill-motion-element.mjs::elementMotion), token-snapped and
// preset-named as a build writes it, so an equal entrance compares equal.
import { elementMotion } from './fill-motion-element.mjs';
import { callRecord, TIER } from './apply-motion-calls.mjs';
import { draftId } from './apply-records.mjs';
import { attrRow } from './db.mjs';
import { templateKey } from './fact-key.mjs';
import { startLine } from './fill-entrance-default.mjs';
import { partWidth } from './per-width.mjs';

const WIDTHS = [ 1440, 768, 375 ];
const canon = ( v ) => JSON.stringify( v, ( k, x ) => ( x && 'object' === typeof x && ! Array.isArray( x ) ? Object.fromEntries( Object.entries( x ).sort( ( a, b ) => a[ 0 ].localeCompare( b[ 0 ] ) ) ) : x ) );
const bare = ( layer ) => {
	const { preset, ...rest } = layer ?? {};
	return rest;
};

// True where a draft's state animation changes what is already on screen, so no scroll entrance may replay it: the element is
// drawn before the state moves, or a block around it shows its own changes (`changeTransition`).
export function changesInPlace( { target, surface, blocks, template, draft, db } ) {
	const at = partWidth( draft );
	const { box, styles } = draft[ at ] ?? {};
	if ( box?.w > 0 && box.h > 0 && box.x < at && box.x + box.w > 0 && 'hidden' !== styles?.visibility && '0' !== styles?.opacity ) {
		return true;
	}
	const main = String( surface.draftIndex ?? '' ).split( '/' ).pop().replace( /\.dc\.html$/, '' );
	const keyOf = ( tpl ) => {
		const at = draftId( tpl );
		return at && templateKey( { dc: 'Root' === at.dc ? main : at.dc, tpl: at.id } );
	};
	const around = new Set( template?.elements?.[ keyOf( target.tpl ) ]?.parentChain ?? [] );
	return ( surface.pairs ?? [] ).some( ( p ) => p.ref !== target.ref && around.has( keyOf( p.tpl ) ) && blocks[ p.ref ] && attrRow( db, blocks[ p.ref ].block, 'changeTransition' ) );
}

// { layer, why } or { reason }: the entrance layer the draft plays, with a device override where a narrower width times it
// differently, and allowLcpFade where the first screen fades in from transparent.
export function draftEntrance( { calls, trig, draft, mdb, ctx, target, offers = null, held = null, inPlace = false } ) {
	const layers = {};
	for ( const w of WIDTHS ) {
		const call = calls[ w ]?.one[ 0 ];
		if ( ! call ) {
			continue;
		}
		const record = callRecord( call, trig, `animate@${ w }` );
		if ( ! record.properties.length ) {
			return { reason: `the call at ${ w } has no keyframe list the entrance layer can read` };
		}
		let m = elementMotion( [ record ], { mdb, ctx, sampled: null, target, offers } );
		// A state the block publishes no open or named state for: the values are still the draft's, played on the trigger the
		// block's entrance already has (scroll where it has none). A change of what is already on screen is no arrival.
		if ( ! m.element.entrance && 'state' === trig.type ) {
			if ( inPlace ) {
				return { reason: 'the draft animates a change of what is already on screen, which no scroll entrance replays' };
			}
			m = elementMotion( [ { ...record, trigger: { type: 'scroll-into-view' } } ], { mdb, ctx, sampled: null, target, offers } );
			m.element.entrance && ( m.element.entrance.base.trigger = held?.trigger ?? 'scroll' );
		}
		const layer = m.element.entrance?.base;
		if ( ! layer ) {
			return { reason: m.unmapped.map( ( u ) => u.reason ).join( '; ' ) || 'no entrance layer' };
		}
		layers[ w ] = layer;
	}
	const base = WIDTHS.find( ( w ) => layers[ w ] );
	if ( ! base ) {
		return { reason: 'no entrance call' };
	}
	const layer = structuredClone( layers[ base ] );
	for ( const w of WIDTHS.filter( ( x ) => x !== base && layers[ x ] && TIER[ x ] && x < base ) ) {
		for ( const k of [ 'duration', 'delay' ] ) {
			if ( ( layers[ w ].values[ k ] ?? 0 ) !== ( layer.values[ k ] ?? 0 ) ) {
				layer.devices = { ...( layer.devices || {} ), [ TIER[ w ] ]: { ...( layer.devices?.[ TIER[ w ] ] || {} ), [ k ]: layers[ w ].values[ k ] ?? 0 } };
			}
		}
	}
	// The draft's start line, from its observer's bottom margin, so an element low in the first screen reveals as it does there.
	const start = startLine( trig.detail );
	if ( 'scroll' === layer.trigger && null !== start ) {
		layer.values.start = start;
	}
	const opacity = layer.values.from?.opacity;
	if ( 'load' === layer.trigger && 0 === opacity && ( draft[ partWidth( draft ) ]?.box?.y ?? 9999 ) < 900 ) {
		layer.values.allowLcpFade = true;
	}
	return { layer, why: `draft plays on ${ layer.trigger }, duration ${ JSON.stringify( layer.values.duration ) }, delay ${ layer.values.delay ?? 0 }` };
}

export const sameEntrance = ( a, b ) => canon( bare( a ) ) === canon( bare( b ) );
