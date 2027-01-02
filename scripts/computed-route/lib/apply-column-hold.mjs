// Apply's last pass (apply-space.mjs): a draft column that starts at the top of its holder, and one the draft keeps in view while the
// longer one beside it scrolls. No setting holds either, so the holding block's Custom CSS takes them (Spec 48 FR-48-109). Both are read
// from the part reading Fill made of the draft, and each rule is tried on the live page and kept only where that page proves it:
//   start: our holder is a row or a grid at that width, and the one thing that moves is the height of a box the holder stretched;
//   pin:   the page at rest does not move and, scrolled, the column stops where the draft's does. A bar or panel pinned to the screen's
//          edge (no distance from the top) is not a column.
// The columns to try a pin on are the draft's sticky elements (its inventory) that a part reading or a walker pair gives a place on the
// clone. A page that shows a part only with a basket is read again with the basket another surface of the run primes.
import fs from 'node:fs';
import path from 'node:path';
import { resolveFinder } from '../../parity/lib/collect.mjs';
import { siteCeiling, workerPool } from './worker-pool.mjs';

const STARTS = /^(flex-)?start$/;

const STICKS = /position:\s*sticky/;
const FROM_TOP = /(^|;)\s*top:\s*[1-9]/;

// The draft elements of a surface the draft pins at a distance from the top, by its inventory's own markup.
function stuckIn( build, surface ) {
	const file = path.join( build, 'skeleton', `${ surface }.inventory.json` );
	const elements = fs.existsSync( file ) ? JSON.parse( fs.readFileSync( file, 'utf8' ) ).elements ?? [] : [];
	return new Set( elements.filter( ( e ) => STICKS.test( e.attrs?.style ?? '' ) && FROM_TOP.test( e.attrs?.style ?? '' ) ).map( ( e ) => e.key ) );
}

// From a surface's newest part reading and its walker pairs:
//   notes: [ { block, part, sel, widths } ], the holders the draft starts at the top;
//   pins:  { width: [ { block | ref, part, sel, tpl } ] }, where a column the draft pins may stand on the clone.
export function columnReads( { build, surface, pairs = [], widths = [] } ) {
	const dir = path.join( build, 'qa', 'fill', surface );
	const file = fs.existsSync( dir ) ? fs.readdirSync( dir ).sort().reverse().map( ( run ) => path.join( dir, run, 'part-look', 'report.json' ) ).find( ( f ) => fs.existsSync( f ) ) : undefined;
	const stuck = stuckIn( build, surface );
	const notes = [];
	const pins = {};
	for ( const s of file ? Object.values( JSON.parse( fs.readFileSync( file, 'utf8' ) ).surfaces ?? {} ) : [] ) {
		const sels = s.liveSelectors ?? {};
		for ( const g of s.layoutGaps ?? [] ) {
			const at = Object.keys( g.draft ).filter( ( w ) => STARTS.test( g.draft[ w ] ) ).map( Number );
			// One draft element can be read as several parts: the first with a selector names our holder.
			const part = String( g.part ?? '' ).split( ', ' ).find( ( p ) => sels[ p ] );
			'align-items' === g.property && part && at.length && notes.push( { block: s.block, part, sel: sels[ part ], widths: at } );
		}
		for ( const [ part, at ] of Object.entries( s.located ?? {} ) ) {
			for ( const [ width, list ] of sels[ part ] ? Object.entries( at ) : [] ) {
				const here = list.filter( ( x ) => stuck.has( x.at ) ).map( ( x ) => ( { block: s.block, part, sel: sels[ part ], tpl: x.at } ) );
				here.length && ( pins[ width ] ??= [] ).push( ...here );
			}
		}
	}
	for ( const { draft, live } of pairs ) {
		const ref = /^\.(cr-ref-[\w-]+)$/.exec( live ?? '' )?.[ 1 ];
		ref && stuck.has( draft?.tpl ) && widths.forEach( ( width ) => ( pins[ width ] ??= [] ).push( { ref, part: 'root', sel: live, tpl: draft.tpl } ) );
	}
	return { notes, pins };
}

// In the page. The tools both sides and both rules share, kept on the window.
export const holdKit = () => {
	const rect = ( e ) => {
		const r = e.getBoundingClientRect();
		return [ r.x, r.y + window.scrollY, r.width, r.height ];
	};
	const lays = ( e ) => {
		const s = getComputedStyle( e );
		return /grid/.test( s.display ) || ( /flex/.test( s.display ) && s.flexDirection.startsWith( 'row' ) );
	};
	// A column stands in a row or grid with something at its side.
	const sideBy = ( el ) => {
		const mine = el.getBoundingClientRect();
		return el.parentElement && lays( el.parentElement ) ? [ ...el.parentElement.children ].filter( ( o ) => {
			const r = o.getBoundingClientRect();
			return o !== el && r.height > 0 && ( r.right <= mine.left + 1 || r.left >= mine.right - 1 );
		} ) : [];
	};
	const beside = ( el ) => sideBy( el ).some( ( o ) => o.getBoundingClientRect().height > el.getBoundingClientRect().height + 20 );
	const all = () => [ ...document.body.querySelectorAll( '*' ) ].filter( ( e ) => ! /^(STYLE|SCRIPT)$/.test( e.tagName ) );
	// Whether, scrolled past where it would stick, the column stays `top` from the top of the screen.
	const stays = async ( el, top ) => {
		window.scrollTo( { top: 0, behavior: 'instant' } );
		const room = el.parentElement.getBoundingClientRect().bottom - el.getBoundingClientRect().bottom;
		const from = el.getBoundingClientRect().top - top;
		window.scrollTo( { top: from + Math.min( room, 200 ), behavior: 'instant' } );
		await new Promise( ( done ) => requestAnimationFrame( () => requestAnimationFrame( done ) ) );
		const at = el.getBoundingClientRect().top;
		window.scrollTo( { top: 0, behavior: 'instant' } );
		return room > 20 && Math.abs( at - top ) <= 2;
	};
	// The same, with the column beside made the longer one for the length of the test: a page may hold too little to scroll past.
	const staysBeside = async ( el, top ) => {
		const next = sideBy( el )[ 0 ];
		const was = next.style.minHeight;
		next.style.minHeight = `${ el.offsetHeight + 400 }px`;
		const held = await stays( el, top );
		next.style.minHeight = was;
		return held;
	};
	window.__hold = { rect, lays, sideBy, beside, all, stays, staysBeside };
};

// In the draft. items: [ { tpl } ]. Returns [ { i, top } ] for those that are columns kept in view at a distance from the top.
export const pinsInDraft = async ( { items, finder } ) => {
	const resolve = new Function( `return ( ${ finder } )` )();
	const out = [];
	for ( const [ i, { tpl } ] of items.entries() ) {
		const el = resolve( { tpl } );
		const s = el && getComputedStyle( el );
		const top = s && 'sticky' === s.position ? parseFloat( s.top ) : 0;
		top > 0 && window.__hold.beside( el ) && await window.__hold.stays( el, top ) && out.push( { i, top } );
	}
	return out;
};

// In the clone. Finds the part in the block `ref`, marks the block for the try and notes where everything stands. Returns null where
// the part is not on the page, else { selector, holds: a row or grid, starts, pinned: its sticky distance or null }.
export const readyInPage = ( { ref, sel } ) => {
	const root = document.querySelector( `.${ ref }` );
	const el = root && ( root.matches( sel ) ? root : root.querySelector( sel ) );
	if ( ! el || ! el.getClientRects().length ) {
		return null;
	}
	root.setAttribute( 'data-sgs-space', ref );
	window.scrollTo( { top: 0, behavior: 'instant' } );
	const list = window.__hold.all();
	window.__hold.was = { el, list, rects: list.map( window.__hold.rect ), page: document.documentElement.scrollHeight };
	const s = getComputedStyle( el );
	return { selector: el === root ? '&' : sel.split( ',' )[ 0 ].trim(), holds: window.__hold.lays( el ), starts: ! /^(normal|stretch)$/.test( s.alignItems ), pinned: 'sticky' === s.position ? parseFloat( s.top ) : null };
};

// In the clone, with the rule on. What moved since readyInPage: anything but a height shrinking inside a box the holder stretched.
// Returns { shrunk: how many stretched boxes lost height, moved: [ class names ] }.
export const movedInPage = () => {
	const { el, list, rects, page } = window.__hold.was;
	const lost = new Set();
	const moved = [];
	list.forEach( ( e, i ) => {
		const now = window.__hold.rect( e );
		const [ x, y, w, h ] = now.map( ( v, n ) => v - rects[ i ][ n ] );
		if ( Math.abs( x ) <= 1 && Math.abs( y ) <= 1 && Math.abs( w ) <= 1 && Math.abs( h ) <= 1 ) {
			return;
		}
		if ( h < 0 && Math.abs( x ) <= 1 && Math.abs( y ) <= 1 && Math.abs( w ) <= 1 && ( e.parentElement === el || lost.has( e.parentElement ) ) ) {
			lost.add( e );
			return;
		}
		moved.push( String( e.getAttribute( 'class' ) ?? e.tagName ).slice( 0, 60 ) );
	} );
	Math.abs( document.documentElement.scrollHeight - page ) > 1 && moved.push( 'page height' );
	return { shrunk: [ ...lost ].filter( ( e ) => e.parentElement === el ).length, moved };
};

// One pair of pages at one width: the rules this page keeps, and the noted parts it does not show.
export async function holdPage( { draft, live, notes, pins: places, saved, width, inject, log = () => {} } ) {
	await Promise.all( [ draft, live ].map( ( page ) => page.evaluate( holdKit ) ) );
	const refs = ( block ) => Object.keys( saved ).filter( ( ref ) => saved[ ref ].block === block );
	const rules = [];
	let absent = 0;
	const ready = async ( ref, sel ) => {
		await live.evaluate( inject, { rules } );
		return live.evaluate( readyInPage, { ref, sel } );
	};
	for ( const note of notes.filter( ( n ) => n.widths.includes( width ) ) ) {
		let seen = false;
		for ( const ref of refs( note.block ) ) {
			const here = await ready( ref, note.sel );
			seen ||= !! here;
			if ( ! here || here.starts ) {
				continue;
			}
			const rule = { key: ref, part: note.part, selector: here.selector, prop: 'align-items', value: 'flex-start', width, view: 'rest' };
			if ( ! here.holds ) {
				log( `${ ref } ${ note.part }: the draft starts at the top; our holder is a stack, not written` );
				continue;
			}
			await live.evaluate( inject, { rules: [ ...rules, rule ] } );
			const { shrunk, moved } = await live.evaluate( movedInPage );
			moved.length && log( `${ ref } ${ note.part }: the draft starts at the top; it moves more than a stretched height (${ moved.slice( 0, 3 ).join( ', ' ) }), not written` );
			! moved.length && shrunk && rules.push( rule );
		}
		absent += seen ? 0 : 1;
	}
	const pins = places.length ? await draft.evaluate( pinsInDraft, { items: places, finder: resolveFinder.toString() } ) : [];
	// Several parts can be read from one draft element: the clone's is the one of them that stands as a column.
	const done = new Set();
	const shown = new Set();
	for ( const { i, top } of pins ) {
		const { block, ref: paired, part, sel, tpl } = places[ i ];
		for ( const ref of done.has( tpl ) ? [] : paired ? [ paired ].filter( ( r ) => saved[ r ] ) : refs( block ) ) {
			const here = await ready( ref, sel );
			if ( ! here ) {
				continue;
			}
			shown.add( tpl );
			const column = await live.evaluate( () => window.__hold.sideBy( window.__hold.was.el ).length > 0 );
			if ( ! column ) {
				continue;
			}
			done.add( tpl );
			if ( here.pinned === top ) {
				break;
			}
			const tried = [ [ 'position', 'sticky' ], [ 'top', top ] ].map( ( [ prop, value ] ) => ( { key: ref, part, selector: here.selector, prop, value, width, view: 'rest' } ) );
			await live.evaluate( inject, { rules: [ ...rules, ...tried ] } );
			const { shrunk, moved } = await live.evaluate( movedInPage );
			if ( ! moved.length && ! shrunk && await live.evaluate( ( at ) => window.__hold.staysBeside( window.__hold.was.el, at ), top ) ) {
				rules.push( ...tried );
			} else {
				log( `${ ref } ${ part }: the draft keeps this column ${ top }px from the top; ours ${ moved.length || shrunk ? 'moves at rest' : 'does not stop there' }, not written` );
			}
			break;
		}
	}
	absent += new Set( pins.map( ( { i } ) => places[ i ].tpl ).filter( ( tpl ) => ! shown.has( tpl ) ) ).size;
	await live.evaluate( inject, { rules: [] } );
	return { rules, absent };
}

// { surface: [ rules ] } for a run's surfaces, as apply-space.mjs's own rules are shaped. `views` opens a pair of pages
// (apply-space.mjs::eachView) and `inject` puts tried rules on one (apply-space.mjs::injectInPage).
export async function columnRules( { surfaces, blocks, launch, site, build, views, inject, widths, log = () => {} } ) {
	const prime = surfaces.map( ( s ) => s.cfg?.live?.prime ).find( ( p ) => p?.length );
	const tasks = surfaces.flatMap( ( surface ) => {
		const { notes, pins } = columnReads( { build, surface: surface.name, pairs: surface.cfg?.pairs, widths } );
		return widths.filter( ( w ) => pins[ w ]?.length || notes.some( ( n ) => n.widths.includes( w ) ) ).map( ( width ) => ( { surface, width, notes, pins: pins[ width ] ?? [] } ) );
	} );
	const out = Object.fromEntries( surfaces.map( ( s ) => [ s.name, [] ] ) );
	if ( ! tasks.length ) {
		return out;
	}
	const browser = await launch();
	const found = new Map();
	try {
		await workerPool( tasks, async ( task ) => {
			const { surface, width, notes, pins } = task;
			const saved = blocks[ surface.postId ]?.blocks ?? {};
			const read = async ( of ) => {
				let got;
				await views( { browser, surface: of, width, forms: [], searched: false, visit: async ( pages ) => {
					got = await holdPage( { ...pages, notes, pins, saved, width, inject, log: ( l ) => log( `${ surface.name } ${ width }: ${ l }` ) } );
				} } );
				return got;
			};
			let got = await read( surface );
			if ( got.absent && prime && ! surface.cfg.live.prime?.length ) {
				got = await read( { ...surface, cfg: { ...surface.cfg, live: { ...surface.cfg.live, prime } } } );
			}
			got.absent && log( `${ surface.name } ${ width }: ${ got.absent } part(s) the draft starts at the top or pins are not on the page, not tried` );
			found.set( task, got.rules );
		}, { ceiling: siteCeiling( site ), failed: ( task, e ) => log( `${ task.surface.name } ${ task.width }: columns not read: ${ e.message }` ) } );
	} finally {
		await browser.close();
	}
	tasks.forEach( ( task ) => out[ task.surface.name ].push( ...found.get( task ) ?? [] ) );
	return out;
}
