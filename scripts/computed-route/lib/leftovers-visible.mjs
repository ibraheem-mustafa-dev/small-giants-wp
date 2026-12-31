// Whether a computed value that differs from the draft's is a difference a visitor can see (Spec 48 FR-48-122). The draft's value is put
// on the built element in the browser only, at each read width, and the page is compared pixel for pixel with itself: a display that lays
// out the same boxes, a stroke width on a shape with no stroke or a colour on a box with no text paints nothing different. A transition
// paints nothing at rest, so it is judged by the page's own rules: seen only where some state rule of the element declares a property.
// A transition is judged by what the element does under the pointer and under focus: which of its looks change, and how long and on
// what curve each takes, whatever property carries it (a `translate` for the draft's `transform`).
// The answer is 'invisible' only where every width that draws the element was compared; an element drawn at none is 'unjudged'. A page
// built from another structure than the row's Fill run (otherStructure) is judged not at all: its node classes name other elements.
import { widestRead } from './per-width.mjs';
export const VISIBLE_WIDTHS = [ 1440, 768, 375 ];

// Properties a screenshot cannot show and no rule of the page decides: they stay visible.
const INTERACTION = /^(cursor|pointer-events|touch-action|user-select|caret-color|scroll-|overscroll-|animation|will-change)/;
const TIMING = /^transition(-|$)/;
const STILL = '*, *::before, *::after { animation-play-state: paused !important; transition: none !important; caret-color: transparent !important; }';
const MARK = 'data-sgs-visible';

// Whether a state a script sets on the element can change anything its transition eases: a rule of the page whose selector names one
// (an ARIA or open attribute, an `is-` or `--active` class), matches the element with the state left out, and declares a property
// the transition covers. A sheet that cannot be read counts as one that does.
const stateChanges = ( { q } ) => {
	const el = document.querySelector( q );
	const listed = getComputedStyle( el ).transitionProperty.split( ',' ).map( ( p ) => p.trim() );
	const covers = ( p ) => ! p.startsWith( 'transition' ) && ( listed.includes( 'all' ) || listed.some( ( l ) => p === l || p.startsWith( `${ l }-` ) ) );
	const STATE = /:(checked|target)\b|\[(aria-[a-z]+|open|data-state)[^\]]*\]|\.is-[\w-]+|\.[\w-]+--(active|open|selected|current|pressed|expanded)/g;
	const walk = ( rules ) => [ ...rules ].some( ( r ) => {
		if ( r.selectorText && r.selectorText.match( STATE ) ) {
			const hit = r.selectorText.split( /,(?![^(]*\))/ ).filter( ( s ) => s.match( STATE ) ).some( ( s ) => {
				const bare = s.replace( STATE, '' ).replace( /::?(before|after)\b/g, '' ).replace( /:(not|is|where|has)\(\s*\)/g, '' ).replace( /(^|[\s>+~])(?=\s*($|[>+~]))/g, '$1*' ).trim();
				try {
					return el.matches( bare || '*' );
				} catch {
					return true;
				}
			} );
			if ( hit && [ ...r.style ].some( covers ) ) {
				return true;
			}
		}
		return r.cssRules ? walk( r.cssRules ) : false;
	} );
	return [ ...document.styleSheets ].some( ( sheet ) => {
		try {
			return walk( sheet.cssRules );
		} catch {
			return true;
		}
	} );
};

const blockClass = ( name ) => `wp-block-${ String( name ).replace( /^core\//, '' ).replace( '/', '-' ) }`;

// Each node class a Filled tree writes (`cr-ref-<surface>-<i>`) and the class its block prints.
export function nodeBlocks( tree ) {
	const out = {};
	const walk = ( n ) => {
		if ( Array.isArray( n ) ) {
			return n.forEach( walk );
		}
		const ref = /\bcr-ref-[\w-]+-\d+\b/.exec( n?.attributes?.className ?? '' )?.[ 0 ];
		if ( ref && n.name ) {
			out[ ref ] = blockClass( n.name );
		}
		n && 'object' === typeof n && Object.values( n ).forEach( ( v ) => v && 'object' === typeof v && walk( v ) );
	};
	walk( tree );
	return out;
}

// Why the page was not built from the tree (a node class on another block, or one the tree does not write), or null. A node the page does
// not print says nothing: its row is simply not found. `built`: the tree the page was built from, where a template's build adds blocks of its
// own to the Filled tree and numbers them after its last; a node both trees write is held to the Filled tree's block. Only nodes of the
// Filled tree's own surface are judged: a post's built tree names its template's surface too, on the shell box they share, and the
// template's other blocks on the page are none of the post's.
export async function otherStructure( page, tree, built = null ) {
	const want = { ...( built ? nodeBlocks( built ) : {} ), ...nodeBlocks( tree ) };
	const surfaces = [ ...new Set( Object.keys( nodeBlocks( tree ) ).map( ( r ) => r.replace( /-\d+$/, '' ) ) ) ];
	return page.evaluate( ( { want, surfaces } ) => {
		const seen = new Map();
		for ( const el of document.querySelectorAll( '[class*="cr-ref-"]' ) ) {
			for ( const ref of [ ...el.classList ].filter( ( c ) => surfaces.includes( c.replace( /-\d+$/, '' ) ) ) ) {
				const blocks = seen.get( ref ) ?? seen.set( ref, [] ).get( ref );
				blocks.push( ...[ ...el.classList ].filter( ( c ) => c.startsWith( 'wp-block-' ) ) );
			}
		}
		for ( const [ ref, blocks ] of seen ) {
			if ( ! want[ ref ] ) {
				return `the page prints ${ ref }, which the Fill run's tree does not write`;
			}
			if ( blocks.length && ! blocks.includes( want[ ref ] ) ) {
				return `${ ref } is ${ blocks[ 0 ] } on the page and ${ want[ ref ] } in the Fill run's tree`;
			}
		}
		return null;
	}, { want, surfaces } );
}

// The looks a state can change, and the channel a visitor sees each as.
const LOOKS = [ 'translate', 'rotate', 'scale', 'transform', 'opacity', 'color', 'fill', 'stroke', 'background-color', 'background-image', 'background-position', 'background-size', 'border-top-color', 'border-bottom-color', 'border-left-color', 'border-right-color', 'border-top-width', 'border-bottom-width', 'border-left-width', 'border-right-width', 'box-shadow', 'filter', 'backdrop-filter', 'text-decoration-color', 'text-decoration-line', 'text-underline-offset', 'width', 'height', 'max-height', 'padding-left', 'padding-top', 'margin-left', 'letter-spacing', 'gap', 'border-top-left-radius', 'left', 'top', 'right', 'visibility', 'clip-path', 'grid-template-rows' ];
const MOVEMENT = [ 'translate', 'rotate', 'scale', 'transform' ];
// The looks whose only painted effect on a box is where it is drawn: with `detail` that is measured (`painted`), whatever carries it.
const SHIFTS = [ 'translate', 'transform', 'padding-left', 'padding-top', 'margin-left', 'left', 'top', 'right', 'width', 'height' ];
const EASINGS = { ease: 'cubic-bezier(0.25, 0.1, 0.25, 1)', 'ease-in': 'cubic-bezier(0.42, 0, 1, 1)', 'ease-out': 'cubic-bezier(0, 0, 0.58, 1)', 'ease-in-out': 'cubic-bezier(0.42, 0, 0.58, 1)', linear: 'cubic-bezier(0, 0, 1, 1)' };
const list = ( v ) => String( v ).split( /,(?![^(]*\))/ ).map( ( x ) => x.trim() );
const seconds = ( v ) => ( /ms$/.test( v ) ? parseFloat( v ) / 1000 : parseFloat( v ) );
const curve = ( v ) => ( EASINGS[ v ] ?? v ).replace( /\s+/g, '' ).replace( /(^|[(,-])0\./g, '$1.' );
// A token's `<duration> <curve>` (the site's `transition.fast`) written as a timed look reads it: '0.25s 0s cubic-bezier(.25,.1,.25,1)', or null.
export function easeAsTimed( value ) {
	const m = /^\s*(-?[\d.]+m?s)\s+(.+?)\s*$/.exec( String( value ?? '' ) );
	return m ? `${ seconds( m[ 1 ] ) }s 0s ${ curve( m[ 2 ] ) }` : null;
}
const channel = ( p ) => ( MOVEMENT.includes( p ) ? 'transform' : p );
const covers = ( listed, p ) => 'all' === listed || channel( listed ) === p || p.startsWith( `${ listed }-` ) || ( 'border-color' === listed && /^border-.*-color$/.test( p ) ) || ( 'border-width' === listed && /^border-.*-width$/.test( p ) ) || ( 'border-radius' === listed && p.includes( 'radius' ) );

// Whether a change of `p` paints nothing: a line colour with no line, or a shadow that is clear before and none after (or the other way).
const unsized = ( size ) => list( size ?? '' ).every( ( x ) => x.split( ' ' ).some( ( v ) => 0 === parseFloat( v ) ) );
const unpainted = ( p, from, to ) => {
	// A picture sized to nothing before and after paints nothing, however its size or place changes.
	if ( /^background-(?:size|image|position)$/.test( p ) ) {
		return unsized( from[ 'background-size' ] ) && unsized( to[ 'background-size' ] );
	}
	if ( 'text-decoration-color' === p ) {
		return 'none' === from[ 'text-decoration-line' ] && 'none' === to[ 'text-decoration-line' ];
	}
	if ( 'outline-color' === p ) {
		return [ from, to ].every( ( v ) => 'none' === v[ 'outline-style' ] || '0px' === v[ 'outline-width' ] );
	}
	const clear = ( v ) => 'none' === v || ! list( v ).some( ( shadow ) => ! /rgba\([^)]*,\s*0\)|transparent/.test( shadow ) );
	return 'box-shadow' === p && clear( from[ p ] ) && clear( to[ p ] );
};

// Every drawn box of the element (itself, what is inside it, its pseudo-elements): its looks and its transition lists.
const looks = ( { q, names, painted } ) => {
	const root = document.querySelector( q );
	const els = [ root, ...root.querySelectorAll( '*' ) ].slice( 0, 30 );
	return els.flatMap( ( el, i ) => [ null, '::before', '::after' ].map( ( pseudo ) => {
		const s = getComputedStyle( el, pseudo );
		if ( pseudo && [ 'none', 'normal' ].includes( s.content ) ) {
			return null;
		}
		// What the element paints and where: its own words and picture (`content`), and its box where it has a ground, a line, a shadow or a ring (`ground`).
		const rects = () => {
			if ( ! painted || pseudo || el.parentElement?.closest( 'svg' ) || 'hidden' === s.visibility ) {
				return {};
			}
			const of = ( r ) => [ r.left + r.width / 2, r.top + r.height / 2, r.width, r.height ];
			// Words for a screen reader alone (clipped to a pixel) paint nothing, wherever they are carried.
			const seen = ( e ) => {
				for ( ; e && e !== root.parentElement; e = e.parentElement ) {
					const r = e.getBoundingClientRect();
					if ( r.width <= 1.5 && r.height <= 1.5 ) {
						return false;
					}
				}
				return true;
			};
			const words = [ ...el.childNodes ].filter( ( n ) => 3 === n.nodeType && n.textContent.trim() && seen( el ) );
			const content = words.map( ( n ) => {
				const range = document.createRange();
				range.selectNodeContents( n );
				return of( range.getBoundingClientRect() );
			} );
			/^(?:img|svg|video|canvas|input|select|textarea)$/i.test( el.tagName ) && content.push( of( el.getBoundingClientRect() ) );
			const clear = ( c ) => 'transparent' === c || /rgba\([^)]*,\s*0\)$|\/\s*0\)$/.test( c );
			const ground = ! clear( s.backgroundColor ) || ( 'none' !== s.backgroundImage && ! s.backgroundSize.split( ',' ).every( ( x ) => x.trim().split( ' ' ).some( ( v ) => 0 === parseFloat( v ) ) ) ) || 'none' !== s.boxShadow || ( 'none' !== s.outlineStyle && parseFloat( s.outlineWidth ) > 0 )
				|| [ 'Top', 'Right', 'Bottom', 'Left' ].some( ( side ) => parseFloat( s[ `border${ side }Width` ] ) > 0 && ! clear( s[ `border${ side }Color` ] ) );
			// What a change of its own colour paints: its own words, a shape drawn in that colour, a pseudo element's.
			const own = words.length > 0 || /^(?:input|select|textarea)$/i.test( el.tagName ) || ( el instanceof SVGElement && [ s.fill, s.stroke ].includes( s.color ) && ! el.childElementCount ) || [ '::before', '::after' ].some( ( q_ ) => ! [ 'none', 'normal' ].includes( getComputedStyle( el, q_ ).content ) );
			const drawn = el instanceof SVGElement || !! el.querySelector( 'svg' );
			return { content, own, drawn, ...( ground ? { ground: of( el.getBoundingClientRect() ) } : {} ) };
		};
		const props = [ ...names, ...s.transitionProperty.split( ',' ).map( ( p ) => p.trim() ).filter( ( p ) => p.startsWith( '--' ) ) ];
		// A pseudo element inherits from the element that draws it, so that element is its parent.
		return { key: `${ i }${ pseudo ?? '' }`, parent: pseudo ? i : els.indexOf( el.parentElement ), ...rects(), values: Object.fromEntries( props.map( ( p ) => [ p, s.getPropertyValue( p ).trim() ] ) ), lists: [ s.transitionProperty, s.transitionDuration, s.transitionDelay, s.transitionTimingFunction ] };
	} ).filter( Boolean ) );
};

// Puts a custom property on one box `looks` reads (its key), or with `value` null takes it back off; answers what the inline style held.
const setProperty = ( { q, key, name, value, held } ) => {
	const root = document.querySelector( q );
	const { style } = [ root, ...root.querySelectorAll( '*' ) ][ Number( key ) ];
	const was = [ style.getPropertyValue( name ), style.getPropertyPriority( name ) ];
	const [ next, priority ] = null === value ? held : [ value, 'important' ];
	next ? style.setProperty( name, next, priority ) : style.removeProperty( name );
	return was;
};

// The boxes `looks` reads (same keys) whose rules or inline style state a transition: a box with none is untimed, whatever
// its computed 0s says.
const statesTransition = ( q ) => {
	const rules = [];
	const walk = ( list ) => [ ...list ].forEach( ( r ) => {
		if ( r.selectorText ) {
			/transition/.test( r.style.cssText ) && rules.push( r.selectorText );
		} else if ( r.cssRules && ( ! r.media || window.matchMedia( r.media.mediaText ).matches ) ) {
			walk( r.cssRules );
		}
	} );
	for ( const sheet of document.styleSheets ) {
		try {
			walk( sheet.cssRules );
		} catch {}
	}
	const root = document.querySelector( q );
	const stated = ( el, pseudo ) => ( ! pseudo && /transition/.test( el.style?.cssText ?? '' ) ) || rules.some( ( selectors ) => selectors.split( /,(?![^(]*\))/ ).some( ( one ) => {
		const own = /::?(before|after)\s*$/.exec( one );
		if ( ( own ? `::${ own[ 1 ] }` : null ) !== pseudo ) {
			return false;
		}
		try {
			return el.matches( one.replace( /::?(before|after)\s*$/, '' ).trim() || '*' );
		} catch {
			return false;
		}
	} ) );
	return [ root, ...root.querySelectorAll( '*' ) ].slice( 0, 30 ).flatMap( ( el, i ) => [ null, '::before', '::after' ].filter( ( pseudo ) => stated( el, pseudo ) ).map( ( pseudo ) => `${ i }${ pseudo ?? '' }` ) );
};

// What the pointer and focus change on the element, and how each change is timed: [ { property, duration, delay, easing } ], one per
// changed look (the movement properties are one look, `transform`). Forced through the DevTools protocol, so a hidden element is read too.
// `detail` (the group sweep's pointer looks, lib/sweep-pointer.mjs): one entry per mode and change, each with its `mode`, the look's `from` and `to`
// values and the movement properties' values; `extra` adds looks to compare. `dom` (openDom) is a session a caller reading many elements of one
// page keeps between them.
export async function openDom( page ) {
	const cdp = await page.context().newCDPSession( page );
	await cdp.send( 'DOM.enable' );
	await cdp.send( 'CSS.enable' );
	const { root } = await cdp.send( 'DOM.getDocument', { depth: -1 } );
	const parents = new Map();
	const walk = ( n ) => ( n.children || [] ).forEach( ( c ) => parents.set( c.nodeId, n ) && walk( c ) );
	walk( root );
	return { cdp, root, parents };
}

export async function stateTimings( page, q, { modes = [ 'hover', 'focus' ], detail = false, extra = [], at = q, dom = null } = {} ) {
	const { cdp, root, parents } = dom ?? await openDom( page );
	const out = new Map();
	try {
		const { nodeId } = await cdp.send( 'DOM.querySelector', { nodeId: root.nodeId, selector: q } );
		const chain = [ nodeId ];
		for ( let p = parents.get( nodeId ); p && 1 === p.nodeType; p = parents.get( p.nodeId ) ) {
			chain.push( p.nodeId );
		}
		const force = async ( mode, on ) => {
			for ( const [ i, id ] of chain.entries() ) {
				const classes = 'hover' === mode ? [ 'hover' ] : 'active' === mode ? [ 'hover', 'active' ] : ( i ? [ 'focus-within' ] : [ 'focus', 'focus-visible', 'focus-within' ] );
				await cdp.send( 'CSS.forcePseudoState', { nodeId: id, forcedPseudoClasses: on ? classes : [] } );
			}
		};
		const names = [ ...LOOKS, ...extra ];
		const stated = detail ? new Set( await page.evaluate( statesTransition, at ) ) : null;
		// Stillness takes the transition lists away, and a custom property that drives a movement is named only there: they are read first.
		const driven = ( await page.evaluate( looks, { q: at, names: [] } ) ).flatMap( ( r ) => Object.keys( r.values ) );
		const read = () => page.evaluate( looks, { q: at, names: [ ...new Set( [ ...names, ...driven ] ) ], painted: detail } );
		for ( const mode of modes ) {
			const held = await page.addStyleTag( { content: STILL } );
			const rest = new Map( ( await read() ).map( ( r ) => [ r.key, r ] ) );
			await force( mode, true );
			const after = new Map( ( await read() ).map( ( r ) => [ r.key, r ] ) );
			const changed = ( key, p ) => rest.has( key ) && after.has( key ) && rest.get( key ).values[ p ] !== after.get( key ).values[ p ];
			// A box moved by a custom property another box eases and hands down to it is timed there. Proved, not guessed: with the property
			// put back to its rest value on that box, this one goes back too. Keys of `handed` are `<box> <property>`, values the easing box.
			const handed = new Map();
			for ( const [ key, r ] of rest ) {
				for ( const name of key.includes( '::' ) ? [] : driven.filter( ( n ) => changed( key, n ) ) ) {
					const was = await page.evaluate( setProperty, { q: at, key, name, value: r.values[ name ] } );
					const back = await read();
					await page.evaluate( setProperty, { q: at, key, name, value: null, held: was } );
					for ( const b of back ) {
						MOVEMENT.filter( ( p ) => b.key !== key && changed( b.key, p ) && b.values[ p ] === rest.get( b.key ).values[ p ] ).forEach( ( p ) => handed.set( `${ b.key } ${ p }`, key ) );
					}
				}
			}
			await held.evaluate( ( el ) => el.remove() );
			const timed = new Map( ( await read() ).map( ( r ) => [ r.key, r ] ) );
			await force( mode, false );
			const carried = [];
			// A colour change shows where the element, or one inside it that takes the change from it, paints something in that colour (a child that
			// states a colour of its own keeps it, so the parent's change paints nothing there). `own` is measured only with `detail`.
			const inked = ( key, p ) => false !== rest.get( key )?.own || [ ...rest ].some( ( [ k, c ] ) => ( String( c.parent ) === key || k.startsWith( `${ key }::` ) ) && changed( k, p ) && inked( k, p ) );
			// A paint that reads the words' own colour (currentColor) moves with that colour, so it is timed where the colour is changed.
			const followsInk = ( key, p ) => detail && /^(?:background-color|fill|stroke|border-\w+-color|outline-color|text-decoration-color)$/.test( p ) && changed( key, 'color' ) && rest.get( key ).values[ p ] === rest.get( key ).values.color && after.get( key ).values[ p ] === after.get( key ).values.color;
			const inkOwner = ( key ) => {
				const { parent } = rest.get( key );
				return parent >= 0 && changed( String( parent ), 'color' ) ? inkOwner( String( parent ) ) : key;
			};
			// A box whose own size, or whose parent's, changed: where it then sits and how wide it is follow from that, unless it states a timing for it.
			const resized = ( key ) => [ key, String( rest.get( key ).parent ) ].some( ( k ) => changed( k, 'width' ) || changed( k, 'height' ) );
			for ( const [ key, r ] of rest ) {
				for ( const p of Object.keys( r.values ) ) {
					// A change the box only inherits is its parent's, and a border colour with no line paints nothing.
					const side = /^border-(\w+)-color$/.exec( p )?.[ 1 ];
					if ( p.startsWith( '--' ) || ! changed( key, p ) || ( /^(color|fill|stroke|letter-spacing|visibility)$/.test( p ) && r.parent >= 0 && changed( String( r.parent ), p ) ) || ( side && 0 === parseFloat( after.get( key ).values[ `border-${ side }-width` ] ) ) || ( /^(color|letter-spacing|text-decoration-color)$/.test( p ) && detail && ! inked( key, p ) ) || ( /^(fill|stroke)$/.test( p ) && false === r.drawn ) || unpainted( p, rest.get( key ).values, after.get( key ).values ) ) {
						continue;
					}
					const follows = followsInk( key, p );
					const from = follows ? inkOwner( key ) : key;
					const listsOf = ( k ) => ( timed.get( k )?.lists ?? rest.get( k ).lists ).map( list );
					let [ names, durations, delays, curves ] = listsOf( from );
					// A paint that follows the ink is timed by the ink's entry, where the box does not name the paint itself.
					const by = from === key && ( ! follows || names.some( ( n ) => covers( n, channel( p ) ) || covers( n, p ) ) ) ? p : 'color';
					let at = names.findLastIndex( ( n ) => covers( n, channel( by ) ) || covers( n, by ) );
					// Movement a custom property drives is timed by that property's entry.
					at = at < 0 ? names.findIndex( ( n ) => n.startsWith( '--' ) && changed( key, n ) ) : at;
					// A move handed down by another box's eased property is timed there, whatever 0s this box's own list computes to.
					const source = at < 0 || ! seconds( durations[ at % durations.length ] ) ? handed.get( `${ from } ${ p }` ) : undefined;
					if ( undefined !== source ) {
						[ names, durations, delays, curves ] = listsOf( source );
						at = names.findIndex( ( n ) => n.startsWith( '--' ) && changed( source, n ) );
					}
					const duration = at < 0 ? 0 : seconds( durations[ at % durations.length ] );
					const timing = { property: channel( p ), listed: at >= 0, duration, delay: duration ? seconds( delays[ at % delays.length ] ) : 0, easing: duration ? curve( curves[ at % curves.length ] ) : '' };
					if ( detail ) {
						// Untimed: no transition stated on the box, or a list that does not name this look (`none` is a stated 0s).
						! duration && ( ! stated.has( from ) || ( at < 0 && 'none' !== names[ 0 ] ) ) && ( timing.untimed = true );
						const of = ( m ) => Object.fromEntries( MOVEMENT.map( ( x ) => [ x, m.get( key ).values[ x ] ] ) );
						Object.assign( timing, { mode, name: p, from: r.values[ p ], to: after.get( key ).values[ p ], ...( MOVEMENT.includes( p ) ? { movedFrom: of( rest ), movedTo: of( after ) } : {} ) } );
						// A pseudo element's box cannot be measured, so its movement is read from its properties.
						if ( SHIFTS.includes( p ) && ! key.includes( '::' ) ) {
							timing.inPaint = true;
							// A size the words' own slide changes has no timing of its own to carry, nor has a layer that only follows a box's new size.
							( ( timing.listed && ! timing.untimed ) || ! ( /^(?:width|height)$/.test( p ) || resized( key ) ) ) && carried.push( timing );
						}
					}
					const id = detail ? `${ mode } ${ key } ${ p }` : `${ key } ${ timing.property }`;
					( ! out.get( id )?.duration ) && out.set( id, timing );
				}
			}
			if ( detail ) {
				paintedShifts( rest, after, carried ).forEach( ( t, i ) => out.set( `${ mode } painted ${ i }`, { ...t, mode } ) );
			}
		}
	} finally {
		dom || await cdp.detach();
	}
	return [ ...out.values() ];
}

// How far what is painted moved between two reads (`looks` with `painted`), one entry per distance: the words and pictures (`transform`), and the
// boxes with a ground, line or shadow (`ground movement`), timed as the properties that carried the move are.
function paintedShifts( rest, after, carried ) {
	const found = new Map();
	const add = ( property, from, to, size ) => {
		if ( ! from || ! to ) {
			return;
		}
		const d = ( size ? [ 0, 1, 2, 3 ] : [ 0, 1 ] ).map( ( i ) => Math.round( to[ i ] - from[ i ] ) );
		if ( d.every( ( v ) => ! v ) ) {
			return;
		}
		const value = size ? d.join( ',' ) : `${ d.join( ',' ) },0,0,0`;
		found.set( `${ property } ${ value }`, { property, to: value } );
	};
	for ( const [ key, r ] of rest ) {
		const a = after.get( key );
		r.content?.forEach( ( box, i ) => add( 'transform', box, a?.content?.[ i ], false ) );
		// A box painted in only one of the two states has not moved: its ground's own change says it.
		add( 'ground movement', r.ground, a?.ground, true );
	}
	const times = carried.length ? carried : [ { duration: 0, delay: 0, easing: '' } ];
	return [ ...found.values() ].flatMap( ( f ) => times.map( ( { duration, delay, easing, untimed } ) => ( { ...f, name: 'painted', duration, delay, easing, ...( untimed ? { untimed } : {} ) } ) ) );
}

// Whether every change the element makes is already timed as the draft's value says. null where the value cannot be compared.
export function timedAs( property, draft, timings ) {
	let value = draft;
	try {
		value = JSON.parse( draft );
	} catch {}
	if ( value && ! Array.isArray( value ) && 'object' === typeof value ) {
		value = widestRead( value ) ?? Object.values( value )[ 0 ];
	}
	const field = { 'transition-duration': 'duration', 'transition-delay': 'delay', 'transition-timing-function': 'easing' }[ property ];
	if ( 'transition-property' === property && 'string' === typeof value ) {
		const names = list( value );
		return timings.every( ( t ) => names.some( ( n ) => covers( n, t.property ) ) === t.duration > 0 );
	}
	if ( ! field || null === value || undefined === value ) {
		return null;
	}
	const form = ( v ) => ( 'easing' === field ? curve( v ) : seconds( v ) );
	const entries = Array.isArray( value ) ? value : [ { properties: null, value: String( value ) } ];
	// A look the element does not list is the transition-property row's to say.
	return timings.filter( ( t ) => t.listed ).every( ( t ) => {
		const entry = entries.find( ( e ) => ! e.properties || e.properties.some( ( n ) => covers( n, t.property ) ) );
		if ( ! entry ) {
			return true;
		}
		const wanted = [ ...new Set( list( entry.value ).map( form ) ) ];
		// A list of differing values names no one change's timing.
		if ( wanted.length > 1 ) {
			return false;
		}
		// A change with no duration is instant whatever its curve or delay.
		return t.duration ? wanted[ 0 ] === t[ field ] : 'duration' === field && 0 === wanted[ 0 ];
	} );
}

const drawn = ( { q } ) => {
	const el = document.querySelector( q );
	if ( ! el ) {
		return false;
	}
	const r = el.getBoundingClientRect();
	const s = getComputedStyle( el );
	return 'hidden' !== s.visibility && ( r.width > 0 || r.height > 0 || 'contents' === s.display );
};

// False for a value the browser does not take (a token name), which would paint nothing and prove nothing.
const put = ( { q, pseudo, property, value, mark } ) => {
	if ( ! CSS.supports( property, value ) ) {
		return false;
	}
	document.querySelector( q ).setAttribute( mark, '' );
	const style = document.createElement( 'style' );
	style.setAttribute( mark, '' );
	style.textContent = `[${ mark }][${ mark }]${ pseudo || '' } { ${ property }: ${ value } !important; }`;
	document.head.append( style );
	return true;
};

const take = ( mark ) => {
	document.querySelectorAll( `style[${ mark }]` ).forEach( ( s ) => s.remove() );
	document.querySelectorAll( `[${ mark }]` ).forEach( ( e ) => e.removeAttribute( mark ) );
};

// The page's own scripts stop moving it (an auto-playing slider, a ticker, a video), so two pictures differ only by what is put on it.
// The page stays stopped: it is read, never used after.
const freeze = () => {
	const last = window.setTimeout( () => {} );
	for ( let id = 0; id <= last; id++ ) {
		window.clearTimeout( id );
		window.clearInterval( id );
	}
	window.setTimeout = window.setInterval = window.requestAnimationFrame = () => 0;
	document.querySelectorAll( 'video' ).forEach( ( v ) => v.pause() );
};

// Every element's box, and the region the element and what is inside it are painted in (with room for a shadow or an outline).
const boxes = ( { q } ) => {
	const at = ( e ) => e.getBoundingClientRect();
	const all = [ ...document.querySelectorAll( 'body *' ) ].map( ( e ) => {
		const r = at( e );
		return `${ r.x },${ r.y },${ r.width },${ r.height }`;
	} ).join( ';' );
	const el = document.querySelector( q );
	const own = [ el, ...el.querySelectorAll( '*' ) ].map( at ).filter( ( r ) => r.width || r.height );
	const room = 60;
	const x = Math.max( 0, Math.floor( Math.min( ...own.map( ( r ) => r.left ) ) + window.scrollX - room ) );
	const y = Math.max( 0, Math.floor( Math.min( ...own.map( ( r ) => r.top ) ) + window.scrollY - room ) );
	const width = Math.ceil( Math.min( document.documentElement.scrollWidth, Math.max( ...own.map( ( r ) => r.right ) ) + window.scrollX + room ) - x );
	const height = Math.ceil( Math.min( document.documentElement.scrollHeight, Math.max( ...own.map( ( r ) => r.bottom ) ) + window.scrollY + room ) - y );
	return { all, clip: width > 0 && height > 0 ? { x, y, width, height } : null };
};

const shot = ( page, clip ) => page.screenshot( { fullPage: true, ...( clip ? { clip } : {} ), animations: 'disabled', caret: 'hide', timeout: 15000 } );

// A picture the page paints twice running (what a resize set off has landed), or null where it never does.
const steady = async ( page, clip = null ) => {
	let last = await shot( page, clip );
	for ( let i = 0; i < 4; i++ ) {
		const next = await shot( page, clip );
		if ( next.equals( last ) ) {
			return next;
		}
		last = next;
	}
	return null;
};

// page: a Playwright page on the built surface. row: { property, part }; q: the selector that found the element; textAt( width ): the
// draft's value at a width as CSS text, or null where the draft has none there. Leaves the page as it found it (the 1440 viewport).
export async function visibility( page, { q, pseudo = null, property, textAt, raw = null, tree = null, widths = VISIBLE_WIDTHS } ) {
	if ( tree && await otherStructure( page, tree ) ) {
		return 'not comparable';
	}
	if ( INTERACTION.test( property ) ) {
		return 'visible';
	}
	if ( TIMING.test( property ) ) {
		if ( ! ( await page.evaluate( drawn, { q } ) ) && ! ( await page.$( q ) ) ) {
			return 'unjudged';
		}
		if ( await page.evaluate( stateChanges, { q } ) ) {
			return 'visible';
		}
		const timings = await stateTimings( page, q );
		return ! timings.length || timedAs( property, raw ?? textAt( widths[ 0 ] ), timings ) ? 'invisible' : 'visible';
	}
	const size = page.viewportSize();
	await page.evaluate( freeze );
	const still = await page.addStyleTag( { content: STILL } );
	let compared = 0;
	try {
		for ( const width of widths ) {
			const value = textAt( width );
			if ( null === value ) {
				continue;
			}
			await page.setViewportSize( { width, height: size?.height ?? 900 } );
			if ( ! ( await page.evaluate( drawn, { q } ) ) ) {
				continue;
			}
			const ask = { q, pseudo, property, value, mark: MARK };
			const { all, clip } = await page.evaluate( boxes, { q } );
			if ( ! ( await page.evaluate( put, ask ) ) ) {
				return 'unjudged';
			}
			// Where no box moved, only the element's own region can paint differently; else the whole page is compared.
			const region = ( await page.evaluate( boxes, { q } ) ).all === all ? clip : null;
			await page.evaluate( take, MARK );
			const before = await steady( page, region );
			// A page that never paints the same twice cannot be compared.
			if ( ! before ) {
				return 'unjudged';
			}
			await page.evaluate( put, ask );
			const after = await steady( page, region );
			await page.evaluate( take, MARK );
			if ( ! after || ! before.equals( after ) ) {
				return 'visible';
			}
			compared++;
		}
	} finally {
		await still.evaluate( ( el ) => el.remove() );
		size && await page.setViewportSize( size );
	}
	return compared ? 'invisible' : 'unjudged';
}
