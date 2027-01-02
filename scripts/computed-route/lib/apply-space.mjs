// The step for space inside a block. It runs after every other write, so it measures the page as those left it: draft and clone
// parts that stand in the same order are measured pair by pair inside each paired block, a difference over DRAWN_PX is closed on
// the element that holds the space (a setting that paints it, else the block's Custom CSS, never !important), each try is measured
// again in the tab and dropped if it did not move the space towards the draft or moved anything else away from it. Once every view is read,
// all kept rules are judged together in every view (apply-space-close.mjs) before anything is written. The same pass
// closes each paired part's look first (apply-looks.mjs), in the same views and by the same rules.
import fs from 'node:fs';
import path from 'node:path';
import { asDrawn, withDrawings } from './apply-ink.mjs';
import { closeLooks, emptyView, keptStill, lookDiffs, stillOf } from './apply-looks.mjs';
import { absentReveals, openedViews, writeWords } from './apply-space-states.mjs';
import { partners } from './apply-partners.mjs';
import { DRAWN_PX } from '../../parity/lib/visitor-diff.mjs';
import { resolveFinder } from '../../parity/lib/collect.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';
import { primeLive } from '../../parity/lib/prime.mjs';
import { holdPosts, nextStep, sendForm } from '../../parity/lib/visitor-steps.mjs';
import { openDraft, openLive } from './pairs-page.mjs';
import { fontsArrived, onFreshPage } from './page-fonts.mjs';
import { placeholdersGone } from './live-placeholders.mjs';
import { preparedBrowser } from './apply-read.mjs';
import { errorRead } from './apply-probes.mjs';
import { ledgerMatch, ledgerNow } from './apply-ledger.mjs';
import { keepTogether, leftOutIn, leftOutOf, rulesNamed } from './apply-space-close.mjs';
import { otherCopy, partReadings, sideKit, withParts } from './apply-draft-side.mjs';
import { placeBack } from './apply-hold.mjs';
import { mediaRule, scopedCssPuts, TIER_RANGES } from './fill-width-gate.mjs';
import { siteCeiling, workerPool } from './worker-pool.mjs';

export const WIDTHS = [ 1440, 768, 375 ];
const EMPTY_VIEWS = JSON.parse( fs.readFileSync( new URL( '../data/part-live-selectors.json', import.meta.url ), 'utf8' ) ).emptyView;
// The answer a sent form is given in the tab; nothing reaches a server.
const SENT = JSON.stringify( { success: true, submissionId: 1, data: {} } );
// A difference above this is a layout or a wrong pairing, not a space.
const MOST = 48;
const TIER_OF = { 1440: 'desktop', 768: 'tablet', 375: 'mobile' };

// In the page. How an element inside a block is named in the block's Custom CSS.
export const selectorKit = ( root ) => {
	const own = ( e ) => [ ...e.classList ].filter( ( n ) => ! /^(cr-ref-|sgs-c-|is-|has-|js-)/.test( n ) );
	const pick = ( e ) => {
		const names = own( e ).filter( ( n ) => namesPart( e, n ) );
		return names.find( ( n ) => /^sgs-[a-z0-9-]+__/.test( n ) && ! n.includes( '--' ) ) ?? names.find( ( n ) => /^(wc-block-|woocommerce-)/.test( n ) && ! n.includes( '--' ) ) ?? names.find( ( n ) => /^(sgs-|wp-block-)/.test( n ) && ! n.includes( '--' ) ) ?? names[ 0 ];
	};
	// Whether a class names one part of the block. One that says its part does, and so does a library's, which is named inside the part that
	// holds it. Any other (a helper for size, place or paint among them) does only where every element of this kind wearing it is this same part.
	const namesPart = ( e, name ) => {
		if ( e === root || name.includes( '__' ) || ! /^(sgs-|wc-|wp-|woocommerce-)/.test( name ) ) {
			return true;
		}
		const mod = own( e ).find( ( n ) => n.startsWith( `${ name }--` ) );
		return [ ...root.querySelectorAll( `${ e.localName }.${ name }${ mod ? `.${ mod }` : '' }` ) ].every( ( x ) => samePart( e, x ) );
	};
	const holder = ( e ) => e.parentElement?.closest( '[class*="__"]' );
	const partOf = ( e ) => ( e && root.contains( e ) && e !== root ? own( e ).find( ( n ) => n.includes( '__' ) && ! n.includes( '--' ) ) ?? '' : '' );
	const samePart = ( e, x ) => x === e || ( x.localName === e.localName && own( x ).sort().join() === own( e ).sort().join() && x.parentElement.localName === e.parentElement.localName && partOf( holder( x ) ) === partOf( holder( e ) ) );
	const selector = ( e ) => {
		if ( e === root ) {
			return '&';
		}
		const name = pick( e );
		const within = () => selector( e.parentElement ).replace( /^&$/, '' );
		if ( ! name ) {
			// A part whose classes name no part is told by its turn from another kind of part beside it.
			const alike = [ ...e.parentElement.children ].filter( ( x ) => x.localName === e.localName );
			const turn = own( e ).length && ! alike.every( ( x ) => samePart( e, x ) ) ? `:nth-of-type(${ alike.indexOf( e ) + 1 })` : '';
			return `${ within() } > ${ e.tagName.toLowerCase() }${ turn }`.trim();
		}
		// A library's class (an icon set's) is named inside the part that holds it, not across the block.
		// A message line that speaks when something happens (a form's error line) is on the page all the time and empty at rest: its look and
		// space are the words', so its rule leaves the empty line as the block draws it.
		const speaks = e.matches( '[aria-live], [role="alert"], [role="status"]' ) && e.textContent.trim() ? ':not(:empty)' : '';
		return ( /^(sgs-|wc-|wp-|woocommerce-)/.test( name ) ? ownKind( e, name ) : `${ within() } .${ name }`.trim() ) + speaks;
	};
	// A class the block also puts on other kinds of part is narrowed to this part's own kind: its variant class, then its tag. Of several
	// variants the first no other kind wears is taken; where every one is worn by another kind too, the first, with that kind's own left out.
	const ownKind = ( e, name ) => {
		const others = [ ...root.querySelectorAll( `.${ name }` ) ].filter( ( x ) => x !== e );
		const mods = own( e ).filter( ( n ) => n.startsWith( `${ name }--` ) );
		// The other kinds of part the tag does not already tell from this one.
		const kinds = others.filter( ( x ) => x.localName === e.localName && ! samePart( e, x ) );
		const mod = mods.find( ( m ) => ! kinds.some( ( x ) => x.classList.contains( m ) ) ) ?? mods[ 0 ];
		const narrow = mod && others.some( ( x ) => ! x.classList.contains( mod ) );
		const left = narrow ? others.filter( ( x ) => x.classList.contains( mod ) ) : others;
		const theirs = mod ? left.filter( ( x ) => kinds.includes( x ) ).map( ( x ) => own( x ).find( ( n ) => n.startsWith( `${ name }--` ) && ! e.classList.contains( n ) ) ) : [];
		const out = [ ...new Set( theirs.filter( Boolean ) ) ].map( ( n ) => `:not(.${ n })` ).join( '' );
		return `${ left.some( ( x ) => x.localName !== e.localName ) ? e.localName : '' }.${ name }${ narrow ? `.${ mod }` : '' }${ out }`;
	};
	// The framework classes of an element, then of each element holding it: how a ruling names the part and the block that draws it. A part
	// that carries its name only with a variant (`card__cta--primary`) goes by the name.
	const chain = ( e ) => {
		const steps = [];
		for ( let x = e; x && x !== document.body; x = x.parentElement ) {
			steps.push( [ ...new Set( [ ...x.classList ].filter( ( n ) => /^(sgs-|wp-block-)/.test( n ) ).map( ( n ) => ( n.includes( '__' ) ? n.split( '--' )[ 0 ] : n ) ).filter( ( n ) => ! n.includes( '--' ) ) ) ] );
		}
		return steps;
	};
	const variant = ( e ) => {
		for ( let x = e; x && x !== root; x = x.parentElement ) {
			const m = own( x ).find( ( n ) => n.includes( '--' ) );
			if ( m && x !== e ) {
				return `.${ m } `;
			}
		}
		return '';
	};
	return { pick, selector, variant, chain };
};

// In the page. The drawn parts of each root in document order: words (as line boxes, so element type does not matter), fields,
// pictures, painted boxes and written ::before/::after. The elements are kept on the page for candidatesInPage. A root's `want`
// is the words the other side's block draws: a draft element is widened to the box that holds more of them (a block that draws
// its own search box or heading row, where the draft pairs the list alone), and then nothing is measured from its edge. `others` is
// every measured block; a draft root says which of them its clone block `holds`, and what the rest draw is never read as its own.
export const spaceRead = ( { roots, others = [], resolveSrc, kitSrc, sideSrc } ) => {
	// eslint-disable-next-line no-new-func
	const resolve = new Function( `return ${ resolveSrc }` )();
	// eslint-disable-next-line no-new-func
	const side = sideSrc ? new Function( `return ${ sideSrc }` )() : null;
	const LOOKS = [ 'color', 'background-color', 'font-size', 'font-weight', 'font-style', 'letter-spacing', 'line-height', 'text-transform', 'text-decoration-line', 'border-width', 'border-style', 'border-color', 'border-radius', 'box-shadow', 'transform', 'padding', 'min-height', 'width', 'height', 'top', 'left' ];
	const px = ( v ) => parseFloat( v ) || 0;
	const hidden = ( e ) => {
		// A closed disclosure keeps a box for what is inside it and draws none of it.
		if ( ! e.checkVisibility() ) {
			return true;
		}
		for ( let x = e; x && x !== document.documentElement; x = x.parentElement ) {
			const c = getComputedStyle( x );
			if ( 'none' === c.display || +c.opacity < 0.02 ) {
				return true;
			}
		}
		const r = e.getBoundingClientRect();
		// A part parked off the page's side (a form's trap field) is never seen.
		return 'hidden' === getComputedStyle( e ).visibility || r.width <= 1.5 || r.height <= 1.5 || r.right <= 0;
	};
	// A bar fixed to the window and slid out of it is not on show, though it is drawn: its parts are read to be left as they are.
	const parked = ( e ) => {
		for ( let x = e; x && x !== document.documentElement; x = x.parentElement ) {
			if ( 'fixed' === getComputedStyle( x ).position ) {
				const r = x.getBoundingClientRect();
				return r.top >= window.innerHeight - 1 || r.bottom <= 1 || r.left >= window.innerWidth - 1 || r.right <= 1;
			}
		}
		return false;
	};
	// Every copy a draft's loop draws of one element.
	const copies = ( e ) => {
		const host = ( x ) => x.parentElement?.closest( '.sc-host' )?.dataset.scName;
		return e?.dataset.dcTpl ? [ ...document.querySelectorAll( `[data-dc-tpl="${ e.dataset.dcTpl }"]` ) ].filter( ( x ) => host( x ) === host( e ) ) : [ e ];
	};
	// The number a CSS counter shows in an element's pseudo element: the document is walked in order, as the browser counts it (a counter
	// made by a reset is held by the parent of what made it, and one left out of the layout counts nothing).
	const counterAt = ( name, target, at ) => {
		const held = [];
		let found = 0;
		let done = false;
		const amount = ( list, otherwise ) => {
			const words = String( list ).split( /\s+/ );
			const i = words.indexOf( name );
			return i < 0 ? null : ( /^-?\d+$/.test( words[ i + 1 ] ?? '' ) ? Number( words[ i + 1 ] ) : otherwise );
		};
		const count = ( e, pseudo ) => {
			const k = getComputedStyle( e, pseudo || null );
			if ( 'none' === k.display || ( pseudo && /^(none|normal)$/.test( k.content ) ) ) {
				return;
			}
			const holder = pseudo ? e : e.parentElement;
			const list = 'list-item' === name && ! pseudo;
			const reset = amount( k.counterReset, 0 ) ?? ( list && e.matches( 'ol,ul,menu' ) ? ( e.start ?? 1 ) - 1 : null );
			if ( null !== reset ) {
				held.at( -1 )?.holder === holder ? ( held.at( -1 ).value = reset ) : held.push( { holder, value: reset } );
			}
			const step = amount( k.counterIncrement, 1 ) ?? ( list && 'list-item' === k.display ? 1 : null );
			const set = amount( k.counterSet, 0 );
			if ( null !== step || null !== set ) {
				held.length || held.push( { holder, value: 0 } );
				held.at( -1 ).value = set ?? held.at( -1 ).value + step;
			}
			if ( e === target && pseudo === at ) {
				found = held.at( -1 )?.value ?? 0;
				done = true;
			}
		};
		const walk = ( e ) => {
			if ( done || 'none' === getComputedStyle( e ).display ) {
				return;
			}
			count( e, '' );
			count( e, '::before' );
			[ ...e.children ].forEach( walk );
			done || count( e, '::after' );
			while ( ! done && held.at( -1 )?.holder === e ) {
				held.pop();
			}
		};
		walk( document.documentElement );
		return found;
	};
	const numbered = ( n, style ) => {
		if ( 'decimal-leading-zero' === style ) {
			return String( n ).padStart( 2, '0' );
		}
		if ( /-(alpha|latin)$/.test( style ) && n > 0 && n <= 26 ) {
			const letter = String.fromCharCode( 96 + n );
			return style.startsWith( 'upper' ) ? letter.toUpperCase() : letter;
		}
		if ( /-roman$/.test( style ) && n > 0 ) {
			let left = n;
			let roman = '';
			for ( const [ v, l ] of [ [ 1000, 'm' ], [ 900, 'cm' ], [ 500, 'd' ], [ 400, 'cd' ], [ 100, 'c' ], [ 90, 'xc' ], [ 50, 'l' ], [ 40, 'xl' ], [ 10, 'x' ], [ 9, 'ix' ], [ 5, 'v' ], [ 4, 'iv' ], [ 1, 'i' ] ] ) {
				for ( ; left >= v; left -= v ) {
					roman += l;
				}
			}
			return style.startsWith( 'upper' ) ? roman.toUpperCase() : roman;
		}
		return String( n );
	};
	// The words a pseudo element's content writes: its quoted strings, and each counter as the number it shows there. The text after the
	// slash is what a screen reader is told, not what is drawn.
	const writes = ( e, pseudo, content ) => {
		const tokens = String( content ).match( /"(?:[^"\\]|\\.)*"|counters?\((?:"[^"]*"|[^()"])*\)|\/|[^\s"\/]+/g ) ?? [];
		const drawn = tokens.includes( '/' ) ? tokens.slice( 0, tokens.indexOf( '/' ) ) : tokens;
		let counted = false;
		const words = drawn.map( ( t ) => {
			if ( t.startsWith( '"' ) ) {
				return t.slice( 1, -1 );
			}
			const counter = /^counters?\(\s*([^,)\s]+)[^)]*?(?:,\s*([a-z-]+))?\s*\)$/.exec( t );
			counted = counted || !! counter;
			return counter ? numbered( counterAt( counter[ 1 ], e, pseudo ), counter[ 2 ] ?? 'decimal' ) : '';
		} ).join( '' );
		return { words, counted };
	};
	window.__space = window.__space ?? {};
	const out = {};
	let foreign = new Set();
	let mine = new Set();
	// Drawn by another block: inside an element that is foreign here, unless an element this block's own parts were read from comes first.
	const shut = ( e ) => {
		for ( let x = e; x && ! mine.has( x ); x = x.parentElement ) {
			if ( foreign.has( x ) ) {
				return true;
			}
		}
		return false;
	};
	// The rest of each block's draft side (lib/apply-draft-side.mjs): the parts Fill read from elements outside the paired one. Taken for
	// every block before any is read, because another block whose draft element holds one of them does not draw it.
	const claims = new Map();
	for ( const { key, finder, also } of side ? roots : [] ) {
		const paired = also && resolve( finder );
		if ( ! paired ) {
			continue;
		}
		const theirs = new Set( others.filter( ( o ) => o.key !== key ).map( ( o ) => resolve( o.finder ) ).filter( ( e ) => e && e !== paired ) );
		const rivals = ( tpl ) => roots.filter( ( r ) => r.also?.includes( tpl ) ).map( ( r ) => resolve( r.finder ) ).filter( Boolean );
		claims.set( key, side.beside( { root: paired, own: finder.tpl, also: also.map( ( tpl ) => ( { tpl, e: resolve( { tpl } ) } ) ), theirs, rivals } ) );
	}
	const MOVES = /^(transform|translate|rotate|scale|top|left|right|bottom|inset.*|offset.*|margin.*|padding.*|width|height|opacity)$/i;
	const endless = document.getAnimations().filter( ( a ) => 'running' === a.playState && Infinity === a.effect?.getTiming().iterations && a.effect.target ).map( ( a ) => ( { target: a.effect.target, layer: a.effect.pseudoElement, moves: a.effect.getKeyframes().some( ( k ) => Object.keys( k ).some( ( p ) => MOVES.test( p ) ) ) } ) );
	// What tells a field apart: its placeholder or label, else its type, marked so it never counts as a word the visitor reads.
	const cued = ( f ) => f.getAttribute( 'placeholder' ) || f.getAttribute( 'aria-label' ) || `type=${ f.type }`;
	// The words an element draws, as they are read below: each element's own text, and a field's placeholder.
	const said = ( e ) => [ e, ...e.querySelectorAll( '*' ) ].filter( ( x ) => ! foreign.size || ! shut( x ) ).map( ( x ) => ( x.matches( 'input,select,textarea' ) ? cued( x ) : [ ...x.childNodes ].filter( ( n ) => 3 === n.nodeType && n.textContent.trim() ).map( ( n ) => n.textContent ).join( ' ' ) ).replace( /\s+/g, ' ' ).trim().slice( 0, 60 ).toLowerCase() );
	for ( const { key, finder, want = [], as, most = Infinity, swapped, fields = [], holds, parts, also } of roots ) {
		// A word wanted twice (a filter and a card's label) is held only where it is drawn twice.
		const aside = claims.get( key ) ?? [];
		mine = new Set( aside );
		const held = ( e ) => {
			const left = [ e, ...aside.filter( ( x ) => ! e.contains( x ) ) ].flatMap( said );
			return want.filter( ( w ) => left.includes( w ) && left.splice( left.indexOf( w ), 1 ) ).length;
		};
		let root = resolve( finder );
		const paired = root;
		const measured = others.filter( ( o ) => o.key !== key ).map( ( o ) => ( { key: o.key, e: resolve( o.finder ) } ) ).filter( ( o ) => o.e && o.e !== paired );
		foreign = new Set( holds && paired ? measured.filter( ( o ) => ! holds.includes( o.key ) ).flatMap( ( o ) => copies( o.e ) ).filter( ( e ) => ! e.contains( paired ) && ! copies( paired ).includes( e ) ) : [] );
		for ( const [ other, list ] of claims ) {
			other !== key && paired && ! holds?.includes( other ) && list.filter( ( e ) => ! aside.includes( e ) && ! e.contains( paired ) ).forEach( ( e ) => foreign.add( e ) );
		}
		// A form's sent panel stands where its draft element was: the smallest box holding the most of the block's words.
		if ( ! root && swapped ) {
			let best = 1;
			for ( const e of ( document.querySelector( 'main' ) ?? document.body ).querySelectorAll( '*' ) ) {
				const n = e.getClientRects().length && e.getBoundingClientRect().height <= 1.5 * most + 100 ? held( e ) : 0;
				if ( n > best || ( n === best && root?.contains( e ) ) ) {
					[ root, best ] = [ e, n ];
				}
			}
		}
		if ( ! root ) {
			continue;
		}
		// What another measured block draws is that block's to close; a block nobody measures is closed by the one holding it.
		const theirs = new Set( measured.map( ( o ) => o.e ) );
		// Widened within about the block's height; further only to take in a field of the block's that it lacks (a search box drawn beside its list).
		for ( let x = root.parentElement; x && ! x.matches( 'body,.sc-host' ) && held( root ) < want.length && ( x.getBoundingClientRect().height <= 1.5 * most + 100 || fields.some( ( f ) => said( x ).includes( f ) && ! said( root ).includes( f ) ) ); x = x.parentElement ) {
			root = held( x ) > held( root ) ? x : root;
		}
		const items = [];
		const els = [];
		// An element's number is its place among all the root's elements, drawn or not, so a part that comes or goes moves no other's (a
		// style or script element draws nothing and is not counted: the write's own Custom CSS may add one between two readings). Four
		// numbers each: its box, field or picture, its own words, and what each of its two pseudo elements draws.
		const extra = aside.filter( ( e ) => ! root.contains( e ) );
		const tops = [ root, ...extra ];
		const inOrder = ( list ) => [ ...list ].sort( ( p, q ) => ( p.compareDocumentPosition( q ) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1 ) );
		const all = ( e, pick ) => [ e, ...e.querySelectorAll( pick ) ];
		const elements = ( pick ) => inOrder( tops.flatMap( ( e ) => all( e, pick ) ) );
		const order = new Map( elements( '*:not(style,script,template,noscript,link,meta)' ).map( ( e, i ) => [ e, i ] ) );
		const slot = { '::before': 2, '::after': 3 };
		// eslint-disable-next-line no-new-func
		const kitFor = new Function( `return ${ kitSrc }` )();
		const kits = new Map( tops.map( ( t ) => [ t, kitFor( t ) ] ) );
		// A part moved by an animation that never ends, or one that says how something stands now (a count, a saved note): what a reading
		// catches is that moment's, not the part's. The empty view's own words are what the view is opened for. So is a part the page never loaded
		// (lib/live-placeholders.mjs): its placeholder is not it.
		const restless = ( e, pseudo ) => {
			if ( e.closest( '[data-unloaded-part]' ) ) {
				return true;
			}
			if ( e.closest( '[role="status"]' ) && ! ( as && e.closest( as ) ) ) {
				return true;
			}
			return endless.some( ( { target, layer, moves } ) => ( layer ? target === e && layer === pseudo : target === e || ( moves && root.contains( target ) && target.contains( e ) ) ) );
		};
		const clear = ( colour ) => /^rgba\(.*, 0\)$|^transparent$/.test( colour );
		const edged = ( c ) => [ 'Top', 'Right', 'Bottom', 'Left' ].some( ( s ) => px( c[ `border${ s }Width` ] ) > 0 && 'none' !== c[ `border${ s }Style` ] );
		// The ground a block draws on a layer of its own over the whole part (a button's fill), as that layer's pseudo element.
		// Judged by the part's untilted size (an inline part has none, so its place is used).
		const layerOf = ( e, r, c ) => [ '::after', '::before' ].find( ( pseudo ) => {
			const k = getComputedStyle( e, pseudo );
			return '""' === k.content && 'absolute' === k.position && ! clear( k.backgroundColor ) && px( k.width ) >= ( e.clientWidth || r.width - px( c.borderLeftWidth ) - px( c.borderRightWidth ) ) - 1 && px( k.height ) >= ( e.clientHeight || r.height - px( c.borderTopWidth ) - px( c.borderBottomWidth ) ) - 1;
		} );
		// The lines of a part that draws none, where what fills it draws them (the photo in a card's picture frame).
		const edgeOf = ( e, r, c ) => {
			for ( let x = edged( c ) ? null : e; x; ) {
				x = [ ...x.children ].find( ( k ) => {
					const q = k.getBoundingClientRect();
					return [ 'left', 'right', 'top', 'bottom' ].every( ( s ) => Math.abs( q[ s ] - r[ s ] ) <= 1 );
				} );
				if ( x && edged( getComputedStyle( x ) ) ) {
					return x;
				}
			}
			return null;
		};
		// The inks an icon is drawn with: its shapes' lines and fills. Its own `color` may paint nothing.
		const inkOf = ( e ) => [ ...new Set( [ ...e.querySelectorAll( 'path,circle,ellipse,rect,line,polyline,polygon,text' ) ].flatMap( ( s ) => {
			const k = getComputedStyle( s );
			return [ k.stroke, k.fill ].filter( ( v ) => 'none' !== v && ! clear( v ) );
		} ) ) ].join( ' ' );
		// An icon's drawing (lib/apply-ink.mjs): the svg as it is painted, or the address of the svg file; `boxed` where it draws a tile.
		const drawingOf = ( e, r, c ) => {
			if ( Math.max( r.width, r.height ) > 64 ) {
				return {};
			}
			const boxed = ! clear( c.backgroundColor ) || 'none' !== c.backgroundImage || edged( c );
			if ( 'img' === e.localName ) {
				const src = e.currentSrc || e.src || '';
				return /\.svg(?:[?#]|$)|^data:image\/svg\+xml/i.test( src ) ? { file: src, boxed } : {};
			}
			if ( 'svg' !== e.localName ) {
				return {};
			}
			const copy = e.cloneNode( true );
			const own = [ e, ...e.querySelectorAll( '*' ) ];
			[ copy, ...copy.querySelectorAll( '*' ) ].forEach( ( x, i ) => [ 'fill', 'stroke', 'stroke-width', 'vector-effect' ].forEach( ( p ) => x.setAttribute( p, getComputedStyle( own[ i ] ).getPropertyValue( p ) ) ) );
			return { markup: new XMLSerializer().serializeToString( copy ), boxed };
		};
		const add = ( e, kind, name, r, extra = {} ) => {
			let nested = false;
			for ( let x = e; x && ! tops.includes( x ); x = x.parentElement ) {
				nested = nested || theirs.has( x );
			}
			// A selector is named inside the element of the block's draft side that holds the part.
			const kit = kits.get( tops.find( ( t ) => t.contains( e ) ) );
			els.push( { e, pseudo: extra.pseudo ?? '', kind } );
			const c = getComputedStyle( e, extra.pseudo || null );
			const sel = kit.selector( e ) + ( extra.pseudo ?? '' );
			// A part a form marks as wrong is named with that state, so its look is written for that state alone.
			const field = e.closest( '.sgs-form-field' );
			const wrong = field !== e && field?.querySelector( '[aria-invalid="true"]' );
			const layer = 'box' === kind ? layerOf( e, r, c ) : null;
			const edge = 'box' === kind ? edgeOf( e, r, c ) : null;
			const drawn = ( prop ) => {
				if ( layer && 'background-color' === prop ) {
					return getComputedStyle( e, layer );
				}
				return edge && /^border-(width|style|color)$/.test( prop ) ? getComputedStyle( edge ) : c;
			};
			const look = Object.fromEntries( LOOKS.map( ( prop ) => [ prop, drawn( prop ).getPropertyValue( prop ) ] ) );
			const drawing = {};
			if ( 'picture' === kind ) {
				look.color = inkOf( e );
				Object.assign( drawing, drawingOf( e, r, c ) );
			}
			const said = e.innerText ?? e.textContent;
			const link = 'box' === kind ? e.querySelector( 'a[href]' ) : null;
			// A box is named by its first letters without the spaces: those between its parts are the markup's, not the visitor's.
			const tidy = ( v ) => String( v ).replace( /\s+/g, 'box' === kind ? '' : ' ' ).trim().slice( 0, 60 );
			// The accessible name a part with no words carries (a swatch's colour), which tells it from its neighbours.
			const label = extra.pseudo ? '' : ( e.getAttribute( 'aria-label' ) || e.getAttribute( 'title' ) || '' ).trim();
			items.push( { ...( label ? { label } : {} ), no: 4 * order.get( e ) + ( slot[ extra.pseudo ] ?? ( 'words' === kind ? 1 : 0 ) ), kind, name: tidy( name ), ...( 'field' === kind ? { cue: tidy( extra.cue ) } : {} ), x: r.x, y: r.y + window.scrollY, w: r.width, h: r.height, lh: extra.lh ?? 0, nested, parked: parked( e ), look, sel, chain: kit.chain( e ), ...( restless( e, extra.pseudo ) ? { restless: true } : {} ), tag: e.tagName.toLowerCase(),
				variant: e === root ? '' : kit.variant( e ), state: wrong ? `${ field === root ? '&' : '.sgs-form-field' }:has([aria-invalid="true"]) ` : '', top: e === root, part: e === root ? 'root' : kit.pick( e ) ?? '',
				...( as && e.closest( as ) ? { as: 'the empty view' } : {} ),
				...drawing,
				...( layer ? { layer } : {} ),
				...( edge ? { edge: { sel: kit.selector( edge ), variant: kit.variant( edge ), part: kit.pick( edge ) ?? '' } } : {} ),
				...( 'box' === kind && ! extra.pseudo ? { text: said.replace( /\s+/g, ' ' ).trim(), link: link ? { href: link.getAttribute( 'href' ), label: link.textContent.trim() } : null } : {} ) } );
		};
		for ( const e of elements( '*' ) ) {
			if ( /^(SCRIPT|STYLE|NOSCRIPT|OPTION|TEMPLATE)$/.test( e.tagName ) || ( e.closest( 'svg' ) && 'svg' !== e.tagName ) || hidden( e ) || shut( e ) ) {
				continue;
			}
			const c = getComputedStyle( e );
			const r = e.getBoundingClientRect();
			const layer = layerOf( e, r, c );
			const painted = ! clear( c.backgroundColor ) || edged( c ) || 'none' !== c.boxShadow || layer;
			if ( e.matches( 'input:not([type=hidden]),select,textarea' ) ) {
				// A control is named by the words it shows: a button's own, a typed field's placeholder; a drop-down shows its choice, so none.
				// `cue` is what tells the block's own element apart (below), shown or not.
				const shown = e.matches( 'input[type=submit],input[type=button],input[type=reset]' ) ? e.value : ( ! e.matches( 'select' ) && e.getAttribute( 'placeholder' ) ) || '';
				add( e, 'field', shown, r, { cue: cued( e ) } );
			} else if ( e.matches( 'svg,img,video,iframe' ) ) {
				add( e, 'picture', e.getAttribute( 'alt' ) || '', r );
			} else if ( painted ) {
				// A small empty dot or knob placed on its own is a mark, as one a pseudo element draws is.
				const dot = 'absolute' === c.position && ! e.children.length && ! e.textContent.trim() && r.width <= 32 && r.height <= 32;
				add( e, dot ? 'mark' : 'box', e.textContent, r );
			}
			const words = [ ...e.childNodes ].filter( ( n ) => 3 === n.nodeType && n.textContent.trim() );
			if ( words.length ) {
				const rects = words.flatMap( ( n ) => {
					const range = document.createRange();
					// From the first letter to the last: a space typed before a word (a draft's " *") is space, not the word.
					range.setStart( n, n.textContent.search( /\S/ ) );
					range.setEnd( n, n.textContent.trimEnd().length );
					return [ ...range.getClientRects() ];
				} ).filter( ( q ) => q.width > 1 );
				if ( rects.length ) {
					// `normal` draws the text's own box: the height read is the line height.
					const lh = px( c.lineHeight ) || rects[ 0 ].height;
					const lead = ( lh - rects[ 0 ].height ) / 2;
					const top = Math.min( ...rects.map( ( q ) => q.top ) ) - lead;
					const left = Math.min( ...rects.map( ( q ) => q.left ) );
					add( e, 'words', words.map( ( n ) => n.textContent ).join( ' ' ), { x: left, y: top, width: Math.max( ...rects.map( ( q ) => q.right ) ) - left, height: Math.max( ...rects.map( ( q ) => q.bottom ) ) + lead - top }, { lh } );
				}
			}
			for ( const pseudo of [ '::before', '::after' ] ) {
				const k = getComputedStyle( e, pseudo );
				const { words: said, counted } = writes( e, pseudo, k.content );
				// A dot or knob drawn by a pseudo element alone: its look is compared, its place among the words is not.
				if ( pseudo !== layer && '""' === k.content && 'absolute' === k.position && px( k.width ) >= 1 && px( k.height ) >= 1 && ! clear( k.backgroundColor ) ) {
					add( e, 'mark', '', { x: r.x + px( k.left ), y: r.y + px( k.top ), width: px( k.width ), height: px( k.height ) }, { pseudo } );
				}
				// One or two characters are a mark of decoration, unless they are a counter's number, which is a word the draft types out.
				if ( said.trim().length < ( counted ? 1 : 3 ) || 'block' !== k.display ) {
					continue;
				}
				const h = px( k.height );
				const y = '::after' === pseudo ? r.bottom - px( c.paddingBottom ) - px( c.borderBottomWidth ) - px( k.marginBottom ) - h : r.top + px( c.borderTopWidth ) + px( c.paddingTop ) + px( k.marginTop );
				add( e, 'words', said, { x: r.x, y, width: r.width, height: h }, { lh: px( k.lineHeight ), pseudo } );
			}
		}
		window.__space[ key ] = { root, els };
		root.setAttribute( 'data-sgs-space', key );
		const q = root.getBoundingClientRect();
		const own = getComputedStyle( root );
		// The box round every element of the block's draft side; where it is not the paired element's, nothing is measured from its edge.
		const boxes = tops.map( ( e ) => e.getBoundingClientRect() ).filter( ( b ) => b.width && b.height );
		const [ left, top ] = [ 'left', 'top' ].map( ( s ) => Math.min( ...( extra.length ? boxes : [ q ] ).map( ( b ) => b[ s ] ) ) );
		const [ right, bottom ] = [ 'right', 'bottom' ].map( ( s ) => Math.max( ...( extra.length ? boxes : [ q ] ).map( ( b ) => b[ s ] ) ) );
		out[ key ] = { root: { x: left, y: top + window.scrollY, w: right - left, h: bottom - top }, wide: root !== paired || extra.length > 0,
			...( side && parts ? { drew: side.drawn( root, parts, theirs ) } : {} ),
			// A block that paints no box of its own: a visitor sees where its words stand in the block round it, never its edges.
			bare: clear( own.backgroundColor ) && 'none' === own.backgroundImage && ! edged( own ) && 'none' === own.boxShadow && ! layerOf( root, q, own ),
			inside: Object.fromEntries( measured.filter( ( o ) => o.e !== root && o.e.contains( root ) ).map( ( o ) => [ o.key, { y: o.e.getBoundingClientRect().y + window.scrollY, h: o.e.getBoundingClientRect().height } ] ) ),
			 items, holds: measured.filter( ( o ) => root.contains( o.e ) ).map( ( o ) => o.key ) };
	}
	return out;
};

const holds = ( o, i ) => i.x >= o.x - 1 && i.y >= o.y - 1 && i.x + i.w <= o.x + o.w + 1 && i.y + i.h <= o.y + o.h + 1;
const beside = ( a, b ) => {
	if ( b.y >= a.y + a.h - 1.5 ) {
		return 'y';
	}
	return b.x >= a.x + a.w - 1.5 && b.y < a.y + a.h && a.y < b.y + b.h ? 'x' : null;
};

// Every space inside one root that both sides draw, and every paired part's size, as { id: how far the clone is from the draft }.
// `fix` names the spaces worth closing: over DRAWN_PX, between parts of one line height (a taller line is not a space); a space from the top
// of a box, and one between two parts side by side, also between parts of one size.
export function spaceDiffs( from, to ) {
	const [ draft, clone ] = asDrawn( from, to ).map( ( read ) => ( { ...read, items: read.items.map( ( it, at ) => ( { ...it, at } ) ).filter( ( i ) => 'mark' !== i.kind && ! i.top && ! i.parked ) } ) );
	const named = ( items ) => items.map( ( it, i ) => ( { ...it, i: it.at ?? i, no: it.no ?? it.at ?? i, region: 'page', name: `${ it.kind }:${ it.name }` } ) );
	const pairs = partners( named( draft.items ), named( clone.items ), [ draft.root, clone.root ] ).pairs.filter( ( p ) => ! p.some( ( i ) => i.restless ) ).sort( ( p, q ) => p[ 0 ].i - q[ 0 ].i );
	const top = [ { ...draft.root, i: -1, no: -1 }, { ...clone.root, i: -1, no: -1 } ];
	const paired = [ new Set( pairs.map( ( p ) => p[ 0 ].i ) ), new Set( pairs.map( ( p ) => p[ 1 ].i ) ) ];
	const alone = [ draft.items.map( ( it ) => ( { ...it, i: it.at } ) ).filter( ( it ) => ! paired[ 0 ].has( it.i ) ), clone.items.map( ( it ) => ( { ...it, i: it.at } ) ).filter( ( it ) => ! paired[ 1 ].has( it.i ) ) ];
	// A part one side draws alone inside a space makes it no space to compare.
	const clear = ( from, to ) => [ 0, 1 ].every( ( side ) => ! alone[ side ].some( ( it ) => it.y >= from[ side ] - 1 && it.y + it.h <= to[ side ] + 1 ) );
	const sized = ( [ d, c ], axis ) => d.i < 0 || ( Math.abs( d.h - c.h ) <= DRAWN_PX && Math.abs( d.lh - c.lh ) <= DRAWN_PX && ( 'y' === axis || Math.abs( d.w - c.w ) <= 3 ) );
	// Two parts one above the other: the space runs between their facing edges, so their own heights say nothing about it.
	const lined = ( [ d, c ] ) => Math.abs( d.lh - c.lh ) <= DRAWN_PX;
	// An icon stands by its middle, whatever size each side draws it.
	const middle = ( c, i ) => ( 'picture' === c.kind ? i.h / 2 : 0 );
	// The smallest block both sides draw round this one; with none, the page.
	const around = draft.bare && clone.bare ? Object.keys( draft.inside ?? {} ).filter( ( k ) => clone.inside?.[ k ] ).sort( ( p, q ) => draft.inside[ p ].h - draft.inside[ q ].h )[ 0 ] : undefined;
	const place = ( d, c ) => ( ! draft.bare || ! clone.bare ? undefined : { held: !! around, off: Math.abs( d.y - ( draft.inside?.[ around ]?.y ?? 0 ) - c.y + ( clone.inside?.[ around ]?.y ?? 0 ) ) } );
	const spaces = [];
	const sizes = {};
	pairs.forEach( ( B, k ) => {
		const [ d, c ] = B;
		sizes[ `w${ d.no }` ] = Math.abs( d.w - c.w );
		sizes[ `h${ d.no }` ] = Math.abs( d.h - c.h );
		if ( c.nested ) {
			return;
		}
		const before = [ top, ...pairs.slice( 0, k ) ].filter( ( [ , a ] ) => ! a.nested );
		// The box a part stands in is the smallest one holding it, drawn before it or under it (a field behind its own icon). A box that holds
		// a part above this one on one side alone is not the same place on both, so the next larger box is taken.
		const area = ( [ e ] ) => e.w * e.h;
		const above = pairs.filter( ( o ) => o !== B && ! o[ 1 ].nested && o[ 0 ].y <= d.y && o[ 1 ].y <= c.y );
		const samePlace = ( o ) => above.every( ( q ) => q === o || holds( o[ 0 ], q[ 0 ] ) === holds( o[ 1 ], q[ 1 ] ) );
		const outer = pairs.filter( ( o ) => o !== B && ! o[ 1 ].nested && area( o ) > area( B ) && holds( o[ 0 ], d ) && holds( o[ 1 ], c ) && samePlace( o ) ).sort( ( p, q ) => area( p ) - area( q ) )[ 0 ] ?? top;
		// A neighbour is a part above this one or beside it in the same box, never one drawn over the same line, and it is taken whole: never a
		// word inside another box.
		const inside = before.slice( 1 ).filter( ( o ) => o !== outer && beside( o[ 0 ], d ) && holds( outer[ 0 ], o[ 0 ] ) && holds( outer[ 1 ], o[ 1 ] ) && ! holds( o[ 0 ], d ) && ! holds( d, o[ 0 ] ) && ! holds( o[ 1 ], c ) && ! holds( c, o[ 1 ] ) );
		const near = [ ...inside ].reverse().find( ( [ e, a ], n, list ) => ! list.some( ( [ o, q ] ) => o !== e && holds( o, e ) && holds( q, a ) && ! holds( e, o ) ) );
		// With no neighbour above it in its box, the space over a part is that box's own inside space.
		// A part beside another in the block's own box is placed by that neighbour: its own distance from the top adds up every space above it.
		if ( ( ! near || 'y' !== beside( near[ 0 ], d ) ) && ! ( outer === top && ( draft.wide || ( near && 'x' === beside( near[ 0 ], d ) ) ) ) ) {
			spaces.push( { a: outer, b: B, axis: 'y', mode: 'inset', place: outer === top ? place( d, c ) : undefined, draft: d.y + middle( c, d ) - outer[ 0 ].y, clone: c.y + middle( c, c ) - outer[ 1 ].y, guard: ( 'picture' === c.kind || sized( B, 'y' ) ) && clear( [ outer[ 0 ].y, outer[ 1 ].y ], [ d.y, c.y ] ) } );
		}
		const axis = near ? beside( near[ 0 ], d ) : null;
		// Two parts side by side stay as level with each other as the draft has them.
		if ( 'x' === axis && 'x' === beside( near[ 1 ], c ) ) {
			sizes[ `level${ near[ 0 ].no }>${ d.no }` ] = Math.abs( d.y - near[ 0 ].y - c.y + near[ 1 ].y );
		}
		// A part stands over another only where they share a column. Where the one drawn last above does not (a mark in a corner), the space
		// runs from the lowest edge of everything above, on each side by its own lowest.
		let pair = near;
		let from = near;
		if ( 'y' === axis && ( d.x >= near[ 0 ].x + near[ 0 ].w - 1.5 || near[ 0 ].x >= d.x + d.w - 1.5 ) ) {
			const over = inside.filter( ( [ e, a ] ) => 'y' === beside( e, d ) && 'y' === beside( a, c ) );
			const lowest = ( side ) => [ ...over ].sort( ( p, q ) => q[ side ].y + q[ side ].h - p[ side ].y - p[ side ].h )[ 0 ];
			if ( over.length ) {
				pair = lowest( 1 );
				from = [ lowest( 0 )[ 0 ], pair[ 1 ] ];
			}
		}
		if ( axis && beside( pair[ 1 ], c ) === axis ) {
			const gap = ( a, b ) => ( 'y' === axis ? b.y - a.y - a.h : b.x - a.x - a.w );
			spaces.push( { a: pair, b: B, axis, mode: 'gap', draft: gap( from[ 0 ], d ), clone: gap( from[ 1 ], c ), guard: ( 'y' === axis ? lined( pair ) && lined( B ) : sized( pair, axis ) && sized( B, axis ) ) && ( 'x' === axis || clear( [ from[ 0 ].y + from[ 0 ].h, from[ 1 ].y + from[ 1 ].h ], [ d.y, c.y ] ) ) } );
		}
	} );
	const list = spaces.map( ( s ) => ( { id: `${ s.mode }${ s.axis }${ s.a[ 0 ].no }>${ s.b[ 0 ].no }`, a: s.a[ 1 ].i, b: s.b[ 1 ].i, of: [ s.a[ 1 ].no, s.b[ 1 ].no ], axis: s.axis, place: s.place, mode: s.mode, delta: s.draft - s.clone, guard: s.guard, art: [ s.a, s.b ].some( ( [ , c ] ) => /^(box|picture):$/.test( c.name ) ), said: `${ s.a[ 0 ].name ?? 'top' } > ${ s.b[ 0 ].name }` } ) );
	return {
		// Spaces between words come first: an icon or an empty box centred beside text moves when the text is put right.
		fix: list.filter( ( s ) => s.guard && Math.abs( s.delta ) > DRAWN_PX && Math.abs( s.delta ) <= MOST ).sort( ( p, q ) => p.art - q.art ),
		still: stillOf( to, paired[ 1 ] ),
		off: { ...sizes, ...Object.fromEntries( list.map( ( s ) => [ s.id, Math.abs( s.delta ) ] ) ) },
		delta: Object.fromEntries( list.map( ( s ) => [ s.id, s.delta ] ) ),
		place: Object.fromEntries( list.filter( ( s ) => s.place ).map( ( s ) => [ s.id, s.place ] ) ),
		art: new Set( list.filter( ( s ) => s.art ).map( ( s ) => s.id ) ),
	};
}

// Whether a try takes a word away from where the draft stands it. The space over the first words of a block that paints no box is
// measured from an edge nobody sees: a draft's menu may fill its header and centre its words where ours is as tall as the words
// and is centred itself. On the page alone, where everything above adds up, only words that stand right are held.
const movedOff = ( was, now ) => !! was && ( ! now || now.off > was.off + DRAWN_PX ) && ( was.held || was.off <= DRAWN_PX );

// Whether a try is kept: the space moved towards the draft and nothing else (a space or a part's size) moved away from it.
export function better( was, now, id ) {
	return ! movedOff( was.place?.[ id ], now.place?.[ id ] ) && undefined !== now.off[ id ] && keptStill( was.still, now.still ) && now.off[ id ] <= was.off[ id ] - PX_TOL && Object.keys( was.off ).every( ( k ) => ( was.art?.has( k ) && ! was.art.has( id ) ) || undefined !== now.off[ k ] && now.off[ k ] <= was.off[ k ] + DRAWN_PX );
}

// How far all the spaces and sizes `was` holds are from the draft together in `now`, each counted to MOST at most.
const together = ( was, now ) => Object.keys( was.off ).reduce( ( sum, k ) => sum + Math.min( MOST, now.off[ k ] ?? MOST ), 0 );

// In the page. The declarations that could hold the space between two parts, the likeliest first: what already sets space on the
// facing sides, a doubled line, the parent's gap, then a margin on either neighbour, and where another sheet forces the space over a part,
// a margin from zero on the first part inside it: two margins that touch add up. `forced` is the forcing rule a declaration stands against.
export const candidatesInPage = ( { key, a, b, axis, mode, delta, kitSrc, held = [] } ) => {
	const store = window.__space[ key ];
	const { root } = store;
	const px = ( v ) => parseFloat( v ) || 0;
	const B = store.els[ b ];
	const A = a < 0 ? { e: root, pseudo: '', kind: 'root' } : store.els[ a ];
	const [ start, end ] = 'y' === axis ? [ 'top', 'bottom' ] : [ 'left', 'right' ];
	let lca = A.e;
	while ( lca !== root && ( ! lca.contains( B.e ) || ( 'gap' === mode && ( lca === A.e || lca === B.e ) ) ) ) {
		lca = lca.parentElement;
	}
	const upTo = ( from ) => {
		const list = [];
		for ( let x = from; x && x !== lca && lca.contains( x ); x = x.parentElement ) {
			list.push( x );
		}
		return list;
	};
	// eslint-disable-next-line no-new-func
	const { pick, selector, variant, chain } = new Function( `return ${ kitSrc }` )()( root );
	const out = [];
	// The last `!important` rule of the page's sheets that sets this property on this part, as it is written.
	const forcedBy = ( e, prop ) => {
		let found = '';
		const walk = ( list ) => [ ...list ].forEach( ( r ) => {
			if ( ( r.media && ! window.matchMedia( r.media.mediaText ).matches ) || ( 'CSSSupportsRule' === r.constructor.name && ! CSS.supports( r.conditionText ) ) ) {
				return;
			}
			if ( r.selectorText && 'important' === r.style.getPropertyPriority( prop ) && e.matches( r.selectorText ) ) {
				found = `${ r.selectorText }{${ prop }:${ r.style.getPropertyValue( prop ) } !important}`;
			}
			r.cssRules && walk( r.cssRules );
		} );
		for ( const sheet of document.styleSheets ) {
			let list = [];
			try {
				list = sheet.cssRules;
			} catch {
				// A sheet of another host cannot be read.
			}
			walk( list );
		}
		return found;
	};
	// The elements (and drawn pseudo element) a selector of this block's Custom CSS reaches, as one string; '' where it reaches none.
	const at = new Map( [ root, ...root.querySelectorAll( '*' ) ].map( ( x, i ) => [ x, i ] ) );
	const reached = new Map();
	const reach = ( selector ) => {
		if ( ! reached.has( selector ) ) {
			const [ pseudo = '' ] = /::[a-z-]+$/.exec( selector ) ?? [];
			const base = selector.slice( 0, selector.length - pseudo.length );
			let found = [];
			try {
				found = '&' === base ? [ root ] : [ ...root.querySelectorAll( `:scope ${ base }` ) ];
			} catch {
				// A selector this cannot ask for is only ever its own spelling.
			}
			reached.set( selector, found.length ? `${ pseudo }|${ found.map( ( x ) => at.get( x ) ) }` : '' );
		}
		return reached.get( selector );
	};
	// A declaration that reaches exactly what a rule already on the page reaches, for the same property, is that rule: it takes its
	// selector, so one correction is never held, judged or written under two.
	const named = ( sel, prop ) => {
		const same = held.filter( ( r ) => r.prop === prop );
		return ( same.length && reach( sel ) && same.find( ( r ) => reach( r.selector ) === reach( sel ) )?.selector ) || sel;
	};
	const push = ( e, prop, value, pseudo = '' ) => {
		if ( ! Number.isFinite( value ) || ( /padding|gap|border/.test( prop ) && value < 0 ) ) {
			return;
		}
		const sel = selector( e ) + pseudo;
		const v = Math.round( value * 2 ) / 2;
		const part = e === root ? 'root' : pick( e ) ?? '';
		const forced = pseudo ? '' : forcedBy( e, prop );
		const rule = { prop, value: v, part, chain: chain( e ), ...( forced ? { forced } : {} ) };
		out.push( { selector: named( sel, prop ), ...rule } );
		variant( e ) && out.push( { selector: named( variant( e ) + sel, prop ), ...rule } );
	};
	const margin = ( e, side, pseudo = '' ) => px( getComputedStyle( e, pseudo || null ).getPropertyValue( `margin-${ side }` ) );
	const pad = ( e, side ) => px( getComputedStyle( e ).getPropertyValue( `padding-${ side }` ) );
	const line = ( e, side ) => px( getComputedStyle( e ).getPropertyValue( `border-${ side }-width` ) );
	const down = upTo( B.e );
	const up = A.e === lca ? [] : upTo( A.e );
	if ( 'inset' === mode ) {
		for ( const e of down ) {
			margin( e, 'top' ) && push( e, 'margin-top', margin( e, 'top' ) + delta );
			push( e, 'margin-top', margin( e, 'top' ) + delta );
			push( e, 'padding-bottom', pad( e, 'bottom' ) - 2 * delta );
			push( e, 'margin-top', margin( e, 'top' ) + 2 * delta );
		}
		push( lca, 'padding-top', pad( lca, 'top' ) + delta );
		return out;
	}
	if ( B.pseudo ) {
		push( B.e, `margin-${ start }`, margin( B.e, start, B.pseudo ) + delta, B.pseudo );
	}
	// A line drawn twice over (a box's and its first row's) is one line in the draft: the outer one goes.
	const doubled = down.filter( ( e ) => line( e, start ) > 0 );
	delta < 0 && doubled.length > 1 && push( doubled[ doubled.length - 1 ], `border-${ start }-width`, 0 );
	for ( const [ list, side, el ] of [ [ down, start, B ], [ up, end, A ] ] ) {
		for ( const e of list ) {
			margin( e, side ) && push( e, `margin-${ side }`, margin( e, side ) + delta );
			// A painted part's own padding is inside it, not in the space.
			pad( e, side ) && ! ( e === el.e && 'words' !== el.kind ) && push( e, `padding-${ side }`, pad( e, side ) + delta );
		}
	}
	const gapProp = 'y' === axis ? 'row-gap' : 'column-gap';
	const style = getComputedStyle( lca );
	if ( /flex|grid/.test( style.display ) && px( style.getPropertyValue( gapProp ) ) ) {
		push( lca, gapProp, px( style.getPropertyValue( gapProp ) ) + delta );
	}
	const next = down[ down.length - 1 ];
	const last = up[ up.length - 1 ];
	next && push( next, `margin-${ start }`, margin( next, start ) + delta );
	'y' === axis && down.forEach( ( e, i ) => {
		const first = down[ i - 1 ] ?? e.firstElementChild;
		first && ( forcedBy( e, 'margin-top' ) || forcedBy( e, 'padding-top' ) ) && push( first, 'margin-top', margin( first, 'top' ) + delta );
	} );
	last && push( last, `margin-${ end }`, margin( last, end ) + delta );
	return out;
};

export const declaration = ( r ) => `${ r.prop }:${ r.value }${ 'number' === typeof r.value && r.value ? 'px' : '' }`;
export const ruleText = ( r ) => `${ r.selector }{${ declaration( r ) }}`;

// In the page. The tried rules as the block will print them: its scope class repeated five times (includes/custom-css.php).
export const injectInPage = ( { rules } ) => {
	let sheet = document.getElementById( 'sgs-space-try' );
	if ( ! sheet ) {
		sheet = document.createElement( 'style' );
		sheet.id = 'sgs-space-try';
		document.body.append( sheet );
	}
	// A look read while it is still easing into place is neither side's: nothing eases in the tab that measures.
	sheet.textContent = '*,*::before,*::after{transition:none !important}\n' + rules.map( ( r ) => {
		const scope = `[data-sgs-space="${ r.key }"]`.repeat( 5 );
		return `${ r.selector.startsWith( '&' ) ? r.selector.replace( '&', scope ) : `${ scope } ${ r.selector }` }{${ r.prop }:${ r.value }${ 'number' === typeof r.value && r.value ? 'px' : '' }}`;
	} ).join( '\n' );
};

// Closes the looks and spaces of one view (a page at one width in one state). `rules` holds what earlier views kept and is
// appended to; `measure` only reads how far the page is from the draft. `atRest` (the draft's reading at rest, per root) is given
// for the view a search with nothing to show draws; `words` then holds the settings its words go to.
// `measured` is every block measured on the page, those `roots` leaves out included, so that no block takes over another's parts.
// `drafts` is this view's draft reading once it has been made: no rule is ever put on the draft, so every judgement of the view holds
// against that one reading, and what the draft does by itself (a slider on a timer) counts the same every time.
export async function closeSpaces( { draft, live, roots, measured = roots, rules, atRest, links, ruled = () => false, log = () => {}, measure = false, drafts: held } ) {
	const resolveSrc = resolveFinder.toString();
	const kitSrc = selectorKit.toString();
	const read = async ( page, arg ) => withDrawings( page, await page.evaluate( spaceRead, arg ) );
	const sideSrc = `( ${ sideKit.toString() } )( ${ otherCopy.toString() } )`;
	const readLive = ( list ) => read( live, { roots: list.map( ( r ) => ( { key: r.key, finder: r.live, as: r.empty?.part, parts: r.parts } ) ), others: measured.map( ( r ) => ( { key: r.key, finder: r.live } ) ), resolveSrc, kitSrc, sideSrc } );
	await draft.evaluate( injectInPage, { rules: [] } );
	await live.evaluate( injectInPage, { rules } );
	const absent = await absentReveals( draft, measured );
	[ roots, measured ] = [ roots, measured ].map( ( list ) => list.filter( ( r ) => ! absent.has( r.key ) ) );
	// A page's blocks are marked by its first reading, and a rule acts on a marked block alone: a new page is read once before it counts.
	rules.length && ! await live.evaluate( () => !! window.__space ) && await live.evaluate( spaceRead, { roots: roots.map( ( r ) => ( { key: r.key, finder: r.live } ) ), resolveSrc, kitSrc } );
	const lives = await readLive( roots );
	const drafts = held ?? await read( draft, { roots: roots.map( ( r ) => ( { key: r.key, finder: r.draft, most: lives[ r.key ]?.root.h, swapped: 'sgs/form' === r.block, fields: ( lives[ r.key ]?.items ?? [] ).filter( ( i ) => 'field' === i.kind ).map( ( i ) => ( i.cue ?? i.name ).toLowerCase() ), holds: lives[ r.key ]?.holds, also: lives[ r.key ]?.drew, want: ( lives[ r.key ]?.items ?? [] ).filter( ( i ) => ! i.parked && ( 'words' === i.kind || 'field' === i.kind ) ).map( ( i ) => ( i.cue ?? i.name ).toLowerCase() ).filter( ( w ) => w.length > 2 ) } ) ), others: measured.map( ( r ) => ( { key: r.key, finder: r.draft } ) ), resolveSrc, kitSrc, sideSrc } );
	const kept = [];
	const words = {};
	const drawn = ( read ) => read.items.some( ( i ) => ! i.top && ! i.parked );
	const empty = roots.filter( ( r ) => drafts[ r.key ] && lives[ r.key ] && drawn( drafts[ r.key ] ) !== drawn( lives[ r.key ] ) ).map( ( r ) => ( { key: r.key, side: drawn( drafts[ r.key ] ) ? 'clone' : 'draft' } ) );
	measure || empty.forEach( ( e ) => log( `${ e.key }: nothing of it is drawn in the ${ e.side }, so it is not compared` ) );
	for ( const root of roots ) {
		const d = drafts[ root.key ];
		if ( ! d || ! lives[ root.key ] ) {
			continue;
		}
		if ( atRest?.[ root.key ] && root.empty ) {
			const found = emptyView( { draft: d, clone: lives[ root.key ], atRest: atRest[ root.key ], spec: root.empty, links } );
			found.length && ( words[ root.key ] = found );
		}
		if ( measure ) {
			continue;
		}
		// A part borrowed for its spacing alone says nothing about looks.
		if ( ! root.borrowed ) {
			const attempt = async ( list ) => {
				await live.evaluate( injectInPage, { rules: list } );
				return ( await readLive( [ root ] ) )[ root.key ];
			};
			const looks = await closeLooks( { key: root.key, draft: d, live: lives[ root.key ], rules, attempt, ruled: ( rule ) => ruled( root, rule ) } );
			kept.push( ...looks.kept.map( ( { said, from, id, on, ...rule } ) => ( { rule, said, from, id, on } ) ) );
			lives[ root.key ] = looks.read;
			looks.stays.forEach( ( f ) => log( `${ root.key }: ${ f.item.name } ${ f.prop } stays ${ f.from }, the draft has ${ f.value }` ) );
			looks.alone.forEach( ( name ) => log( `${ root.key }: no partner in the draft for ${ name }` ) );
		}
		const tried = new Set();
		const beaten = new Set();
		let now = spaceDiffs( d, lives[ root.key ] );
		for ( let round = 0; round < 40; round++ ) {
			const space = now.fix.find( ( s ) => ! tried.has( s.id ) );
			if ( ! space ) {
				break;
			}
			const candidates = await live.evaluate( candidatesInPage, { key: root.key, a: space.a, b: space.b, axis: space.axis, mode: space.mode, delta: space.delta, kitSrc, held: rules.filter( ( r ) => r.key === root.key ).map( ( { selector, prop } ) => ( { selector, prop } ) ) } );
			// The first try that closes the space is taken; with none, the one that brings it nearest.
			let best = null;
			for ( const c of candidates ) {
				const { forced, ...rule } = { ...c, key: root.key };
				const same = rules.find( ( r ) => r.key === rule.key && r.selector === rule.selector && r.prop === rule.prop );
				// A rule an earlier view kept stays as that view needs it.
				if ( ( same && ! kept.some( ( k ) => k.rule === same ) ) || ruled( root, rule ) ) {
					continue;
				}
				await live.evaluate( injectInPage, { rules: [ ...rules.filter( ( r ) => r !== same ), rule ] } );
				const read = ( await readLive( [ root ] ) )[ root.key ];
				const after = spaceDiffs( d, read );
				if ( forced && Math.abs( ( after.off[ space.id ] ?? Infinity ) - now.off[ space.id ] ) < PX_TOL ) {
					beaten.add( `${ root.key }: space ${ space.said }: ${ ruleText( rule ) } changes nothing, ${ forced } beats it` );
				}
				// One rule serves every copy of a part: its value changes where that brings all copies nearer together.
				if ( same ) {
					if ( after.off[ space.id ] <= DRAWN_PX && keptStill( now.still, after.still ) && together( now, after ) < together( now, now ) - DRAWN_PX ) {
						best = { rule, read, after, same };
						break;
					}
					continue;
				}
				if ( better( now, after, space.id ) && ( ! best || after.off[ space.id ] < best.after.off[ space.id ] ) ) {
					best = { rule, read, after };
					if ( after.off[ space.id ] <= DRAWN_PX ) {
						break;
					}
				}
			}
			if ( best ) {
				if ( best.same ) {
					rules.splice( rules.indexOf( best.same ), 1 );
					kept.splice( kept.findIndex( ( k ) => k.rule === best.same ), 1 );
				}
				rules.push( best.rule );
				kept.push( { rule: best.rule, said: space.said, from: space.delta, id: space.id, on: { d: ( space.id.match( /\d+/g ) ?? [] ).map( Number ), c: space.of.filter( ( n ) => n >= 0 ) } } );
				now = best.after;
				lives[ root.key ] = best.read;
			}
			await live.evaluate( injectInPage, { rules } );
			// A space part closed is tried again with what remains of it.
			best || tried.add( space.id );
		}
		beaten.forEach( ( line ) => log( line ) );
		for ( const s of now.fix ) {
			log( `${ root.key }: space ${ s.said } stays ${ Math.round( s.delta * 10 ) / 10 }px from the draft` );
		}
	}
	const off = Object.fromEntries( roots.filter( ( r ) => drafts[ r.key ] && lives[ r.key ] ).map( ( r ) => [ r.key, { ...spaceDiffs( drafts[ r.key ], lives[ r.key ] ).off, ...( r.borrowed ? {} : lookDiffs( drafts[ r.key ], lives[ r.key ] ).off ) } ] ) );
	return { kept: kept.map( ( { rule, ...how } ) => ( { ...rule, ...how } ) ), off, words, drafts, empty };
}

// The views of one surface at one width: at rest, each further step of a one-step-at-a-time form, the form's error and sent states,
// a search with nothing to show, and the opened views (lib/apply-space-states.mjs).
export async function eachView( { browser, surface, width, forms, searched, opened, visit } ) {
	// A page that needs a basket (a checkout) is primed in the live tab before it loads.
	const primed = ( fresh ) => {
		const tabs = preparedBrowser( fresh, { side: 'live' } );
		const prime = surface.cfg.live.prime;
		return prime?.length ? { newPage: async ( options ) => {
			const tab = await tabs.newPage( options );
			await primeLive( tab, prime, surface.cfg.live.url );
			return tab;
		} } : tabs;
	};
	// A view reached on an open page can draw words in a face not asked for before, or a part that is still loading; a face that does not
	// arrive, and a placeholder that stays, start the pair again.
	const what = `${ surface.name } ${ width }px`;
	const shown = async ( pages, turn ) => {
		await fontsArrived( pages.draft, { what: `${ what } ${ pages.view }, draft`, log: console.log } );
		await fontsArrived( pages.live, { what: `${ what } ${ pages.view }, live`, log: console.log } );
		await placeholdersGone( pages.live, { address: surface.cfg.live.url, turn, log: console.log } );
		await visit( pages );
	};
	const pair = ( work ) => onFreshPage( browser, async ( fresh, turn ) => {
		const draft = await openDraft( preparedBrowser( fresh, { side: 'draft' } ), surface.cfg, width );
		try {
			let live = await openLive( primed( fresh ), surface.cfg, width );
			// The copy's tab loaded anew, the draft's kept: loading the draft is the slow half of a pair.
			const again = async () => {
				await live.close();
				return ( live = await openLive( primed( fresh ), surface.cfg, width ) );
			};
			try {
				await work( draft, live, turn, again );
			} finally {
				await live.close();
			}
		} finally {
			await draft.close();
		}
	}, { what, log: console.log } );
	await pair( async ( draft, live, turn, again ) => {
		await visit( { draft, live, view: 'rest' } );
		const used = await opened?.states( { draft, live, turn, again, shown } );
		if ( forms.length ) {
			live = used ? await again() : live;
			await holdPosts( draft );
			await holdPosts( live );
			for ( let step = 2; step <= 6 && await nextStep( draft ) && await nextStep( live ); step++ ) {
				await shown( { draft, live, view: `step ${ step }` }, turn );
			}
		}
	} );
	forms.length && await pair( async ( draft, live, turn ) => {
		const blocks = Object.fromEntries( forms.map( ( r ) => [ r.key, 'sgs/form' ] ) );
		for ( const [ page, side ] of [ [ draft, 'draft' ], [ live, 'live' ] ] ) {
			await errorRead( page, { keys: forms.map( ( r ) => r.key ), finderOf: ( k ) => forms.find( ( r ) => r.key === k )[ side ], resolveSrc: resolveFinder.toString(), blocks } );
		}
		await shown( { draft, live, view: 'errors' }, turn );
	} );
	forms.length && await pair( async ( draft, live, turn ) => {
		await holdPosts( draft, SENT );
		await holdPosts( live, SENT );
		for ( let step = 2; step <= 6 && await nextStep( draft ) && await nextStep( live ); step++ );
		// Read only where both sides reached it: a panel that says sent is never compared with a form still waiting.
		const sent = [ await sendForm( draft, { pick: true } ), await sendForm( live, { pick: true } ) ];
		if ( sent.every( Boolean ) ) {
			await shown( { draft, live, view: 'sent' }, turn );
		} else {
			opened?.say( `sent view not compared: ${ [ 'the draft', 'the copy' ].filter( ( side, i ) => ! sent[ i ] ).join( ' and ' ) } did not show the form as sent` );
		}
	} );
	searched && await pair( async ( draft, live, turn ) => {
		for ( const page of [ draft, live ] ) {
			const box = page.locator( 'input[type="search"]:visible, input[placeholder*="earch"]:visible' ).first();
			if ( ! await box.count() ) {
				return;
			}
			await box.fill( 'zzqxv' );
			await page.waitForTimeout( 500 );
		}
		await shown( { draft, live, view: 'no results' }, turn );
	} );
	await opened?.signedIn( { pair, shown } );
}

// The paired blocks of a surface: block roots only, never a part found inside one.
export const rootsOf = ( surface, saved ) => surface.pairs.filter( ( t ) => t.ref && ( t.key ?? t.ref ) === t.ref && ! t.slot && ! t.part && t.tpl && saved[ t.ref ] )
	.map( ( t ) => ( { key: t.ref, block: saved[ t.ref ].block, draft: { tpl: t.tpl }, live: t.live ?? `.${ t.ref }`, empty: EMPTY_VIEWS[ saved[ t.ref ].block ], ...( t.reveal ? { reveal: true } : {} ) } ) );

// Whether an agreed difference covers a rule: asked for the block and for every block the part stands in, the innermost first.
const ruledBy = ( ledger, surface, root, rule ) => !! ledgerMatch( ledger, { ref: root.key, surface: surface.name, block: root.block, prop: rule.prop, part: `${ rule.part } ${ rule.part.split( '__' )[ 1 ] ?? '' }`, chain: rule.chain } );

// Measures a surface at one width, on its own rules alone, and keeps the rules that closed a look or a space and still do with all
// { rules: [ { key, selector, prop, value, width, view } ], off, words: { key: [ { attr, value } ] }, said: [ log lines ],
// empty: [ { key, side } ], drafts: { view: the draft reading `off` was judged against } }. `leftOut` names the surface's parts the clone
// leaves out (apply-space-close.mjs::leftOutIn). `held` is what an earlier measureSurfaces found: its draft readings are used again, so a
// written page is judged against the same draft as the rules it holds.
export async function measureWidth( { browser, surface, saved, ledger = [], links, width, measure = false, leftOut = [], readings = [], views = eachView, held } ) {
	const roots = withParts( rootsOf( surface, saved ), { surface, readings } );
	const forms = roots.filter( ( r ) => 'sgs/form' === r.block );
	const ruled = ( root, rule ) => ruledBy( ledger, surface, root, rule );
	let rules = [];
	const empty = new Map();
	let out = null;
	const said = [];
	const opened = openedViews( { surface, roots, say: ( l ) => said.push( `${ surface.name } ${ width }: ${ l }` ) } );
	let wanted;
	const open = ( visit ) => views( { browser, surface, width, forms, searched: roots.some( ( r ) => r.empty ), opened: opened && { ...opened, states: ( how ) => opened.states( { ...how, wanted } ) }, visit: async ( pages ) => {
		out ??= await leftOutOf( pages.draft, { parts: leftOut, roots } );
		await visit( pages );
	} } );
	const off = {};
	const words = {};
	const drafts = {};
	const before = held?.[ surface.name ]?.drafts?.[ width ] ?? {};
	let atRest;
	const mine = ( only ) => roots.filter( ( r ) => ! out.has( r.key ) && ( only?.includes( r.key ) ?? true ) );
	await open( async ( { draft, live, view, only } ) => {
		const how = { draft, live, roots: mine( only ), measured: roots, ruled, links, atRest: 'no results' === view ? atRest : undefined, drafts: before[ view ] };
		if ( how.atRest ) {
			// The words an empty view takes are drawn first, so their looks are read with the rest.
			Object.assign( words, ( await closeSpaces( { ...how, rules: [ ...rules ], measure: true } ) ).words );
			await writeWords( live, words, roots );
		}
		const found = await closeSpaces( { ...how, rules: [ ...rules ], measure, log: ( l ) => said.push( `${ surface.name } ${ width } ${ view }: ${ l }` ) } );
		drafts[ view ] = found.drafts;
		'rest' === view && ( atRest = found.drafts );
		'rest' === view && found.empty.forEach( ( e ) => empty.set( e.key, e ) );
		// Where the words were read before they were drawn, that reading stands.
		how.atRest || Object.assign( words, found.words );
		Object.entries( found.off ).forEach( ( [ key, v ] ) => ( off[ `${ key } ${ width } ${ view }` ] = v ) );
		for ( const r of found.kept ) {
			rules.some( ( x ) => x.key === r.key && x.selector === r.selector && x.prop === r.prop ) || rules.push( { ...r, width, view } );
		}
	} );
	out.size && said.push( `${ surface.name } ${ width }: ${ [ ...out ].join( ', ' ) } left out, the clone does not build it` );
	if ( rules.length && ! measure ) {
		// An opened state no kept rule stands in is not opened again.
		wanted = ( keys ) => rules.some( ( r ) => keys.includes( r.key ) );
		// A round opens each view anew: its first reading of the draft serves every try made while it is open.
		const read = async ( pages, list ) => {
			'no results' === pages.view && await writeWords( pages.live, words, roots );
			const found = await closeSpaces( { ...pages, roots: mine( pages.only ), measured: roots, rules: list, measure: true } );
			drafts[ pages.view ] = pages.drafts = found.drafts;
			return found.off;
		};
		const together = await keepTogether( { views: open, rules, read, most: MOST, log: ( view, l ) => said.push( `${ surface.name } ${ width } ${ view }: ${ l }` ) } );
		rules = together.rules;
		Object.entries( together.off ).forEach( ( [ view, of ] ) => Object.entries( of ).forEach( ( [ key, v ] ) => ( off[ `${ key } ${ width } ${ view }` ] = v ) ) );
	}
	return { rules, off, words, said, empty: [ ...empty.values() ], drafts };
}

// Measures `surfaces` at every width, side by side as far as the machine has room (a hosted site is opened by few at a time), in one browser:
// { surface: { rules, off, words, empty, drafts: { width: { view: draft reading } } } }. Each width reads and closes on its own; what they
// found is joined in the order of `widths`, and that order
// decides the order of the rules a block is given and which width's words stand. A width that could not be measured stops the step.
// `one` is for tests.
export async function measureSurfaces( { surfaces, blocks, launch, site, widths = WIDTHS, log = () => {}, one = measureWidth, build = null, ...how } ) {
	const read = new Map();
	const stopped = new Map();
	const tasks = surfaces.flatMap( ( surface ) => widths.map( ( width ) => ( { surface, width } ) ) );
	const browser = await launch();
	try {
		await workerPool( tasks, async ( task ) => {
			read.set( task, await one( { browser, ...task, saved: blocks[ task.surface.postId ]?.blocks ?? {}, leftOut: build ? leftOutIn( build, task.surface.name ) : [], readings: partReadings( { build, ...task } ), ...how } ) );
		}, { ceiling: siteCeiling( site ), failed: ( task, e ) => stopped.set( task, e ) } );
	} finally {
		await browser.close();
	}
	tasks.forEach( ( task ) => read.get( task )?.said.forEach( ( l ) => log( l ) ) );
	const first = tasks.find( ( task ) => stopped.has( task ) );
	if ( first ) {
		throw stopped.get( first );
	}
	return Object.fromEntries( surfaces.map( ( surface ) => {
		const of = tasks.filter( ( task ) => task.surface === surface ).map( ( task ) => read.get( task ) );
		return [ surface.name, { rules: of.flatMap( ( w ) => w.rules ), off: Object.assign( {}, ...of.map( ( w ) => w.off ) ), words: Object.assign( {}, ...of.map( ( w ) => w.words ) ), empty: of.flatMap( ( w, i ) => ( w.empty ?? [] ).map( ( e ) => ( { ...e, width: widths[ i ] } ) ) ), drafts: Object.fromEntries( of.map( ( w, i ) => [ widths[ i ], w.drafts ] ) ) } ];
	} ) );
}

// The setting of the block that paints exactly this declaration on this part, when it holds a plain number or one colour:
// { attr, value } as it is saved, or null.
export function settingFor( { db, block, part, prop, value } ) {
	const want = /-gap$/.test( prop ) ? 'gap' : prop;
	const rows = db.prepare( "SELECT p.setting, p.props, a.attr_type FROM setting_placements p JOIN block_attributes a ON a.block_slug = p.block_slug AND a.attr_name = p.setting WHERE p.block_slug = ? AND p.part = ? AND p.state = '' AND COALESCE( p.unproved, '' ) <> 'rule-needs-absent-markup'" ).all( block, 'root' === part ? 'ROOT' : part );
	const mine = rows.filter( ( r ) => JSON.stringify( JSON.parse( r.props ) ) === JSON.stringify( [ want ] ) );
	const plain = 'number' === typeof value || /^-?[\d.]+px$/.test( value );
	// Many blocks read 0 as unset and draw their own default.
	if ( plain && 0 === parseFloat( value ) ) {
		return null;
	}
	const hit = plain
		? mine.find( ( r ) => 'number' === r.attr_type && /gap|margin|spacing|width|height|size/i.test( r.setting ) )
		: /color$/.test( prop ) && mine.find( ( r ) => 'string' === r.attr_type && /Colour$/.test( r.setting ) );
	return hit ? { attr: hit.setting, value: plain ? parseFloat( value ) : value } : null;
}

// One op per block: the settings that paint a look or a space (the same value at every width read), else scoped Custom CSS, bare
// where every width keeps the same value and inside its tier's media rule where not; then the words an empty view draws.
export function spaceOps( { surface, rules, words = {}, saved, db, widths = WIDTHS } ) {
	const byBlock = new Map( Object.keys( words ).map( ( key ) => [ key, new Map() ] ) );
	for ( const r of rules ) {
		const at = byBlock.get( r.key ) ?? new Map();
		const name = `${ r.selector }|${ r.prop }`;
		at.set( name, { ...( at.get( name ) ?? { rule: r, at: {} } ) } );
		at.get( name ).at[ r.width ] = r.value;
		byBlock.set( r.key, at );
	}
	return [ ...byBlock ].flatMap( ( [ ref, at ], index ) => {
		const { block, attrs = {} } = saved[ ref ];
		const writes = [];
		const css = [];
		const tiers = {};
		for ( const { rule, at: values } of at.values() ) {
			const all = widths.every( ( w ) => values[ w ] === values[ widths[ 0 ] ] );
			// A setting paints a part at rest, everywhere: a rule for one state, variant or place in the block stays Custom CSS.
			const bare = '&' === rule.selector || `.${ rule.part }` === rule.selector;
			const set = all && db && bare ? settingFor( { db, block, part: rule.part, prop: rule.prop, value: values[ widths[ 0 ] ] } ) : null;
			if ( set ) {
				writes.push( set );
			} else if ( all ) {
				css.push( ruleText( { ...rule, value: values[ widths[ 0 ] ] } ) );
			} else {
				Object.entries( values ).forEach( ( [ w, value ] ) => ( tiers[ w ] = [ ...( tiers[ w ] ?? [] ), ruleText( { ...rule, value } ) ] ) );
			}
		}
		css.push( ...Object.entries( tiers ).map( ( [ w, list ] ) => mediaRule( TIER_RANGES[ TIER_OF[ w ] ], list.join( ' ' ) ) ) );
		css.length && writes.push( ...scopedCssPuts( { attributes: attrs }, { css: css.join( ' ' ), index, why: 'space inside a block', label: 'Space and looks no setting holds' } ).map( ( { attr, value } ) => ( { attr, value } ) ) );
		const said = [ ...at.values() ].map( ( v ) => ruleText( v.rule ) );
		for ( const w of words[ ref ] ?? [] ) {
			if ( JSON.stringify( attrs[ w.attr ] ) !== JSON.stringify( w.value ) ) {
				writes.push( w );
				said.push( `${ w.attr }=${ JSON.stringify( w.value ) }` );
			}
		}
		return writes.length ? [ { surface: surface.name, postId: surface.postId, ref, family: 'space', prop: 'space and looks inside the block', why: said.join( ' ' ), writes, checks: [] } ] : [];
	} );
}

// Whether the written page is as close to the draft as the tried one, per block.
export function judgeSpaces( ops, before, after ) {
	return ops.map( ( op ) => {
		const views = Object.keys( before ).filter( ( k ) => k.startsWith( `${ op.ref } ` ) );
		const results = views.flatMap( ( view ) => Object.entries( before[ view ] ).filter( ( [ id, was ] ) => ! ( ( after[ view ]?.[ id ] ?? Infinity ) <= was + DRAWN_PX ) ).map( ( [ id, was ] ) => ( { width: view.split( ' ' )[ 1 ], view: view.split( ' ' ).slice( 2 ).join( ' ' ), prop: id, got: after[ view ]?.[ id ] ?? null, want: was, ok: false } ) ) );
		return { op, results, ok: ! results.length };
	} );
}

// The verdict on one block's write, rule by rule. A failed reading takes back the rules it names (apply-space-close.mjs::rulesNamed) and
// the block keeps the rest, as the op `rebuild( rules )` gives; one that names no rule takes nothing back. `note` says, for the block's row,
// what its write leaves open: the measures no rule holds, and that a block written again was not read again.
export function judgeRules( { op, before, after, rules, rebuild, log = () => {} } ) {
	const [ judged ] = judgeSpaces( [ op ], before, after );
	if ( judged.ok ) {
		return judged;
	}
	const mine = rules.filter( ( r ) => r.key === op.ref );
	const named = rulesNamed( mine, judged.results );
	const loose = judged.results.filter( ( r ) => ! rulesNamed( mine, [ r ] ).length );
	const open = loose.length ? `reads ${ loose.length } measures further from the draft than when tried, and no rule holds them: ${ loose.slice( 0, 3 ).map( ( r ) => `${ r.width } ${ r.view } ${ r.prop }` ).join( ', ' ) }` : '';
	open && log( `${ op.surface }: ${ op.ref } ${ open }` );
	if ( ! named.length ) {
		return { ...judged, ok: true, note: open };
	}
	log( `${ op.surface }: ${ op.ref } takes back ${ named.map( ( r ) => `${ ruleText( r ) } at ${ r.width }` ).join( ', ' ) }` );
	const rewrite = rebuild( mine.filter( ( r ) => ! named.includes( r ) ) );
	return rewrite ? { ...judged, ok: true, rewrite, note: [ open, 'written again without the rules taken back, and not read again' ].filter( Boolean ).join( '; ' ) } : judged;
}

// The whole step for a run's surfaces, after every other write: measure, write, measure the written page and take back what did
// not land. The first measuring changes nothing, so it is done outside the run's place to write (lib/apply-hold.mjs::placeBack); the write and
// the measuring that checks it take a place of their own. `save` is the applier's own writing half ({ writeAndCheck, patchesFor, patch, keyOf });
// `undone` names the writes an earlier run took back (no-effect.json); `giveBack` is for tests. Resolves the run's rows.
export async function spaceStep( { surfaces, blocks, launch, db, ledger, links, write, site, outDir, stamp, save, undone = {}, log = console.log, giveBack = placeBack } ) {
	// The run's folder is `<build>/qa/apply`. The agreed differences are read at the moment they are asked for: an earlier step may have added one.
	const measure = ( list, how ) => measureSurfaces( { surfaces: list, blocks, launch, site, ledger: ledgerNow( ledger ), links, log, build: outDir ? path.join( outDir, '..', '..' ) : null, ...how } );
	write && await giveBack();
	const found = await measure( surfaces, {} );
	const savedOn = ( s ) => blocks[ s.postId ]?.blocks ?? {};
	ledgerNow( ledger );
	surfaces.forEach( ( s ) => ( found[ s.name ].rules = found[ s.name ].rules.filter( ( r ) => ! ruledBy( ledger, s, { key: r.key, block: savedOn( s )[ r.key ]?.block }, r ) ) ) );
	const planned = surfaces.flatMap( ( s ) => spaceOps( { surface: s, rules: found[ s.name ].rules, words: found[ s.name ].words, saved: savedOn( s ), db } ) );
	const empty = surfaces.flatMap( ( s ) => ( found[ s.name ].empty ?? [] ).map( ( e ) => ( { surface: s.name, family: 'space', ref: e.key, prop: 'space and looks inside the block', status: 'unpaired', why: `at ${ e.width } nothing of it is drawn in the ${ e.side }, so it is not compared` } ) ) );
	const back = ( o ) => Object.hasOwn( undone, save.keyOf( o ) );
	const rows = planned.map( ( o ) => ( { surface: o.surface, family: o.family, ref: o.ref, prop: o.prop, status: back( o ) ? 'no-effect' : 'written', why: back( o ) ? `rolled back by an earlier run: ${ o.why }` : o.why } ) ).concat( empty );
	const ops = planned.filter( ( o ) => ! back( o ) );
	ops.forEach( ( o ) => log( `${ o.surface }: space ${ o.ref } ${ o.why }` ) );
	if ( ! ops.length ) {
		return { ops, rows };
	}
	const patches = [ ...save.patchesFor( ops, blocks ) ];
	if ( ! write ) {
		patches.forEach( ( [ postId, list ] ) => save.patch( postId, list, true ) );
		return { ops, rows };
	}
	const touched = surfaces.filter( ( s ) => ops.some( ( o ) => o.surface === s.name ) );
	const judged = await save.writeAndCheck( {
		site, label: `apply-space-${ touched.map( ( s ) => s.name ).join( ',' ) }`, outDir, stamp, ops, patches, blocks, patch: save.patch, keyOf: save.keyOf,
		// The written page holds the rules itself, so nothing is injected: the measure reads it as a visitor gets it.
		reread: () => measure( touched, { measure: true, held: found } ),
		judge: ( list, reads ) => list.map( ( op ) => {
			const s = surfaces.find( ( x ) => x.name === op.surface );
			const { rules, off, words } = found[ op.surface ];
			return judgeRules( { op, before: off, after: reads[ op.surface ].off, rules, log, rebuild: ( left ) => spaceOps( { surface: s, rules: left, words: words[ op.ref ] ? { [ op.ref ]: words[ op.ref ] } : {}, saved: savedOn( s ), db } )[ 0 ] } );
		} ),
	} );
	for ( const { op, rewrite, note } of judged.filter( ( j ) => j.note ) ) {
		rows.filter( ( r ) => r.ref === op.ref && r.surface === op.surface && 'written' === r.status ).forEach( ( r ) => ( r.why = `${ ( rewrite ?? op ).why } (${ note })` ) );
	}
	for ( const { op } of judged.filter( ( j ) => ! j.ok ) ) {
		rows.filter( ( r ) => r.ref === op.ref && r.surface === op.surface ).forEach( ( r ) => ( r.status = 'no-effect' ) );
		log( `${ op.surface }: space ${ op.ref } did not land, taken back` );
	}
	return { ops, rows };
}
