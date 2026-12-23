// Which elements a forced :hover or :active can change anything through, read from the page's style rules, so a state no rule
// reaches is read at rest and elements sharing their triggering elements are read under one forced state. A state forced
// through the DevTools protocol fires no script, so the style rules (and the browser's own :active looks) are all it can do.
// A sample of the states skipped or shared is forced the long way (devtools.mjs::forcedPseudo); a difference fails the read.
import fs from 'node:fs';
import { forcedPseudo, pointerTarget, settleAnimations } from './devtools.mjs';

// One in SAMPLE states skipped, and one in SAMPLE shared, is forced the long way too (the first of each always).
// SGS_STATE_SAMPLE=1 checks them all; SGS_STATE_MISSES=<file> lists misses there instead of failing at the first.
export const SAMPLE = Number( process.env.SGS_STATE_SAMPLE ) || 10;

// In-page: for each target (the element a pointer would be on; a finder) the ids, in window.__crState, of the elements of its
// ancestor chain that some style rule or browser look reacts to `state` on, for what the pair's element (finders[i]) reads:
// its own computed styles, its descendants' and its ancestors'. [] when nothing can change the read, null for a missing
// element, 'all' when a stylesheet cannot be read (the caller then forces the whole chain).
export function stateTriggers( [ targets, finders, state, resolveSrc ] ) {
	// eslint-disable-next-line no-new-func
	const resolve = new Function( `return (${ resolveSrc });` )();
	const STATE = /(?<!\\):(hover|active|focus-visible|focus-within|focus|visited)(?![\w-])/;
	const ALL_STATES = new RegExp( STATE.source, 'g' );
	const mine = new RegExp( `(?<!\\\\):${ state }(?![\\w-])`, 'g' );
	const split = ( text ) => {
		const parts = [];
		let depth = 0;
		let from = 0;
		for ( let i = 0; i < text.length; i++ ) {
			const c = text[ i ];
			if ( '(' === c || '[' === c ) {
				depth++;
			} else if ( ')' === c || ']' === c ) {
				depth--;
			} else if ( ',' === c && ! depth ) {
				parts.push( text.slice( from, i ) );
				from = i + 1;
			}
		}
		parts.push( text.slice( from ) );
		return parts.map( ( s ) => s.trim() );
	};
	// A :not() holding a state is dropped whole (the selector then matches more, never less), the states themselves after.
	const dropNot = ( s ) => {
		let from = 0;
		let i;
		while ( ( i = s.indexOf( ':not(', from ) ) >= 0 ) {
			let depth = 0;
			let j = i + 4;
			for ( ; j < s.length; j++ ) {
				if ( '(' === s[ j ] ) {
					depth++;
				} else if ( ')' === s[ j ] && ! --depth ) {
					break;
				}
			}
			if ( STATE.test( s.slice( i, j + 1 ) ) ) {
				s = s.slice( 0, i ) + s.slice( j + 1 );
			} else {
				from = i + 5;
			}
		}
		return s;
	};
	// The selector without its states (each becomes :where(*), which matches everything) and its pseudo-elements.
	const clean = ( s ) => dropNot( s ).replace( ALL_STATES, ':where(*)' ).replace( /(?<!\\)::?(before|after|first-line|first-letter|placeholder|marker|selection|-webkit-[\w-]+|-moz-[\w-]+)(?![\w-])(\([^)]*\))?/g, '' )
		.replace( /(^|[\s>+~(,])(?=$|[\s>+~),])/g, '$1*' ).trim() || '*';
	// The compound that carries the state at `at`; the one around its brackets when nothing else is left of it.
	const compoundAt = ( sel, at ) => {
		let start = at;
		let depth = 0;
		for ( ; start > 0; start-- ) {
			const c = sel[ start - 1 ];
			if ( ')' === c || ']' === c ) {
				depth++;
			} else if ( '(' === c || '[' === c ) {
				if ( ! depth ) {
					break;
				}
				depth--;
			} else if ( ! depth && /[\s>+~,]/.test( c ) ) {
				break;
			}
		}
		let end = at;
		depth = 0;
		for ( ; end < sel.length; end++ ) {
			const c = sel[ end ];
			if ( '(' === c || '[' === c ) {
				depth++;
			} else if ( ')' === c || ']' === c ) {
				if ( ! depth ) {
					break;
				}
				depth--;
			} else if ( ! depth && /[\s>+~,]/.test( c ) ) {
				break;
			}
		}
		const whole = clean( sel.slice( start, end ) );
		const left = whole.replace( /:where\(\*\)/g, '' ).replace( /:(is|where|has)\([\s,*]*\)/g, '' ).trim();
		if ( left && '*' !== left ) {
			return whole;
		}
		let open = start - 1;
		depth = 0;
		for ( ; open >= 0; open-- ) {
			if ( ')' === sel[ open ] ) {
				depth++;
			} else if ( '(' === sel[ open ] ) {
				if ( ! depth ) {
					break;
				}
				depth--;
			}
		}
		return open < 0 ? '*' : compoundAt( sel, open );
	};

	const rules = [];
	const colours = [];
	const borders = [];
	let unreadable = false;
	const texts = ( window.__crSheetText ||= {} );
	// `conditional`: inside @container or @supports, where a declaration may not apply.
	const walk = ( list, parent, conditional = false ) => {
		for ( const r of list ) {
			// CSS nesting: a rule's bare declarations under an inner @media are the parent selector's.
			let sel = r.selectorText || ( parent && r.style && 'CSSNestedDeclarations' === r.constructor.name ? '&' : null );
			if ( sel ) {
				if ( parent ) {
					sel = sel.includes( '&' ) ? sel.replace( /&/g, `:is(${ parent })` ) : `:is(${ parent }) ${ sel }`;
				}
				for ( const one of split( sel ) ) {
					mine.lastIndex = 0;
					const at = [ ...one.matchAll( mine ) ].map( ( m ) => m.index );
					if ( at.length && r.style?.length ) {
						rules.push( { triggers: at.map( ( i ) => compoundAt( one, i ) ), subject: clean( one ) } );
					}
					if ( ! conditional && ! STATE.test( one ) ) {
						r.style?.getPropertyValue( 'color' ) && colours.push( one );
						r.style?.getPropertyValue( 'border-top-style' ) && borders.push( one );
					}
				}
				r.cssRules?.length && walk( r.cssRules, sel, conditional );
			} else if ( r.media?.mediaText && ! matchMedia( r.media.mediaText ).matches ) {
				continue;
			} else if ( r.styleSheet ) {
				read( r.styleSheet, parent );
			} else if ( 'CSSScopeRule' === r.constructor.name ) {
				// Selectors inside @scope are relative to its root, which is not worked out here.
				STATE.test( r.cssText ) && ( unreadable = true );
			} else if ( r.cssRules ) {
				walk( r.cssRules, parent, conditional || ( !! r.conditionText && ! r.media ) );
			}
		}
	};
	// A stylesheet of another origin hides its rules: its text (window.__crSheetText, fetched by the caller) says whether any
	// of them reacts to a state.
	const hidden = [];
	const read = ( sheet, parent ) => {
		let list;
		try {
			list = sheet.cssRules;
		} catch {
			const text = texts[ sheet.href ];
			if ( undefined === text ) {
				hidden.push( sheet.href );
			} else if ( null === text || STATE.test( text ) || /@import/.test( text ) ) {
				unreadable = true;
			}
			return;
		}
		walk( list, parent );
	};
	for ( const sheet of [ ...document.styleSheets, ...document.adoptedStyleSheets ] ) {
		sheet.disabled || ( sheet.media?.mediaText && ! matchMedia( sheet.media.mediaText ).matches ) || read( sheet, null );
	}
	if ( hidden.length ) {
		return { hidden };
	}

	const found = new Map();
	const matching = ( sel ) => {
		if ( ! found.has( sel ) ) {
			try {
				found.set( sel, [ ...document.querySelectorAll( sel ) ] );
			} catch {
				found.set( sel, null );
			}
		}
		return found.get( sel );
	};
	const is = ( el, sel ) => {
		try {
			return el.matches( sel );
		} catch {
			return true;
		}
	};
	const declares = ( el, sels, prop ) => !! el.style?.getPropertyValue( prop ) || sels.some( ( s ) => {
		try {
			return el.matches( s );
		} catch {
			return false;
		}
	} );
	const registry = ( window.__crState ||= [] );
	const idOf = ( el ) => {
		const i = registry.indexOf( el );
		return i < 0 ? registry.push( el ) - 1 : i;
	};
	return targets.map( ( target, n ) => {
		const el = resolve( finders[ n ] );
		const on = el && resolve( target );
		if ( ! el || ! on ) {
			return null;
		}
		if ( unreadable ) {
			return 'all';
		}
		const chain = [];
		for ( let a = on; a; a = a.parentElement ) {
			chain.push( a );
		}
		// A shadow tree has rules of its own, which are not collected.
		if ( chain.some( ( c ) => c.shadowRoot ) || [ ...el.querySelectorAll( '*' ) ].some( ( c ) => c.shadowRoot ) ) {
			return 'all';
		}
		const reads = ( subject ) => {
			const list = matching( subject );
			return null === list || list.some( ( m ) => el.contains( m ) || m.contains( el ) );
		};
		const live = rules.filter( ( r ) => reads( r.subject ) );
		// The browser's own :active looks: a link's colour and a button's border, unless the page sets them itself.
		const builtIn = ( c ) => 'active' === state && ( ( c.matches( 'a[href], area[href]' ) && ! declares( c, colours, 'color' ) )
			|| ( c.matches( 'button, input[type="submit" i], input[type="button" i], input[type="reset" i], input[type="color" i], input[type="file" i], input[type="image" i]' ) && ! declares( c, borders, 'border-top-style' ) ) );
		return chain.filter( ( c ) => builtIn( c ) || live.some( ( r ) => r.triggers.some( ( t ) => is( c, t ) ) ) ).map( idOf ).sort( ( a, b ) => a - b );
	} );
}

// stateTriggers, fetching the text of any stylesheet of another origin first.
async function triggersOf( page, targets, finders, state, resolveSrc ) {
	for ( ;; ) {
		const found = await page.evaluate( stateTriggers, [ targets, finders, state, resolveSrc ] );
		if ( ! found.hidden ) {
			return found;
		}
		await page.evaluate( async ( hrefs ) => {
			for ( const href of hrefs ) {
				window.__crSheetText[ href ] = await fetch( href ).then( ( r ) => ( r.ok ? r.text() : null ) ).catch( () => null );
			}
		}, found.hidden );
	}
}

const same = ( a, b ) => JSON.stringify( a ) === JSON.stringify( b );

// Each request's end state with `state` ('hover' or 'active') forced, in request order, null for a missing element.
// A request is { name, finder, aim, read, declare, lenient }: `aim` as forcedPseudo's, read() the styles in the page,
// declare( how ) stores what else the state's read records (`how` is 'rest' for a state no rule reaches, else 'forced':
// document nodes must then stay as they are). A `lenient` request reads null where it cannot be forced.
export async function readStates( cdp, page, resolveSrc, state, requests, { sample = SAMPLE } = {} ) {
	const out = requests.map( () => null );
	if ( ! requests.length ) {
		return out;
	}
	await settleAnimations( page, { floor: 30, cap: 3000, frames: false } );
	const found = await triggersOf( page, requests.map( ( r ) => pointerTarget( r.finder, resolveSrc, r.aim ) ), requests.map( ( r ) => r.finder ), state, resolveSrc );
	const long = ( r, more = null ) => {
		const run = forcedPseudo( cdp, page, r.finder, resolveSrc, [ state ], async () => {
			const value = await r.read();
			more && await more();
			return value;
		}, r.aim );
		return r.lenient ? run.catch( () => null ) : run;
	};
	// `short` reads the request the quick way again. A rule was missed where the two ways differ and each repeats itself:
	// an element that changes on its own does not.
	const check = async ( r, got, short ) => {
		if ( same( await long( r ), got ) ) {
			return;
		}
		const quick = await short();
		const forced = await long( r );
		if ( ! same( quick, forced ) && same( quick, await short() ) && same( forced, await long( r ) ) ) {
			const miss = `state rules missed a change: ${ r.name } :${ state } read ${ JSON.stringify( quick ) }, forced ${ JSON.stringify( forced ) }`;
			if ( ! process.env.SGS_STATE_MISSES ) {
				throw new Error( miss );
			}
			fs.appendFileSync( process.env.SGS_STATE_MISSES, `${ page.url() } ${ page.viewportSize()?.width } ${ miss }\n` );
		}
	};
	// Run `work` with `state` forced on the registered elements `ids`.
	const under = async ( ids, work ) => {
		await cdp.send( 'DOM.getDocument', { depth: 0 } );
		const nodes = [];
		for ( const id of ids ) {
			const { result } = await cdp.send( 'Runtime.evaluate', { expression: `window.__crState[ ${ id } ]`, objectGroup: 'sgs-state' } );
			nodes.push( ( await cdp.send( 'DOM.requestNode', { objectId: result.objectId } ) ).nodeId );
		}
		await cdp.send( 'Runtime.releaseObjectGroup', { objectGroup: 'sgs-state' } );
		const force = ( classes ) => Promise.all( nodes.map( ( nodeId ) => cdp.send( 'CSS.forcePseudoState', { nodeId, forcedPseudoClasses: classes } ) ) );
		await force( [ state ] );
		try {
			await settleAnimations( page, { floor: 30, cap: 3000, frames: false } );
			return await work();
		} finally {
			await force( [] );
			await settleAnimations( page, { floor: 0, cap: 3000 } );
		}
	};
	const groups = new Map();
	let skipped = 0;
	for ( const [ i, ids ] of found.entries() ) {
		const r = requests[ i ];
		if ( 'all' === ids ) {
			out[ i ] = await long( r, () => r.declare( 'forced' ) );
		} else if ( ids && ! ids.length ) {
			out[ i ] = await r.read();
			await r.declare( 'rest' );
			0 === skipped++ % sample && await check( r, out[ i ], r.read );
		} else if ( ids ) {
			const key = ids.join();
			groups.has( key ) || groups.set( key, { ids, members: [] } );
			groups.get( key ).members.push( i );
		}
	}
	let shared = 0;
	for ( const { ids, members } of groups.values() ) {
		await under( ids, async () => {
			for ( const i of members ) {
				out[ i ] = await requests[ i ].read();
				await requests[ i ].declare( 'forced' );
			}
		} );
		for ( const i of members ) {
			0 === shared++ % sample && await check( requests[ i ], out[ i ], () => under( ids, requests[ i ].read ) );
		}
	}
	return out;
}
