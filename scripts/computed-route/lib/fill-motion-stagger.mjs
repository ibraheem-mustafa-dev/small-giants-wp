// The delays a draft's list entrance gives its items (Spec 38A §8; Spec 48 FR-48-47): a one-shot entrance the draft plays
// on each item of a list with a delay computed from the item's index (`Math.min( i * 26, 320 )`, `140 + i * 55`,
// `80 + Math.min( k * 45, 360 )`, or the inventory's `stagger` field). One list's items may sit in several blocks, and each
// is written where that block takes it:
//   - an item that is a block of its own takes the entrance with its own delay, read from the animation the draft played on
//     it (lib/motion-layers.mjs::delayOf), as any entrance is;
//   - the items a block prints itself (its `supports.sgs.motionItems` part: a drawer menu's rows, a card grid's cards) are
//     no blocks, so that block takes `sgsMotion.stagger` `{ apply: true, offset, step, cap }` with the items' entrance on its
//     root, its offset the delay the draft gave the first item the block prints.
// lib/fill-motion.mjs::motionWrites calls staggerPlans once and applyStagger on each printing block's root.
import { templateKey } from './fact-key.mjs';
import { elementMotion, widestSample } from './fill-motion-element.mjs';
import { staggerOf } from './list-delay.mjs';
import { delayOf } from './motion-layers.mjs';

// A one-shot entrance played on the items of a list: an active Web Animation or CSS animation that runs once on the
// template elements it names.
const isListEntrance = ( r ) => 'active' === ( r.status ?? 'active' ) && /^(?:waapi|css-animation)$/.test( r.mechanism ) && 1 === Number( r.iterations ?? 1 ) && null != r.element?.template_tpl_id;

// The nearest template element that holds every item: the first key every item's parent chain shares.
function holderKeyOf( items, template ) {
	const chains = items.map( ( k ) => template?.elements?.[ k ]?.parentChain ).filter( Array.isArray );
	if ( chains.length !== items.length || ! chains.length ) {
		return null;
	}
	return chains[ 0 ].find( ( k ) => ! items.includes( k ) && chains.every( ( c ) => c.includes( k ) ) ) ?? null;
}

// Whether an element below a block is one of the block's own list items: the first loop met walking up to the block holds
// it directly (only a condition may sit between), or no loop lies on the way. An element deeper inside an item is not.
function isOwnItem( key, above, template ) {
	const chain = template?.elements?.[ key ]?.parentChain || [];
	const below = chain.slice( 0, chain.indexOf( above ) );
	const tagOf = ( k ) => template.elements[ k ]?.tag;
	const loop = below.findIndex( ( k ) => 'sc-for' === tagOf( k ) );
	return loop < 0 || below.slice( 0, loop ).every( ( k ) => /^sc-(?:if|helmet)$/.test( tagOf( k ) ?? '' ) );
}

// The delay the draft gave the first item a block prints, from the samples of the block's own targets that are items: the
// list's start offset when none was sampled.
function firstDelay( { r, stagger, own, sampled } ) {
	const found = own.map( ( x ) => widestSample( sampled?.[ x.t.id ] ) ).filter( Boolean ).map( ( m ) => delayOf( r, m ) );
	return found.length ? Math.min( ...found ) : stagger.offset;
}

// The plans of every list entrance with a per-item delay, one per block that prints items of the list itself:
// { r, items (those it prints), at: { n, t }, stagger | refused }. An item that is a block of its own needs no plan. A list
// no block prints or draws, held by a part of a block, is refused at that part: a part's items have no helper.
// Where one block prints the items of two lists (a menu's rows, and the links inside a row that opens), the list nearer the
// block's own element comes first, and the block takes that one. `keyOf( finder )` gives a target's template key
// (lib/fill-motion.mjs::elementKey); `itemsPart( block )` the part a block declares as its printed items, or null;
// `sampled` the entrances sampled per target.
export function staggerPlans( { records, template, nodes, keyOf, itemsPart = () => null, sampled = {} } ) {
	const targets = new Map();
	for ( const n of nodes || [] ) {
		for ( const t of n.targets ) {
			const key = keyOf( t.finder );
			key && targets.set( key, [ ...( targets.get( key ) || [] ), { n, t } ] );
		}
	}
	const rootAt = ( key ) => ( targets.get( key ) || [] ).find( ( x ) => ! x.t.slot );
	const chainOf = ( key ) => template?.elements?.[ key ]?.parentChain || [];
	const plans = [];
	for ( const r of ( records || [] ).filter( isListEntrance ) ) {
		const s = staggerOf( r );
		if ( ! s ) {
			continue;
		}
		const items = [ r.element.template_tpl_id ].flat().map( ( tpl ) => templateKey( { dc: r.element.dc, tpl } ) );
		// The block each item belongs to: the item's own, else the nearest one above it.
		const printed = new Map();
		const loose = [];
		for ( const k of items.filter( ( x ) => ! rootAt( x ) ) ) {
			const above = chainOf( k ).find( rootAt );
			const at = above && rootAt( above );
			if ( at && itemsPart( at.n.name ) && isOwnItem( k, above, template ) ) {
				printed.set( at, { key: above, items: [ ...( printed.get( at )?.items || [] ), k ] } );
			} else {
				loose.push( k );
			}
		}
		for ( const [ at, { key, items: own } ] of printed ) {
			const plan = { r, items: own, at, depth: Math.min( ...own.map( ( k ) => chainOf( k ).indexOf( key ) ) ) };
			if ( s.refused ) {
				plans.push( { ...plan, refused: s.refused } );
				continue;
			}
			const drawn = own.flatMap( ( k ) => targets.get( k ) || [] );
			plans.push( { ...plan, stagger: { ...s, offset: firstDelay( { r, stagger: s, own: drawn, sampled } ) } } );
		}
		// A list none of whose items is a block or printed by one: the walk up from the element that holds them stops at the
		// first element that is a target or that the draft's script holds by a ref (the list's own scope).
		if ( loose.length === items.length ) {
			const holderKey = holderKeyOf( items, template );
			const stop = holderKey && [ holderKey, ...chainOf( holderKey ) ].find( ( k ) => targets.has( k ) || template.elements[ k ]?.attrs?.ref );
			const hit = targets.get( stop ) || [];
			const at = rootAt( stop ) || hit[ 0 ];
			if ( at ) {
				plans.push( { r, items, at, depth: 0, refused: s.refused || `the items' list is held by ${ at.t.slot ? `the ${ at.t.slot } part of ${ at.n.name }` : at.n.name }, which neither draws them as blocks nor prints them as its own items (Spec 38A §8), so the ${ s.offset }ms + ${ s.step }ms per item${ s.cap ? ` up to ${ s.cap }ms` : '' } has no home` } );
			}
		}
	}
	return plans.sort( ( a, b ) => a.depth - b.depth );
}

// Writes the plans held at one root target onto the node's document (lib/fill-motion.mjs::motionWrites raises a refused
// plan's row itself): the stagger and the items' entrance on the root, or a named unmapped row. `own` is the root's own motion (elementMotion's element); `emArgs` the elementMotion options
// (mdb, ctx, offers). Returns the record ids written.
export function applyStagger( { plans, doc, own, where, out, pending, emArgs } ) {
	const used = [];
	for ( const p of plans ) {
		const row = ( reason ) => out.unmapped.push( { ...where, property: 'motion', value: p.r.id, reason } );
		const ownEntrance = own?.entrance || doc.elements.root?.entrance;
		if ( doc.stagger ) {
			row( `a second staggered list in ${ where.block }: a block holds one stagger, and its stagger is already ${ JSON.stringify( doc.stagger ) }` );
			continue;
		}
		if ( ownEntrance ) {
			row( `${ where.block } plays an entrance of its own, and with the stagger helper on its items take the block's entrance (Spec 38A §8), so the items' entrance and the block's cannot both be written` );
			continue;
		}
		// The stagger holds every item's delay, so the entrance carries none of its own.
		const e = elementMotion( [ { ...p.r, delay_ms: 0, stagger: null } ], { ...emArgs, sampled: undefined, runtime: [], target: 'root' } );
		out.unmapped.push( ...e.unmapped.map( ( u ) => ( { ...where, property: 'motion', value: u.record, reason: u.reason } ) ) );
		if ( ! e.element.entrance ) {
			continue;
		}
		doc.elements.root = { ...( doc.elements.root || {} ), entrance: e.element.entrance };
		doc.stagger = { apply: true, ...p.stagger };
		pending.push( 'root' );
		used.push( p.r.id );
		out.notes.push( { ...where, text: `${ p.r.id }: the items' entrance with a delay of ${ p.r.delay_ms ?? JSON.stringify( p.r.stagger ) } is this block's stagger (start ${ p.stagger.offset }ms, step ${ p.stagger.step }ms${ p.stagger.cap ? `, at most ${ p.stagger.cap }ms` : '' }) with that entrance, which its items take` } );
	}
	return used;
}
