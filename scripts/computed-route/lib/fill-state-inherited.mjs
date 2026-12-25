// A look an ancestor's hover gives a child through an inherited custom property: the child declares `color: var(--x)` or
// `transform: var(--x, none)` and only the ancestor's :hover rule sets `--x`, so no rule of the child's carries a state and
// the state reader's combinations (lib/fill-state-combos.mjs) never name it. The ancestor is hovered and the child read: a
// movement is taken as the draft states it (the variable's value), any other property only where its computed value changes
// and shows. The look carries `ancestorDriven: { id }`, the ancestor's template id (lib/hover-driver.mjs decides how the
// block says it).
import { settleAnimations } from '../../parity/lib/devtools.mjs';

const HOST = 'data-sgs-inherit-host';
export const MOVING = [ 'transform', 'translate', 'rotate', 'scale' ];

// In-page: the custom properties the element's own declarations (its inline style and the rules that match it) take, by
// property (a shorthand under each of its longhands), and every ancestor a :hover rule gives one of them, marked with
// `attr`; { uses: { prop: [ '--x' ] } (moving properties), plain: { prop: the whole value is var() }, others: [ every
// other longhand declared with var() ], values: { '--x': the value the nearest such rule sets }, id: the template id of
// the nearest ancestor that drives a movement, else of the nearest one, null where it has none } or null. A rule on the
// element itself is the state reader's own.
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
	// A shorthand holding var() has no longhand values to read, so its declaration is read from the rule's text.
	const longhandsOf = ( prop ) => {
		const scratch = document.createElement( 'div' ).style;
		scratch.setProperty( prop, 'initial' );
		return [ ...scratch ];
	};
	const others = new Map();
	for ( const style of own ) {
		for ( const declaration of style.cssText.split( /;(?![^(]*\))/ ) ) {
			const at = declaration.indexOf( ':' );
			const prop = declaration.slice( 0, at ).trim();
			const names = [ ...declaration.slice( at + 1 ).matchAll( /var\(\s*(--[\w-]+)/g ) ].map( ( m ) => m[ 1 ] );
			if ( at < 1 || prop.startsWith( '--' ) || moving.includes( prop ) || ! names.length ) {
				continue;
			}
			longhandsOf( prop ).forEach( ( p ) => others.set( p, [ ...( others.get( p ) || [] ), ...names ] ) );
		}
	}
	const wanted = [ ...new Set( [ ...Object.values( uses ), ...others.values() ].flat() ) ];
	if ( ! wanted.length ) {
		return null;
	}
	const hovers = rules.filter( ( r ) => r.selectorText.includes( ':hover' ) && wanted.some( ( n ) => r.style.getPropertyValue( n ) ) );
	const movers = new Set( Object.values( uses ).flat() );
	const values = {};
	const hosts = [];
	// The pointer over the element is over every ancestor, so each one a rule names is a host.
	for ( let host = el.parentElement; host; host = host.parentElement ) {
		const set = new Set();
		for ( const r of hovers ) {
			// The rule's subject is this ancestor: its selector with the hover taken off matches it.
			const subjects = r.selectorText.split( /,(?![^(]*\))/ ).filter( ( s ) => /:hover$/.test( s.trim() ) );
			if ( subjects.some( ( s ) => matches( host, s.trim().replace( /:hover$/, '' ) || '*' ) ) ) {
				wanted.filter( ( n ) => r.style.getPropertyValue( n ) ).forEach( ( n ) => set.add( n ) && ( values[ n ] ??= r.style.getPropertyValue( n ).trim() ) );
			}
		}
		if ( set.size ) {
			host.setAttribute( attr, '' );
			hosts.push( { id: host.getAttribute( 'data-dc-tpl' ), moves: [ ...set ].some( ( n ) => movers.has( n ) ) } );
		}
	}
	if ( ! hosts.length ) {
		return null;
	}
	return { uses, plain, others: [ ...others.keys() ], values, id: ( hosts.find( ( h ) => h.moves ) ?? hosts[ 0 ] ).id };
};

// In-page: the properties among `props` whose value the element does not show: the colour of a border side or an outline
// it does not draw.
const unseen = ( [ finder, resolveSrc, props ] ) => {
	const el = new Function( `return ( ${ resolveSrc } );` )()( finder );
	const cs = getComputedStyle( el );
	const drawn = ( line ) => 'none' !== cs.getPropertyValue( `${ line }-style` ) && 0 < parseFloat( cs.getPropertyValue( `${ line }-width` ) );
	return props.filter( ( p ) => {
		const line = /^(border-(?:top|right|bottom|left)|outline)-color$/.exec( p )?.[ 1 ];
		return line && ! drawn( line );
	} );
};

// The ancestor-driven hover look of one job, or null. render( props ): its computed values now.
export async function inheritedLook( { page, cdp, job, resolveSrc, render } ) {
	const hit = await page.evaluate( findHost, [ job.finder, resolveSrc, MOVING, HOST ] );
	if ( ! hit ) {
		return null;
	}
	const atRest = hit.others.length ? await render( hit.others ) : {};
	const { root } = await cdp.send( 'DOM.getDocument', { depth: 0 } );
	const { nodeIds } = await cdp.send( 'DOM.querySelectorAll', { nodeId: root.nodeId, selector: `[${ HOST }]` } );
	try {
		for ( const nodeId of nodeIds ) {
			await cdp.send( 'CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [ 'hover' ] } );
		}
		await settleAnimations( page, { floor: 30, cap: 3000 } );
		// A movement as the draft states it: a declaration that is one variable takes what the ancestor's hover sets.
		const stated = Object.fromEntries( Object.entries( hit.uses ).filter( ( [ p, [ name ] ] ) => hit.plain[ p ] && hit.values[ name ] ).map( ( [ p, [ name ] ] ) => [ p, hit.values[ name ] ] ) );
		const painted = hit.others.length ? await render( hit.others ) : {};
		const changed = hit.others.filter( ( p ) => painted?.[ p ] && painted[ p ] !== atRest?.[ p ] );
		const hidden = await page.evaluate( unseen, [ job.finder, resolveSrc, changed ] );
		const declared = { ...stated, ...Object.fromEntries( changed.filter( ( p ) => ! hidden.includes( p ) ).map( ( p ) => [ p, painted[ p ] ] ) ) };
		if ( ! Object.keys( declared ).length ) {
			return null;
		}
		const rendered = await render( Object.keys( declared ) );
		return { states: [ 'hover' ], family: 'pointer', selector: ':hover (an ancestor)', tokens: [ ':hover' ], declared, rendered, read: 'entered', ancestorDriven: { id: hit.id } };
	} finally {
		for ( const nodeId of nodeIds ) {
			await cdp.send( 'CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] } );
		}
		await page.evaluate( ( a ) => document.querySelectorAll( `[${ a }]` ).forEach( ( e ) => e.removeAttribute( a ) ), HOST );
		await settleAnimations( page, { floor: 0, cap: 3000 } );
	}
}
