// A movement an ancestor's hover gives a child through an inherited custom property: the child declares
// `transform: var(--x, none)` and only the ancestor's :hover rule sets `--x`, so no rule of the child's carries a state and
// the state reader's combinations (lib/fill-state-combos.mjs) never name it. The ancestor is hovered and the child read; the
// look carries `ancestorDriven: { id }`, the ancestor's template id (lib/hover-driver.mjs decides how the block says it).
import { settleAnimations } from '../../parity/lib/devtools.mjs';

const HOST = 'data-sgs-inherit-host';
export const MOVING = [ 'transform', 'translate', 'rotate', 'scale' ];

// In-page: the custom properties the element's own declarations (its inline style and the rules that match it) take for
// each moving property, and the nearest ancestor a :hover rule gives one of them, marked with `attr`;
// { uses: { prop: [ '--x' ] }, values: { '--x': the value that rule sets }, plain: { prop: the whole value is var() },
// id: that ancestor's template id, null where it has none } or null. A rule on the element itself is the state reader's own.
/* global document */
const findHost = ( [ finder, resolveSrc, moving, attr ] ) => {
	const el = new Function( `return ( ${ resolveSrc } );` )()( finder );
	if ( ! el ) {
		return null;
	}
	const rules = [];
	const walk = ( list ) => {
		for ( const r of list ) {
			if ( r.selectorText ) {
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
	const matches = ( node, selector ) => {
		try {
			return node.matches( selector );
		} catch {
			return false;
		}
	};
	const own = [ ...rules.filter( ( r ) => matches( el, r.selectorText ) ).map( ( r ) => r.style ), el.style ];
	const uses = {};
	const plain = {};
	for ( const prop of moving ) {
		const value = own.map( ( s ) => s.getPropertyValue( prop ).trim() ).filter( Boolean ).pop() ?? '';
		const names = [ ...value.matchAll( /var\(\s*(--[\w-]+)/g ) ].map( ( m ) => m[ 1 ] );
		if ( names.length ) {
			uses[ prop ] = names;
			plain[ prop ] = /^var\(.*\)$/.test( value ) && 1 === names.length;
		}
	}
	const wanted = Object.values( uses ).flat();
	if ( ! wanted.length ) {
		return null;
	}
	const hovers = rules.filter( ( r ) => r.selectorText.includes( ':hover' ) && wanted.some( ( n ) => r.style.getPropertyValue( n ) ) );
	for ( let host = el.parentElement; host; host = host.parentElement ) {
		const values = {};
		for ( const r of hovers ) {
			// The rule's subject is this ancestor: its selector with the hover taken off matches it.
			const subjects = r.selectorText.split( /,(?![^(]*\))/ ).filter( ( s ) => /:hover$/.test( s.trim() ) );
			if ( subjects.some( ( s ) => matches( host, s.trim().replace( /:hover$/, '' ) || '*' ) ) ) {
				wanted.forEach( ( n ) => r.style.getPropertyValue( n ) && ( values[ n ] = r.style.getPropertyValue( n ).trim() ) );
			}
		}
		if ( Object.keys( values ).length ) {
			host.setAttribute( attr, '' );
			return { uses, plain, values, id: host.getAttribute( 'data-dc-tpl' ) };
		}
	}
	return null;
};

// The ancestor-driven hover look of one job, or null. render( props ): its computed values now.
export async function inheritedLook( { page, cdp, job, resolveSrc, render } ) {
	const hit = await page.evaluate( findHost, [ job.finder, resolveSrc, MOVING, HOST ] );
	if ( ! hit ) {
		return null;
	}
	const { root } = await cdp.send( 'DOM.getDocument', { depth: 0 } );
	const { nodeId } = await cdp.send( 'DOM.querySelector', { nodeId: root.nodeId, selector: `[${ HOST }]` } );
	try {
		await cdp.send( 'CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [ 'hover' ] } );
		await settleAnimations( page, { floor: 30, cap: 3000 } );
		// The value as the draft states it: a declaration that is one variable takes what the ancestor's hover sets.
		const declared = Object.fromEntries( Object.entries( hit.uses ).filter( ( [ p, [ name ] ] ) => hit.plain[ p ] && hit.values[ name ] ).map( ( [ p, [ name ] ] ) => [ p, hit.values[ name ] ] ) );
		if ( ! Object.keys( declared ).length ) {
			return null;
		}
		const rendered = await render( Object.keys( declared ) );
		return { states: [ 'hover' ], family: 'pointer', selector: ':hover (an ancestor)', tokens: [ ':hover' ], declared, rendered, read: 'entered', ancestorDriven: { id: hit.id } };
	} finally {
		await cdp.send( 'CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] } );
		await page.evaluate( ( a ) => document.querySelectorAll( `[${ a }]` ).forEach( ( e ) => e.removeAttribute( a ) ), HOST );
		await settleAnimations( page, { floor: 0, cap: 3000 } );
	}
}
