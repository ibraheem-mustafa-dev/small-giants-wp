// The walker pairs a skeleton's own draft identities give (lib/fill-config.mjs::walkerPairs; the config text is
// lib/pairs.mjs::configText's). One pair per node with a draftRef, measured on the node's ref class, except:
// - a node whose draft element provably does not hold one of its children's draft elements
//   (lib/identity.mjs::childrenOutside) is left out: its block holds more than that element, so every box, gap and
//   ground row would compare a part of the draft with the whole block;
// - a width variant written as a block of its own (lib/skeleton-write-record.mjs: `variantKey` on the variant,
//   `widthVariants` on the default) shares the default's draft element, so each of the two pairs is scoped to resolve
//   only while its own words are rendered (variantScope). Unscoped, the variant's pair compares the draft element with
//   a hidden block at every width the default shows, and the default's at every width the variant shows.
import { childrenOutside } from './identity.mjs';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { copylessKey } from './fact-key.mjs';

const LOOP_COPY_TEXT_PARTS = JSON.parse( fs.readFileSync( fileURLToPath( new URL( '../data/skeleton-decisions.json', import.meta.url ) ), 'utf8' ) ).rules.loopCopyTextParts?.blocks ?? {};

// The selector, document-wide, for the element a tpl key names inside its own import host (an element inside a deeper
// host is excluded), or null when a selector cannot name it alone: a copy past the first in its chain (querySelector
// and a loop's copies share one selector). `inner` drops the host prefix, for use inside :has() on an element already in
// that host.
export function tplSelector( key, { inner = false } = {} ) {
	const m = /^(.+)\/(\d+)#(\d+)$/.exec( key || '' );
	if ( ! m || '0' !== m[ 3 ] ) {
		return null;
	}
	const parts = m[ 1 ].split( '>' );
	const hosts = [ `.sc-host[data-sc-name=${ JSON.stringify( parts[ 0 ] ) }]` ];
	for ( const part of parts.slice( 1 ) ) {
		const p = /^(.*?)(?:@(\d+))?#(\d+)$/.exec( part );
		if ( ! p || '0' !== p[ 3 ] ) {
			return null;
		}
		hosts.push( `.sc-host[data-sc-name=${ JSON.stringify( p[ 1 ] ) }]${ undefined === p[ 2 ] ? '' : `[data-dc-tpl="${ p[ 2 ] }"]` }` );
	}
	const own = `[data-dc-tpl="${ m[ 2 ] }"]:not(${ '.sc-host '.repeat( parts.length + 1 ) }*)`;
	return inner ? own : `${ hosts.join( ' ' ) } ${ own }`;
}

const chainOf = ( key ) => /^(.+)\/\d+#\d+$/.exec( key || '' )?.[ 1 ] ?? null;
const keyOf = ( f ) => ( f && 'object' === typeof f && 'string' === typeof f.tpl ? f.tpl : null );

// A shared draft finder scoped to one width variant. finder: the shared draftRef (a tpl finder or a CSS selector);
// mine: the variant's words key, or null for the default; others: the variants' words keys (for the default). The
// variant resolves only while its words element is inside the shared element; the default only while none is. Returns
// the scoped finder, or null when a selector cannot name the elements (tplSelector) or a words key is in another host.
export function variantScope( finder, mine, others = [] ) {
	const base = keyOf( finder );
	const words = ( mine ? [ mine ] : others ).map( ( k ) => ( base && chainOf( k ) !== chainOf( base ) ? null : tplSelector( k, { inner: true } ) ) );
	if ( ! words.length || words.some( ( w ) => ! w ) ) {
		return null;
	}
	const cond = mine ? `:has(${ words[ 0 ] })` : words.map( ( w ) => `:not(:has(${ w }))` ).join( '' );
	if ( base ) {
		const at = tplSelector( base );
		return at ? { ...finder, within: `${ at }${ cond }` } : null;
	}
	return 'string' === typeof finder ? `:is(${ finder })${ cond }` : null;
}

// Whether the draft element `key` sits inside the draft element `outer` (both inventory keys); null when the chain is
// unknown. parentOf: inventory key -> parent key.
function inside( key, outer, parentOf ) {
	if ( ! parentOf.has( key ) || ! parentOf.has( outer ) ) {
		return null;
	}
	for ( let k = parentOf.get( key ); k; k = parentOf.get( k ) ) {
		if ( k === outer ) {
			return true;
		}
	}
	return false;
}

// A loop's copies read their parts through one representative copy (lib/skeleton-propose.mjs::partsOf, onePerLoop): each copy's
// draftSlots name the representative's header, eyebrow, title and icon, whichever copy the node is. The walker pairs the node's own
// parts, so a slot finder that lands in a sibling copy of the node's own template is rewritten to the same part of the node's own
// copy: the element holding the same place among the descendants of that kind (copylessKey) in the sibling copy and in the node's.
// Without it every copy but the representative's pairs its part with the representative's element, the text of the node's own part is
// no pair's, and Solve writes that part's look (an eyebrow's colour and size) onto the node's root (Mama's Help FAQ items 3 to 12).
// Returns the finder's own-copy key, null when the slot is not in a sibling copy (a part the draft draws outside the block), or
// undefined when the node's own copy draws no such element.
function ownCopyKey( key, base, parentOf ) {
	let sibling = null;
	for ( let k = parentOf.get( key ); k && ! sibling; k = parentOf.get( k ) ) {
		k !== base && copylessKey( k ) === copylessKey( base ) && ( sibling = k );
	}
	if ( ! sibling ) {
		return null;
	}
	const kind = copylessKey( key );
	const within = ( outer ) => [ ...parentOf.keys() ].filter( ( k ) => copylessKey( k ) === kind && inside( k, outer, parentOf ) );
	return within( base )[ within( sibling ).indexOf( key ) ];
}

// A slot that names no element of the block (a pseudo-element, a `>`-prefixed special slot such as a reveal image): it is never a part pair
// from inside the block's own element.
const SPECIAL_SLOT = /^>|::/;

// The draft element a node (lib/fill-skeleton.mjs::skeletonNodes) has for one part of its block, as a finder, in the node's own loop copy; null where the
// part has none, shares the block's own element or is not drawn in this copy.
export function ownPartFinder( n, slot, inventory = null ) {
	const of = ( s ) => n.targets.find( ( t ) => t.slot === s )?.finder ?? null;
	const part = SPECIAL_SLOT.test( slot ) ? null : of( slot );
	const root = of( '' ) ?? n.node?.draftRef ?? null;
	if ( ! part || JSON.stringify( part ) === JSON.stringify( root ) ) {
		return null;
	}
	const key = keyOf( part );
	const base = keyOf( root );
	if ( ! key || ! base || ! inventory?.elements?.length ) {
		return part;
	}
	const own = ownCopyKey( key, base, new Map( inventory.elements.map( ( e ) => [ e.key, e.parentKey ?? null ] ) ) );
	return undefined === own ? null : ( own ? { ...part, tpl: own } : part );
}

// Whether the draft element `key` is one copy of a loop: another copy of its template sits under the same parent.
function inLoop( key, parentOf ) {
	return [ ...parentOf.keys() ].some( ( k ) => k !== key && parentOf.get( k ) === parentOf.get( key ) && copylessKey( k ) === copylessKey( key ) );
}

// The draft elements a loop's copies read their parts through: a slot finder that lands in a sibling copy of its node's own template.
// The copy that holds such an element is the loop's representative, and its own element is its own part.
function readThrough( nodes, parentOf ) {
	const through = new Set();
	for ( const { node } of nodes ) {
		const base = keyOf( node.draftRef );
		for ( const f of Object.values( node.draftSlots || {} ) ) {
			const key = keyOf( f );
			base && key && null !== ownCopyKey( key, base, parentOf ) && through.add( key );
		}
	}
	return through;
}

// The parts a block renders inside itself whose draft elements the draft draws outside the block's own element (a
// navigation's burger the draft places in another row): the block's pair cannot reach them on the draft, and the draft
// element's nearest paired ancestor would count it as its own part. Each pairs on its own: the skeleton's draft element
// for that slot against the slot inside the block. A part inside another such part goes with it; a slot on the block's
// own draft element is the block's pair, and slots sharing one draft element pair once. A part inside the element of a loop copy pairs
// too, as the copy's own element (a slot read through a sibling copy, or one the loop's other copies read through: `through`, readThrough): the walker reads an element's text on the paint carrying most of its text and passes over every element
// another pair measures (parity/lib/paint.mjs::textCarrier), so a copy whose own header is no pair reads its eyebrow as the copy root's
// text and Solve writes the eyebrow's look onto the root (Mama's Help FAQ items). Returns { pairs: [ { ref, slot,
// draft } ], left: [ { ref, why } ] } (left: a slot whose draft element is not in the inventory, so its place is unknown).
export function outsideSlotPairs( node, ref, parentOf, through = new Set() ) {
	const base = keyOf( node.draftRef );
	if ( ! base || ! parentOf?.size ) {
		return { pairs: [], left: [] };
	}
	const left = [];
	const seen = new Set( [ base ] );
	const found = [];
	const loop = inLoop( base, parentOf );
	for ( const [ slot, f ] of Object.entries( node.draftSlots || {} ) ) {
		let key = keyOf( f );
		if ( ! key ) {
			continue;
		}
		const named = key;
		const own = ownCopyKey( key, base, parentOf );
		if ( undefined === own ) {
			seen.has( key ) || left.push( { ref, why: `slot ${ slot } is read through another copy of its loop and this copy draws no such element` } );
			seen.add( key );
			continue;
		}
		own && ( key = own );
		if ( seen.has( key ) ) {
			continue;
		}
		seen.add( key );
		const place = inside( key, base, parentOf );
		if ( null === place ) {
			left.push( { ref, why: `slot ${ slot } draft element not in the inventory` } );
		} else if ( ! place || ( loop && ( own || through.has( named ) ) && ! SPECIAL_SLOT.test( slot ) ) ) {
			found.push( [ slot, own ? { ...f, tpl: key } : f, key ] );
		}
	}
	const pairs = found.filter( ( [ , , k ] ) => ! found.some( ( [ , , g ] ) => g !== k && inside( k, g, parentOf ) ) ).map( ( [ slot, f ] ) => ( { ref, slot, draft: f } ) );
	return { pairs, left };
}

// The text parts of a loop copy's paired part (data/skeleton-decisions.json `rules.loopCopyTextParts`): an accordion item's category
// eyebrow is a part of the block (`.sgs-accordion-item__eyebrow`) printing the item's `category`, and sits inside the header the copy's
// part pair measures. The header's text is the question, not the eyebrow above it, so the eyebrow is a pair of its own (the walker
// reads an element's text on the paint carrying most of it, passing over every element another pair measures): the element inside the
// copy's part whose words are the attribute's text. Returns [ { ref, slot, draft } ].
function textPartPairs( { name, node }, ref, partPairs, parentOf, wordsOf ) {
	const out = [];
	for ( const { attribute, slot } of LOOP_COPY_TEXT_PARTS[ name ] || [] ) {
		const text = String( node.attributes?.[ attribute ] ?? '' ).trim();
		const host = partPairs.find( ( p ) => p.draft?.tpl && ! SPECIAL_SLOT.test( p.slot ) );
		if ( ! text || ! host ) {
			continue;
		}
		const key = [ ...parentOf.keys() ].find( ( k ) => wordsOf.get( k ) === text && inside( k, host.draft.tpl, parentOf ) );
		key && ! partPairs.some( ( p ) => p.slot === slot ) && out.push( { ref, slot, draft: { ...host.draft, tpl: key } } );
	}
	return out;
}

// nodes: lib/fill-skeleton.mjs::skeletonNodes( skeleton ); refs: the ref of each node by index; inventory: the surface's
// skeleton inventory ({ elements: [ { key, parentKey } ] }), which places each slot's draft element (outsideSlotPairs).
// Returns { pairs: [ { ref, draft, slot? } ], left: [ { ref, why } ], unscoped: [ { ref, why } ] } (unscoped: a width
// variant pair kept as the shared finder because no selector names its elements).
export function skeletonPairs( nodes, refs, { inventory = null } = {} ) {
	const parentOf = new Map( ( inventory?.elements || [] ).map( ( e ) => [ e.key, e.parentKey ?? null ] ) );
	const wordsOf = new Map( ( inventory?.elements || [] ).map( ( e ) => [ e.key, String( e.words ?? '' ).trim() ] ) );
	const through = readThrough( nodes.filter( ( x ) => undefined !== x.node.draftRef ), parentOf );
	const pairs = [];
	const left = [];
	const unscoped = [];
	for ( const n of nodes.filter( ( x ) => undefined !== x.node.draftRef && refs[ x.index ] ) ) {
		const ref = refs[ n.index ];
		const outside = childrenOutside( n.node );
		if ( outside.length ) {
			left.push( { ref, why: `its draft element <${ n.node.draftFingerprint.tag }> does not hold its child ${ outside.map( ( o ) => `${ o.name } <${ o.tag }>` ).join( ', ' ) }` } );
			continue;
		}
		const variant = n.node.variantKey || null;
		const others = ( n.node.widthVariants || [] ).map( ( v ) => v.key );
		if ( variant || others.length ) {
			// A slot's draft element is not scoped to a width variant's words, so a variant node's parts stay unpaired.
			const slots = Object.keys( n.node.draftSlots || {} );
			slots.length && left.push( { ref, why: `its width variants share one draft element, so its ${ slots.length } part slot${ 1 === slots.length ? '' : 's' } stay unpaired` } );
		} else {
			const parts = outsideSlotPairs( n.node, ref, parentOf, through );
			pairs.push( ...parts.pairs, ...textPartPairs( n, ref, parts.pairs, parentOf, wordsOf ) );
			left.push( ...parts.left );
		}
		if ( ! variant && ! others.length ) {
			pairs.push( { ref, draft: n.node.draftRef } );
			continue;
		}
		const scoped = variantScope( n.node.draftRef, variant, others );
		scoped || unscoped.push( { ref, why: 'no selector names its width variant\'s words element alone' } );
		pairs.push( { ref, draft: scoped || n.node.draftRef } );
	}
	return { pairs, left, unscoped };
}
