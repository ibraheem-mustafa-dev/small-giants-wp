// A movement an ancestor's hover gives a child through an inherited custom property: the child declares
// `transform: var(--x, none)` and only the ancestor's :hover rule sets `--x`, so no rule of the child's carries a state and
// the state reader's combinations (lib/fill-state-combos.mjs) never name it. The ancestor is hovered and the child read; the
// look carries `source: 'group'`, the motion hover source of a child that moves with its card (Spec 38A).
import { settleAnimations } from '../../parity/lib/devtools.mjs';

const HOST = 'data-sgs-inherit-host';
export const MOVING = [ 'transform', 'translate', 'rotate', 'scale' ];

// The custom property names each moving declaration of a resting read takes: { prop: [ '--x' ] }.
export function driven( rest ) {
	return Object.fromEntries( MOVING.map( ( p ) => [ p, [ ...String( rest?.[ p ] ?? '' ).matchAll( /var\(\s*(--[\w-]+)/g ) ].map( ( m ) => m[ 1 ] ) ] ).filter( ( [ , names ] ) => names.length ) );
}

// In-page: the nearest ancestor of the element at `finder` that a :hover rule gives one of `names`, marked with `attr`;
// { values: { name: the value that rule sets } } or null. A rule on the element itself is the state reader's own.
/* global document */
const findHost = ( [ finder, resolveSrc, names, attr ] ) => {
	const el = new Function( `return ( ${ resolveSrc } );` )()( finder );
	if ( ! el ) {
		return null;
	}
	const rules = [];
	const walk = ( list ) => {
		for ( const r of list ) {
			if ( r.selectorText && r.selectorText.includes( ':hover' ) && names.some( ( n ) => r.style.getPropertyValue( n ) ) ) {
				rules.push( r );
			} else if ( r.cssRules && ( ! r.media || window.matchMedia( r.media.mediaText ).matches ) ) {
				walk( r.cssRules );
			}
		}
	};
	for ( const sheet of document.styleSheets ) {
		try {
			walk( sheet.cssRules );
		} catch {}
	}
	for ( let host = el.parentElement; host; host = host.parentElement ) {
		const values = {};
		for ( const r of rules ) {
			// The rule's subject is this ancestor: its selector with the hover taken off matches it.
			const subjects = r.selectorText.split( /,(?![^(]*\))/ ).filter( ( s ) => /:hover$/.test( s.trim() ) );
			if ( subjects.some( ( s ) => host.matches( s.trim().replace( /:hover$/, '' ) || '*' ) ) ) {
				names.forEach( ( n ) => r.style.getPropertyValue( n ) && ( values[ n ] = r.style.getPropertyValue( n ).trim() ) );
			}
		}
		if ( Object.keys( values ).length ) {
			host.setAttribute( attr, '' );
			return { values };
		}
	}
	return null;
};

// The group hover look of one job, or null. rest: its resting declared read; render( props ): its computed values now.
export async function inheritedLook( { page, cdp, job, rest, resolveSrc, render } ) {
	const uses = driven( rest );
	if ( ! Object.keys( uses ).length ) {
		return null;
	}
	const hit = await page.evaluate( findHost, [ job.finder, resolveSrc, Object.values( uses ).flat(), HOST ] );
	if ( ! hit ) {
		return null;
	}
	const { root } = await cdp.send( 'DOM.getDocument', { depth: 0 } );
	const { nodeId } = await cdp.send( 'DOM.querySelector', { nodeId: root.nodeId, selector: `[${ HOST }]` } );
	try {
		await cdp.send( 'CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [ 'hover' ] } );
		await settleAnimations( page, { floor: 30, cap: 3000 } );
		// The value as the draft states it: each variable replaced by what the ancestor's hover sets.
		const declared = Object.fromEntries( Object.entries( uses ).filter( ( [ , names ] ) => names.every( ( n ) => hit.values[ n ] ) ).map( ( [ p, names ] ) => [ p, names.length && /^var\(/.test( rest[ p ].trim() ) ? names.map( ( n ) => hit.values[ n ] ).join( ' ' ) : null ] ).filter( ( [ , v ] ) => v ) );
		if ( ! Object.keys( declared ).length ) {
			return null;
		}
		const rendered = await render( Object.keys( declared ) );
		return { states: [ 'hover' ], family: 'pointer', selector: ':hover (an ancestor)', tokens: [ ':hover' ], declared, rendered, read: 'entered', source: 'group' };
	} finally {
		await cdp.send( 'CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] } );
		await page.evaluate( ( a ) => document.querySelectorAll( `[${ a }]` ).forEach( ( e ) => e.removeAttribute( a ) ), HOST );
		await settleAnimations( page, { floor: 0, cap: 3000 } );
	}
}
