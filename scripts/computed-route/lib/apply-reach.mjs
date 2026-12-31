// Whether the pointer can reach the draft elements the hover records name, read on the draft at 1440: facts[ key ].reach =
// { tpl: { hit, fills } } for the pair's own element and the elements after it. `hit` is false for a shown element that
// elementFromPoint returns at no point of any of its copies (a cover sits over it), so its hover never runs and
// reachableIndex takes its hover records away from every family. `fills` is false for an element much smaller than the
// card it sits in, whose hover is not the card's (lib/apply-chrome-cards.mjs::itemCardHover).
import { draftId, recordsFor, siblingTpl, spanAfter, stateLook } from './apply-records.mjs';
import { templateKey } from './fact-key.mjs';
import { settleAfter } from '../../parity/lib/devtools.mjs';
import { READ_WIDTHS } from './per-width.mjs';

const hovers = ( index, tpl ) => recordsFor( index, tpl ).some( ( r ) => 'hover' === stateLook( r )?.state );

// { key: [ tpl ] } for the pairs whose own element, or an element after it, a hover record names.
export function reachHosts( { surface, recordsIndex } ) {
	const out = {};
	for ( const target of surface.pairs.filter( ( p ) => ! p.slot && draftId( p.tpl ) ) ) {
		const tpls = [ target.tpl, ...spanAfter( { target, surface } ).map( ( id ) => siblingTpl( target.tpl, id ) ) ].filter( ( t ) => hovers( recordsIndex, t ) );
		tpls.length && ( out[ target.key ?? target.ref ] = tpls );
	}
	return out;
}

// In page. null when nothing can be told: no shown copy with a box on screen. `el` copies are the tpl's instances.
function reachOf( [ host, tpl, resolveSrc ] ) {
	// eslint-disable-next-line no-new-func
	const find = new Function( `return (${ resolveSrc });` )();
	const shown = ( el ) => {
		for ( let a = el; a; a = a.parentElement ) {
			const cs = getComputedStyle( a );
			if ( 'hidden' === cs.visibility || 0 === Number( cs.opacity ) || 'none' === cs.display || a.inert ) {
				return false;
			}
		}
		return true;
	};
	// A cover pinned to the window (a header, a banner) is passing by, not part of the element's own layout.
	const pinned = ( hit, el ) => {
		for ( let a = hit; a && ! a.contains( el ); a = a.parentElement ) {
			if ( [ 'fixed', 'sticky' ].includes( getComputedStyle( a ).position ) ) {
				return true;
			}
		}
		return false;
	};
	const hitAt = ( el ) => {
		el.scrollIntoView( { block: 'center', behavior: 'instant' } );
		const r = el.getBoundingClientRect();
		let tried = 0;
		for ( let i = 0; i < 7; i++ ) {
			for ( let j = 0; j < 7; j++ ) {
				const x = r.left + r.width * ( 0.02 + 0.16 * i );
				const y = r.top + r.height * ( 0.02 + 0.16 * j );
				if ( r.width < 1 || r.height < 1 || x < 0 || y < 0 || x >= innerWidth || y >= innerHeight ) {
					continue;
				}
				const hit = document.elementFromPoint( x, y );
				if ( hit && el.contains( hit ) ) {
					return true;
				}
				tried += hit && pinned( hit, el ) ? 0 : 1;
			}
		}
		return tried ? false : null;
	};
	const base = tpl.replace( /#\d+$/, '' );
	let first = null;
	let hit = null;
	for ( let n = 0; n < 8 && true !== hit; n++ ) {
		const el = find( { tpl: `${ base }#${ n }` } );
		if ( ! el ) {
			break;
		}
		first ??= el;
		const at = shown( el ) ? hitAt( el ) : null;
		hit = null === at ? hit : at;
	}
	if ( ! first ) {
		return null;
	}
	// The card is the outermost element up to the pair's own that stands beside a same-sized one in flow; else the pair's own.
	const top = find( host );
	let fills = true;
	if ( top && top !== first && top.contains( first ) ) {
		const inFlow = ( el ) => ! [ 'absolute', 'fixed' ].includes( getComputedStyle( el ).position );
		const twin = ( a, b ) => a !== b && a.tagName === b.tagName && inFlow( b ) && Math.abs( a.offsetWidth - b.offsetWidth ) <= 2 && Math.abs( a.offsetHeight - b.offsetHeight ) <= 2;
		let card = top;
		for ( let a = first; a !== top; a = a.parentElement ) {
			card = inFlow( a ) && [ ...a.parentElement.children ].some( ( b ) => twin( a, b ) ) ? a : card;
		}
		fills = first.offsetWidth >= 0.9 * card.offsetWidth && first.offsetHeight >= 0.9 * card.offsetHeight;
	}
	return { hit: false !== hit, fills };
}

export async function reachRead( page, { hosts, finderOf, resolveSrc } ) {
	const out = {};
	for ( const [ key, tpls ] of Object.entries( hosts ) ) {
		for ( const tpl of tpls ) {
			let at = await page.evaluate( reachOf, [ finderOf( key ), tpl, resolveSrc ] );
			// A control shown only while its card is hovered: looked at again with the pointer resting where it stands.
			if ( at && ! at.hit ) {
				const point = await page.evaluate( ( [ t, src ] ) => {
					// eslint-disable-next-line no-new-func
					const el = new Function( `return (${ src });` )()( { tpl: t } );
					el?.scrollIntoView( { block: 'center', behavior: 'instant' } );
					const r = el?.getBoundingClientRect();
					return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
				}, [ tpl, resolveSrc ] );
				if ( point ) {
					await page.mouse.move( point.x, point.y );
					await settleAfter( page, 700 );
					at = await page.evaluate( reachOf, [ finderOf( key ), tpl, resolveSrc ] );
					await page.mouse.move( 1, 1 );
				}
			}
			at && ( ( out[ key ] ??= {} )[ tpl ] = at );
		}
	}
	return out;
}

// The records index without the hover records of elements no pointer reaches. `drafts` is the surface's draft reads by width.
export function reachableIndex( recordsIndex, drafts ) {
	const dead = new Set();
	const judged = new Set();
	// A child is read at its host's width: the widest width that read it says whether a pointer reaches it.
	for ( const width of READ_WIDTHS ) {
		const reads = Object.values( drafts?.[ width ]?.facts ?? {} ).flatMap( ( facts ) => Object.entries( facts?.reach ?? {} ) );
		reads.forEach( ( [ tpl, at ] ) => false === at.hit && ! judged.has( tpl ) && dead.add( tpl ) );
		reads.forEach( ( [ tpl ] ) => judged.add( tpl ) );
	}
	if ( ! dead.size ) {
		return recordsIndex;
	}
	const index = new Map( recordsIndex );
	for ( const tpl of dead ) {
		const id = draftId( tpl );
		const key = templateKey( { dc: id.dc, tpl: id.id } );
		index.set( key, ( index.get( key ) ?? [] ).filter( ( r ) => 'hover' !== r.trigger?.type ) );
	}
	return index;
}

// Finds an authored element's nth drawn copy inside its component, on a served draft: `tpl` is `<component>|<template id>#<n>`.
const AUTHORED = `( { tpl } ) => {
	const [ , dc, id, n ] = /^(.*)\\|(\\d+)#(\\d+)$/.exec( tpl );
	return [ ...document.querySelectorAll( '[data-dc-tpl="' + id + '"]' ) ].filter( ( x ) => ( x.parentElement?.closest( '.sc-host' )?.dataset.scName ?? dc ) === dc )[ Number( n ) ] || null;
}`;

// The ids of the draft's own-element hover records the pointer never reaches: every drawn copy of the element is under another
// element (a sheet laid over a picture), so its :hover never starts and the motion it states is never seen. A record a parent
// drives, and an element that is not drawn or not on screen at this read, is left as it is; so is a record naming several elements
// unless every one of them is covered. `page` is the served draft at rest;
// `rootComponent` is the draft component the page serves as `Root`.
export async function unreachedHovers( page, records, rootComponent ) {
	const out = new Set();
	for ( const r of records ) {
		const { dc } = r.element || {};
		const ids = [ r.element?.template_tpl_id ?? [] ].flat();
		if ( 'hover' !== r.trigger?.type || r.ancestorDriven || /^parent-driven/.test( r.trigger.detail || '' ) || ! dc || ! ids.length ) {
			continue;
		}
		let covered = true;
		for ( let i = 0; i < ids.length && covered; i++ ) {
			const tpl = `${ dc === rootComponent ? 'Root' : dc }|${ ids[ i ] }`;
			covered = false === ( await page.evaluate( reachOf, [ { tpl: `${ tpl }#0` }, tpl, AUTHORED ] ) )?.hit;
		}
		covered && out.add( r.id );
	}
	return out;
}
