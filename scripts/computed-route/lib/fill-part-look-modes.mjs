// The part-look mode rules in Fill's output (RF7; Spec 48 FR-48-60 and FR-48-87): the content and mode settings of a shop block
// that choose what a part shows (a card's wishlist heart, brand overlay and saving badge, its pickers and button words; the buy box's
// add-to-basket words; data/part-look-modes.json) have no CSS property, so the look pairing never places them. Fill runs part-look's
// draft read (part-look.mjs::runPartLook, offline: it serves the draft itself and touches no site) for the part-look surfaces whose
// block this surface's tree holds, and writes their mode rules' values onto every node of that block, so a site build writes them.
// - A part-look surface applies when its page template (data/part-locators.json `template`) is this surface's target template. A
//   surface Fill alone writes names its template as `fillTemplate` (the basket, the checkout and the basket's gift switch: their blocks
//   are nodes of the cart and checkout templates' trees, lib/woo-content-tree.mjs, so no site run writes them again); part-look's own
//   write refuses such a surface.
// - A loop card (`loopCard`: a card standing for every item of a loop, `itemTemplate`, as the related
//   products' cards on a product page, or one tile of a loop of product tiles placed each as its own card, `loopItem`, as a page's
//   gift or best-seller row) takes its block's rules from any part-look surface of that block, read on this surface's own draft
//   page: the loop's cards are read where they are drawn. A lone card is no loop card: the cards read on the page are not its.
// - A part-look surface with no page template (the header's basket drawer, the account page and its signed-in views) applies to the
//   surface part-look reads it on (its `entryOf`, else its own name: `header`, `my-account`), and part-look opens it from the draft's
//   own facts (`derive`, lib/part-look-opening.mjs), so no client file is needed. Its live `--verify` against a scratch copy stays the
//   standalone command (`node scripts/computed-route/part-look.mjs`).
// - A look value goes to the one reader that read it, node by node (`pairedByFill`): Fill's own pairing keeps a setting whose element
//   it read on that node, and part-look's value (its companions with it) is written everywhere else: WooCommerce's blocks, a block
//   with no calibration, a setting the calibration holds no entry for (a part the default look leaves undrawn: a product card's
//   brand overlay), a part no finder names (the buy box's photo frame) and a node Fill read nothing of (the order's items, the
//   basket's gift box). A value Fill's own pairing cannot read from the element (`asText`: the alignment of a button that lays its
//   words out as text) is this writer's too.
// A setting the block lacks, a value the node already holds differently, a rule part-look leaves as a gap and a surface it refuses
// are rows or notes, never written silently. Every value part-look read ends in a write, a row or a `kept` row with its reason; one
// that ends in none stops Fill once its outputs are written (`lostMessage`).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setAttr } from './tree.mjs';
import { blockDraws, instancePlan, ownersOfPart, saidElsewhere } from './part-look-instances.mjs';
import { pathReader, settingPaths } from './fill-unread.mjs';
import { longhandsOf, paintedProps } from './css-families.mjs';
import { expandGroups } from './part-locator-groups.mjs';
import { LOOSE } from './resolve.mjs';
import { unownedGaps } from './part-look-layout-gaps.mjs';
import { PROPS, READ_WIDTHS } from './fill-read.mjs';
import { widestRead } from './per-width.mjs';
import { BADGE_FIELD } from './catalogue-texts.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const json = ( v ) => JSON.stringify( v ?? null );
const readData = ( name ) => JSON.parse( fs.readFileSync( path.join( HERE, '..', 'data', name ), 'utf8' ) );
export const readLocators = () => expandGroups( readData( 'part-locators.json' ) );
// Whether a Fill node is a loop card: it stands for every item of a loop (`itemTemplate`) or is one tile of a loop the skeleton placed
// tile by tile (`loopItem`, lib/skeleton-propose.mjs: the product tiles of rules.productTile).
export const loopCard = ( rec ) => !! ( rec.node?.itemTemplate || rec.node?.loopItem );

// Whether Fill's own pairing can read a setting's look from the draft: the block's calibration holds an entry for the setting (its
// slot, where Fill reads the draft element), or for the setting a companion write belongs to (`companionOf`). Settings of a part the
// default look never draws have no entry, so part-look is their only reader. cal: the block's calibration, or null.
export const fillReadsSetting = ( cal, w ) => !! cal && !! cal.settings?.[ w.companionOf ?? w.attr ];

// The state a record is about (`state`, else the `(hover)` its property ends with); null at rest.
const STATE_SUFFIX = /\s\(([\w-]+)\)$/;
const stateOf = ( r ) => {
	const s = r.state ?? STATE_SUFFIX.exec( r.property ?? r.prop ?? '' )?.[ 1 ] ?? null;
	return 'default' === s || 'rest' === s ? null : s;
};

// Whether Fill's own pairing read a setting of one node from the draft: the block's calibration holds an entry for it
// (`fillReadsSetting`) and a finder read an element that entry paints on this node (`slots`: the paths Fill read there, the
// `readSlots` fillTree returns per node). On a node Fill read nothing of (the order's items, the basket's gift box), or not that
// part of (the buy box's photo frame), part-look is the setting's only reader. A WooCommerce host block (the Cart, the Checkout, the
// shop's filter and sorting blocks) is never read by Fill's own pairing: the draft has no element of its own for the block or its
// parts (the skeleton stands the block in for a region, `draftStandsFor`).
// A setting that paints only properties Fill's computed read leaves out (`position`) is read by Fill where the draft declares one of them and
// nowhere else: `answered( w )` says whether it was (a write or a row of that setting on the node, `answersOf`). A state's look (`(hover)`)
// is that pairing's only where it was answered too: a read it did nothing about goes to part-look.
export const pairedByFill = ( block, cal, w, slots = [], answered = () => false ) => {
	const entry = /^woocommerce\//.test( block ) || ! fillReadsSetting( cal, w ) ? null : cal.settings[ w.companionOf ?? w.attr ];
	return !! entry && pathReader( cal, slots )( settingPaths( entry ) ) && ( ( readComputed( entry ) && null === stateOf( w ) ) || answered( w ) );
};
let computed = null;
const withLonghands = ( p ) => [ p, ...longhandsOf( p ) ];
const readComputed = ( entry ) => {
	const props = paintedProps( entry );
	computed ??= new Set( PROPS );
	return ! props.length || props.some( ( p ) => withLonghands( p ).some( ( q ) => computed.has( q ) ) );
};

// The settings the mode rules of a block decide (data/part-look-modes.json): only their gaps are this writer's rows.
export const ruleSettingsOf = ( modes, block ) => new Set( ( modes?.blocks?.[ block ]?.rules || [] ).map( ( r ) => r.setting ) );

// The part-look surfaces a Fill surface reads: [ { surface, block, cross } ] (`cross`: the rules apply to the block's loop cards only: a
// block whose own page is another template, or a surface whose locator says `loopCards`, the related row's cards on the product page,
// so a lone card there takes no rule read from the row). A locator marked `anyPage` is read on every page that is not the block's own
// template, and only for the settings it lists (listedOnly). nodes: lib/fill-skeleton.mjs::skeletonNodes; template: the surface's target template; surfaceKey:
// its surfaces.json key.
export function partLookSurfacesFor( { locators, template, nodes, surfaceKey = null } ) {
	const out = [];
	for ( const [ surface, loc ] of Object.entries( locators?.surfaces || {} ) ) {
		const of = loc.block ? nodes.filter( ( r ) => r.name === loc.block ) : [];
		if ( ! of.length ) {
			continue;
		}
		// A surface any page can draw (`nodeParts`: an accordion's own filter) is read on the first node of its block that names the
		// draft's elements (`node`: its index), and written there alone: another accordion draws no filter, or its own (`unread`).
		if ( loc.nodeParts ) {
			const named = of.filter( ( r ) => r.node[ loc.nodeParts ] ).map( ( r ) => r.index );
			const at = loc.nth ?? 0;
			named.length > at && out.push( { surface, block: loc.block, cross: false, node: named[ at ], ...( named.length > 1 && ! loc.eachNode ? { unread: named.slice( 1 ) } : {} ) } );
			continue;
		}
		if ( loc.anyPage ) {
			! Object.values( locators.surfaces ).some( ( o ) => o.block === loc.block && template && o.template === template ) && out.push( { surface, block: loc.block, cross: false } );
			continue;
		}
		const own = loc.template || loc.fillTemplate;
		if ( ! own ) {
			surfaceKey && ( loc.entryOf || surface ) === surfaceKey && out.push( { surface, block: loc.block, cross: false } );
			continue;
		}
		if ( template && own === template ) {
			if ( loc.loopCards && ! of.some( loopCard ) ) {
				continue;
			}
			out.push( { surface, block: loc.block, cross: !! loc.loopCards } );
		} else if ( of.some( loopCard ) && ! out.some( ( s ) => s.block === loc.block ) && ! Object.values( locators.surfaces ).some( ( o ) => o.block === loc.block && ( o.template || o.fillTemplate ) === template ) ) {
			out.push( { surface, block: loc.block, cross: true } );
		}
	}
	return out;
}

// A read whose locator lists the settings it decides (`settings`: a box's wording on a page other than its own) hands on those
// settings' mode values and gaps and nothing else of the read: the block's looks and layout stay as they are on that page.
export const listedOnly = ( read, settings ) => ( { block: read.block, build: {
	writes: ( read.build?.writes || [] ).filter( ( w ) => w.mode && settings.includes( w.attr ) ),
	gaps: ( read.build?.gaps || [] ).filter( ( g ) => settings.includes( g.setting ) ),
} } );

// The locators with one surface for each node that names its own draft elements, where the surface is read for `eachNode` of its block
// (a page's rows of filter chips): the first keeps the surface's name, the next are `<surface>-2` and on.
export function withEachNode( locators, nodes ) {
	const more = Object.entries( locators.surfaces ).filter( ( [ , loc ] ) => loc.eachNode ).flatMap( ( [ surface, loc ] ) => nodes.filter( ( r ) => r.name === loc.block && r.node[ loc.nodeParts ] ).slice( 1 ).map( ( r, i ) => [ `${ surface }-${ i + 2 }`, { ...loc, nth: i + 1 } ] ) );
	return more.length ? { ...locators, surfaces: { ...locators.surfaces, ...Object.fromEntries( more ) } } : locators;
}

// The draft elements the nodes of each `nodeParts` surface name, { surface: { part id: [ { dc, tpl } ] } }, from the node the surface is read on.
export const nodePartsOf = ( { wanted, locators, nodes } ) => Object.fromEntries( wanted.filter( ( w ) => locators.surfaces[ w.surface ].nodeParts ).map( ( w ) => {
	const named = nodes.find( ( r ) => r.index === w.node ).node[ locators.surfaces[ w.surface ].nodeParts ];
	return [ w.surface, Object.fromEntries( Object.entries( named ).map( ( [ id, at ] ) => [ id, [ at ] ] ) ) ];
} ) );

// What part-look found and no setting holds, as the unmapped rows Fill reports (and the run ledger and the sweep count): a look the draft's
// element carries and no setting of its part holds, a located part whose settings no draft element pairs, and a part with no locator. They
// sit on the first node of the block: the gap is the surface's, not one node's.
const GAP_REASONS = { 'no-setting': 'a look the draft element carries and no setting of its part holds', unpaired: 'a locator, no draft element', 'no-locator': 'no locator for the part, so the draft was not read for it' };
export function gapRows( { surface, block, build, ref } ) {
	const widest = ( draft ) => ( draft ? widestRead( draft ) ?? Object.values( draft ).find( ( v ) => undefined !== v && null !== v ) ?? null : null );
	const part = ( kind, p, property, value, extra = '' ) => ( { node: ref, block, slot: p ?? '', property, value: json( value ), state: null, reason: `part-look ${ surface }: ${ GAP_REASONS[ kind ] }${ extra }` } );
	return [
		...( build?.noSetting || [] ).map( ( n ) => part( 'no-setting', n.part, n.property, widest( n.draft ) ) ),
		...( build?.unpaired || [] ).map( ( u ) => part( 'unpaired', u.part, '(part)', null, ` (${ u.settings } settings)` ) ),
		...( build?.noLocator || [] ).map( ( u ) => part( 'no-locator', u.part, '(part)', null, ` (${ u.settings } settings)` ) ),
	];
}

// The read widths the draft draws a node at: those where one of its elements rendered. reads: Fill's draft read (lib/fill-read.mjs).
export const nodeWidths = ( rec, reads ) => READ_WIDTHS.filter( ( w ) => ( rec.targets || [] ).some( ( t ) => reads?.widths?.[ w ]?.[ t.id ] && ! reads.widths[ w ][ t.id ].missing ) );

// The mode writes of part-look's surfaces onto the tree. results: runPartLook's report surfaces ({ [surface]: { block, build } });
// wanted: partLookSurfacesFor's list; pairedByFill( block, write, rec ): whether Fill's own pairing read the write's setting on the
// node `rec` (default: every setting, so only the mode rules are written); instanceOf( surface, block ): { spec, owners, rows } of the surface's locator group,
// so a setting read from a part only some of several nodes of the block draw goes to those nodes (lib/part-look-instances.mjs::instancePlan).
// drawnAt( rec ): the read widths the draft draws a node at (nodeWidths), or null; of several nodes of the block, a value that speaks only
// where one is not drawn is the drawn one's (lib/part-look-instances.mjs::saidElsewhere). A node holding an inner block the modes
// name in `innerReplaces` takes no setting and no gap row for the parts that block draws (replacedBy).
// Writes into the tree; returns { writes, unmapped, notes, siteOptions, kept, lost }. Every value part-look read ends in a write, a
// site option, an unmapped row or a `kept` row ({ surface, node, block, setting, of (the setting a companion belongs to, else its own),
// part, property, value, holds, reason: one of KEPT_REASONS }); one that ends in none is `lost`.
export function modeWrites( { results, wanted, nodes, flat, refOf, attrExists, attrType = () => null, attrShape = () => null, pairedByFill = () => true, instanceOf = () => null, drawnAt = () => null, modes = readData( 'part-look-modes.json' ) } ) {
	const out = { writes: [], unmapped: [], notes: [], siteOptions: [], kept: [], lost: [] };
	const carries = [];
	for ( const { surface, block, cross, node: only, unread } of wanted ) {
		const r = results?.[ surface ];
		if ( ! r?.build ) {
			continue;
		}
		const recs = nodes.filter( ( n ) => n.name === block && ( ! cross || loopCard( n ) ) && ( undefined === only || n.index === only ) );
		unread?.forEach( ( i ) => out.notes.push( `part-look ${ surface }: ${ refOf( flat[ i ] ) } draws the part too, and only ${ refOf( flat[ only ] ) } was read: its look is not written` ) );
		// A mode rule that names a `siteOption` sets one key of a site-wide option, not a setting of the block (the order number
		// prefix is one for the whole site): it goes to the site options Fill writes (siteOptionsOf), once, and to no node.
		for ( const w of ( r.build.writes || [] ).filter( ( x ) => x.mode && x.siteOption ) ) {
			recs.length && out.siteOptions.push( { option: w.siteOption.option, key: w.siteOption.key, value: w.value, record: `part-look ${ surface }: ${ w.evidence || w.attr }` } );
		}
		// The values that have an outcome on this surface; what is left at the end is lost.
		const ended = new Set( ( r.build.writes || [] ).filter( ( x ) => x.mode && x.siteOption ) );
		const keep = ( w, rec, reason ) => {
			const node = flat[ rec.index ];
			const [ top, ...rest ] = w.attr.split( '.' );
			const whole = node.attributes?.[ top ];
			out.kept.push( { surface, node: refOf( node ), block, setting: w.attr, of: w.companionOf ?? w.attr, part: w.part ?? '', property: w.property ?? '(mode)', value: json( w.value ), holds: json( rest.length ? whole?.[ rest.join( '.' ) ] : whole ), reason } );
			ended.add( w );
		};
		// The rules' values, the look values and the preset a built-in button takes. A look Fill's own pairing read on a node stays that
		// pairing's there. lib/fill-preset.mjs matches only a node that is itself a button, so the preset of a button inside a block is written here:
		// the looks it gives are written by no one.
		const decided = ( r.build.writes || [] ).filter( ( w ) => ! w.siteOption );
		// A setting a mode rule writes holds the rule's value: the rule measured what the setting does (the space between two parts), where the
		// look is one element's own style (a heading's margin of 0).
		const ruled = new Set( decided.filter( ( w ) => w.mode ).map( ( w ) => w.attr ) );
		const group = recs.length > 1 ? instanceOf( surface, block ) : null;
		const plan = group ? instancePlan( { blocks: recs.map( ( rec ) => flat[ rec.index ].attributes || {} ), spec: group.spec, owners: group.owners, writes: decided, rows: group.rows } ) : null;
		const drawn = recs.map( ( rec ) => drawnAt( rec ) );
		// A rule's value for a part an inner block draws in the node's place, which that block takes on a setting of its own.
		const carried = [];
		! cross && recs.length && out.unmapped.push( ...gapRows( { surface, block, build: replacedBy( modes, block, flat[ recs[ 0 ].index ] ).build( r.build ), ref: refOf( flat[ recs[ 0 ].index ] ) } ) );
		// A state read that repeats the part's rest read needs no writer of its own where the rest read is Fill's pairing's (as unansweredByFill).
		const repeatsRest = ( w, rec ) => decided.some( ( r ) => ! r.mode && r.part === w.part && `${ r.property } (hover)` === w.property && sameLook( json( r.value ), json( w.value ) ) && pairedByFill( block, r, rec ) );
		for ( const [ i, rec ] of recs.entries() ) {
			const node = flat[ rec.index ];
			const ref = refOf( node );
			const replaced = replacedBy( modes, block, node );
			for ( const w of decided ) {
				const row = { node: ref, block, slot: w.mode ? '' : w.part || '', property: w.property || '(mode)', value: json( w.value ), state: null };
				const what = w.mode ? ( w.evidence || 'mode rule' ) : `the draft's ${ w.part } ${ w.property }`;
				// A write to one key of an object setting (`strings.orders`, the account's tab words) is that key of the setting, merged
				// into what the node holds of it (part-look.mjs::mergeKeyWrites does the same for a site write).
				const dot = w.attr.indexOf( '.' );
				const top = dot < 0 ? w.attr : w.attr.slice( 0, dot );
				const key = dot < 0 ? null : w.attr.slice( dot + 1 );
				if ( replaced.setting( top ) ) {
					keep( w, rec, 'inner-block' );
					w.mode && carried.push( ...replaced.carry( top ).map( ( c ) => ( { ...c, w, rec } ) ) );
					continue;
				}
				if ( ( plan && ! plan.takes( top, i ) ) || ( null === key && saidElsewhere( { value: w.value, drawn, i, takes: ( j ) => ! plan || plan.takes( top, j ) } ) ) ) {
					keep( w, rec, 'other-instance' );
					continue;
				}
				if ( ! w.mode && ruled.has( w.attr ) ) {
					keep( w, rec, 'rule' );
					continue;
				}
				if ( ! w.mode && ! w.asText && ( pairedByFill( block, w, rec ) || repeatsRest( w, rec ) ) ) {
					keep( w, rec, 'main-reader' );
					continue;
				}
				if ( ! attrExists( block, top ) ) {
					out.unmapped.push( { ...row, reason: `part-look ${ surface }: ${ block } has no ${ top } setting (${ what })` } );
					ended.add( w );
					continue;
				}
				const whole = node.attributes?.[ top ];
				if ( null !== key && undefined !== whole && ( null === whole || 'object' !== typeof whole || Array.isArray( whole ) ) ) {
					out.unmapped.push( { ...row, reason: `conflict: ${ top } holds ${ json( whole ) }, not an object to set ${ key } in; part-look ${ surface } reads ${ json( w.value ) }` } );
					ended.add( w );
					continue;
				}
				// A rule that states some sides only (`adds`) joins what the node holds of the box, on the placement it was measured for
				// (`when`). A side the two state differently is the conflict below.
				if ( w.adds ) {
					const placed = ! Object.entries( w.when ?? {} ).some( ( [ a, v ] ) => undefined !== node.attributes?.[ a ] && node.attributes[ a ] !== v );
					const sum = added( whole ?? {}, w.value );
					if ( placed && sum && json( sum ) !== json( whole ?? {} ) ) {
						const { before, after } = setAttr( node, { attr: top, value: sum, merge: 'replace' } );
						out.writes.push( { node: ref, index: rec.index, block, slot: row.slot, prop: row.property, attr: top, before, after, widths: [], how: 'part-look-mode', note: `part-look ${ surface }: ${ what }` } );
						ended.add( w );
						continue;
					}
					if ( ! placed || sum ) {
						keep( w, rec, placed ? 'equal' : 'rule' );
						continue;
					}
				}
				const shaped = boxShaped( w.value, null === key ? attrShape( block, top ) : null );
				if ( shaped.why ) {
					out.unmapped.push( { ...row, reason: `part-look ${ surface }: ${ w.attr } ${ shaped.why } (${ what })` } );
					ended.add( w );
					continue;
				}
				const value = typedValue( shaped.value, null === key ? attrType( block, top ) : null );
				const held = null === key ? whole : whole?.[ key ];
				if ( undefined !== held && json( held ) !== json( value ) ) {
					out.unmapped.push( { ...row, reason: `conflict: ${ w.attr } already holds ${ json( held ) }; part-look ${ surface } reads ${ json( w.value ) } (${ what })` } );
					ended.add( w );
					continue;
				}
				if ( undefined !== held ) {
					keep( w, rec, 'equal' );
					continue;
				}
				const { before, after } = setAttr( node, { attr: top, value: null === key ? value : { ...( whole || {} ), [ key ]: value }, merge: 'replace' } );
				out.writes.push( { node: ref, index: rec.index, block, slot: row.slot, prop: row.property, attr: top, ...( null === key ? {} : { key } ), before, after, widths: w.mode ? [] : Object.keys( w.draft || {} ).map( Number ), how: w.mode ? 'part-look-mode' : 'part-look-look', note: `part-look ${ surface }${ cross ? ' (read on this page\'s loop cards)' : '' }: ${ what }` } );
				ended.add( w );
			}
			carries.push( ...carried.splice( 0 ).map( ( c ) => ( { ...c, surface, block } ) ) );
			for ( const g of ( r.build.gaps || [] ).filter( ( x ) => ruleSettingsOf( modes, block ).has( x.setting ) && ! replaced.setting( x.setting ) ) ) {
				out.unmapped.push( { node: ref, block, slot: '', property: `(mode) ${ g.setting }`, value: json( g.evidence ?? null ), state: null, reason: `part-look ${ surface }: ${ g.what }` } );
			}
		}
		out.lost.push( ...( r.build.writes || [] ).filter( ( w ) => ! ended.has( w ) ).map( ( w ) => ( { surface, block, setting: w.attr, part: w.part ?? '', value: json( w.value ) } ) ) );
	}
	// Last, so the inner block's own look (another surface) is there to be corrected whichever surface ran first: the rule measured the
	// distance this block draws, the look is the draft element's own style. Only the sides the rule states are taken.
	for ( const { surface, block, w, rec, child, to, sides } of carries ) {
		const held = child.attributes?.[ to ] || {};
		const value = { ...held };
		for ( const [ tier, box ] of Object.entries( w.value || {} ) ) {
			value[ tier ] = { ...( held[ tier ] || {} ), ...Object.fromEntries( sides.filter( ( s ) => undefined !== box?.[ s ] ).map( ( s ) => [ s, box[ s ] ] ) ) };
		}
		if ( json( value ) !== json( held ) ) {
			const { before, after } = setAttr( child, { attr: to, value, merge: 'replace' } );
			out.writes.push( { node: refOf( child ), index: flat.indexOf( child ), block: child.name, slot: '', prop: w.property || '(mode)', attr: to, before, after, widths: [], how: 'part-look-mode', note: `part-look ${ surface }: ${ block } ${ w.attr } carried to the block that draws the part (node ${ refOf( flat[ rec.index ] ) }): ${ w.evidence || 'mode rule' }` } );
		}
	}
	return out;
}

// A box (`{ tier: { side: length } }`) with the sides of `more` it does not state, or null where the two state one side differently.
function added( held, more ) {
	const out = { ...held };
	for ( const [ k, v ] of Object.entries( more ) ) {
		if ( undefined === out[ k ] ) {
			out[ k ] = v;
			continue;
		}
		const deeper = v && 'object' === typeof v && out[ k ] && 'object' === typeof out[ k ] ? added( out[ k ], v ) : null;
		if ( deeper ) {
			out[ k ] = deeper;
		} else if ( json( out[ k ] ) !== json( v ) ) {
			return null;
		}
	}
	return out;
}

// What a node's inner blocks draw in its place (data/part-look-modes.json `innerReplaces`): `setting( name )` whether the node
// leaves the setting alone, `build( b )` the surface's gap lists without the replaced parts, `carry( name )` the inner blocks that take a
// rule's value for the setting on one of their own (`carries`: { to, sides }).
function replacedBy( modes, block, node ) {
	const held = Object.entries( modes?.blocks?.[ block ]?.innerReplaces || {} ).filter( ( [ inner ] ) => ( node?.innerBlocks || [] ).some( ( c ) => c.name === inner ) ).map( ( [ inner, v ] ) => ( { ...v, inner } ) );
	const parts = new Set( held.flatMap( ( v ) => v.parts || [] ) );
	const without = ( list ) => ( list || [] ).filter( ( g ) => ! parts.has( g.part ) );
	return {
		setting: ( name ) => held.some( ( v ) => new RegExp( v.settings ).test( name ) ),
		carry: ( name ) => held.flatMap( ( v ) => ( v.carries?.[ name ] ? ( node.innerBlocks || [] ).filter( ( c ) => c.name === v.inner ).map( ( child ) => ( { child, ...v.carries[ name ] } ) ) : [] ) ),
		build: ( b ) => ( parts.size ? { ...b, noSetting: without( b?.noSetting ), unpaired: without( b?.unpaired ), noLocator: without( b?.noLocator ) } : b ),
	};
}

// A gallery tag or sticker whose draft words are each product's own badge (the inventory's product texts row bound to the badge field)
// takes the product's badge: the block's `<tag>Source` set to `product`, so the typed words are not every product's.
// Writes into the tree; returns { writes }.
export function badgeSourceWrites( { flat, refOf, rows = [], attrExists } ) {
	const own = new Set( rows.filter( ( r ) => 'bound' === r.kind && BADGE_FIELD === r.field ).flatMap( ( r ) => Object.values( r.values || {} ) ).map( spaced ) );
	const writes = [];
	for ( const [ index, node ] of ( own.size ? flat : [] ).entries() ) {
		for ( const prefix of [ 'galleryTag', 'gallerySticker' ] ) {
			const text = node.attributes?.[ `${ prefix }Text` ];
			const attr = `${ prefix }Source`;
			if ( 'string' !== typeof text || ! own.has( spaced( text ) ) || undefined !== node.attributes[ attr ] || ! attrExists( node.name, attr ) ) {
				continue;
			}
			const { before, after } = setAttr( node, { attr, value: 'product', merge: 'replace' } );
			writes.push( { node: refOf( node ), index, block: node.name, slot: '', prop: '(mode)', attr, before, after, widths: [], how: 'part-look-mode', note: `product texts: the draft's ${ prefix } words are each product's own badge, so the block takes the product's` } );
		}
	}
	return { writes };
}

const spaced = ( s ) => String( s ?? '' ).replace( /\s+/g, ' ' ).trim();

// Why a value part-look read is written by nobody here (modeWrites `kept`): Fill's own pairing read the part on that node, the node
// already holds the same value, another node of the block draws the part or is the one drawn at the value's widths, a mode rule writes
// the setting, or an inner block of the node draws the part.
export const KEPT_REASONS = [ 'main-reader', 'equal', 'other-instance', 'rule', 'inner-block' ];

// The kept `main-reader` rows Fill's own pairing left no record of: no write of the setting on the node, and no row on an element the
// setting paints naming one of its properties. rows: every unwritten record of the run ({ node, slot, property or prop }); calOf( block ): its
// calibration. Such a value was read twice and kept by neither reader.
export function unansweredByFill( { kept, ...of } ) {
	const answers = answersOf( of );
	// A hover read that repeats the part's rest read needs no writer: the rest look holds through the pointer, so Fill's own pairing
	// records nothing for it. It is answered where the rest read is.
	const restAnswers = ( k ) => kept.some( ( r ) => r.node === k.node && r.block === k.block && r.part === k.part && `${ r.property } (hover)` === k.property && sameLook( r.value, k.value ) && answers( r ) );
	return kept.filter( ( k ) => 'main-reader' === k.reason && ! answers( k ) && ! restAnswers( k ) );
}

// Whether two recorded values (JSON text) say the same look however each is spread over sides and tiers.
const sameLook = ( a, b ) => {
	const [ x, y ] = [ a, b ].map( ( v ) => new Set( leaves( JSON.parse( v ?? 'null' ) ) ) );
	return x.size === y.size && [ ...x ].every( ( v ) => y.has( v ) );
};
const leaves = ( v ) => ( null !== v && 'object' === typeof v ? Object.values( v ).flatMap( leaves ) : [ v ] );

// Whether Fill's own pairing left a write or a row of a setting on a node, or wrote its value to a part the read was passed on to: `answers( { node, block, setting, of } )`. `of` is the setting a
// companion belongs to, else its own. writes, rows, calOf: as unansweredByFill takes them.
export function answersOf( { writes, rows, calOf } ) {
	const written = new Set( writes.map( ( w ) => `${ w.node } ${ w.attr }` ) );
	// A line left to the font (`<setting>Unit` 'normal', lib/resolve.mjs) holds the line read, with no number beside it.
	const natural = new Set( writes.filter( ( w ) => 'normal' === w.after && /LineHeightUnit$|^lineHeightUnit$/.test( w.attr ) ).map( ( w ) => `${ w.node } ${ w.attr.slice( 0, -4 ) }` ) );
	const byNode = new Map();
	for ( const r of rows ) {
		for ( const node of r.nodes?.length ? r.nodes : [ r.node ] ) {
			byNode.has( node ) || byNode.set( node, [] );
			byNode.get( node ).push( r );
		}
	}
	return ( k ) => {
		if ( written.has( `${ k.node } ${ k.of }` ) || written.has( `${ k.node } ${ k.setting }` ) || natural.has( `${ k.node } ${ k.of }` ) ) {
			return true;
		}
		const entry = calOf( k.block )?.settings?.[ k.of ];
		const paths = [ ...settingPaths( entry ), ...( entry?.reaches || [] ) ].map( LOOSE );
		const props = new Set( paintedProps( entry ).flatMap( withLonghands ) );
		// An inherited value equal on the element the setting paints is asked of a part that paints it over (lib/fill-prop.mjs::
		// resolveOne): the write on that part, read from the setting's own element (`readSlot`) with this very value, answers the read.
		const movedOn = ( w ) => w.node === k.node && undefined !== w.readSlot && w.readSlot !== w.slot && paths.includes( LOOSE( w.readSlot ) ) && withLonghands( w.prop ).some( ( q ) => props.has( q ) ) && json( w.after ) === k.value;
		if ( writes.some( movedOn ) ) {
			return true;
		}
		// A row names its property as `property`, a held one (the divergence ledger's, a default state's) as `prop`.
		// Only a row about the same state answers, and one that just warns the block moves by itself (`warnsOnly`) never does.
		return ( byNode.get( k.node ) || [] ).some( ( r ) => {
			const p = ( r.property ?? r.prop )?.replace( STATE_SUFFIX, '' );
			return !! p && ! r.warnsOnly && stateOf( r ) === stateOf( k ) && paths.includes( LOOSE( r.slot ) ) && withLonghands( p ).some( ( q ) => props.has( q ) );
		} );
	};
}

// The message that stops Fill for values part-look read and no one kept (modeWrites `lost`, unansweredByFill), or null.
export function lostMessage( surface, lost ) {
	return lost.length ? `part-look-lost: fill ${ surface }: ${ lost.length } value${ 1 === lost.length ? '' : 's' } read from the draft ended in no write and no row (lib/fill-part-look-modes.mjs): ${ lost.map( ( l ) => `${ l.block } ${ l.setting } = ${ l.value }` ).join( '; ' ) }` : null;
}

// The site options the mode writes set, as the records Fill's site-options.json holds: [ { option, records, value: { <key>: <value> } } ], one per
// option. siteOptions: modeWrites' `siteOptions`.
export function siteOptionsOf( siteOptions ) {
	const byOption = new Map();
	for ( const s of siteOptions || [] ) {
		const held = byOption.get( s.option ) || { option: s.option, records: [], value: {} };
		held.records.includes( s.record ) || held.records.push( s.record );
		held.value[ s.key ] = s.value;
		byOption.set( s.option, held );
	}
	return [ ...byOption.values() ];
}

// A device companion of a size (`sgsTermsFontSizeTablet`) is a number beside its unit setting, while part-look's resolver gives it as a
// pixel length (`13px`): the build refuses a text length in a number setting, so a `<n>px` text is the number n there.
const PX_TEXT = /^(-?\d+(?:\.\d+)?)px$/;
export const typedValue = ( value, type ) => ( 'number' === type && 'string' === typeof value && PX_TEXT.test( value ) ? Number( PX_TEXT.exec( value )[ 1 ] ) : value );

// A per-device value for a box setting the framework database holds as one box for every device (tier_shape `box_only`): the one box
// its devices share, since the build refuses `{desktop:...}` there. Devices that differ have no one box to give: { why }.
const DEVICES = [ 'desktop', 'tablet', 'mobile' ];
export function boxShaped( value, shape ) {
	const keys = value && 'object' === typeof value && ! Array.isArray( value ) ? Object.keys( value ) : [];
	if ( 'box_only' !== shape || ! keys.length || ! keys.every( ( k ) => DEVICES.includes( k ) ) ) {
		return { value };
	}
	const boxes = keys.map( ( k ) => value[ k ] );
	return boxes.every( ( b ) => json( b ) === json( boxes[ 0 ] ) ) ? { value: boxes[ 0 ] } : { why: `holds one box for every device and the draft's differ (${ json( value ) })` };
}

// The shape the framework database records for a setting of a block (block_attributes.tier_shape), or null.
export const settingShape = ( db ) => ( block, attr ) => db.prepare( 'SELECT tier_shape FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( block, attr )?.tier_shape ?? null;

// The declared type of a setting of a block (block_attributes.attr_type), or null.
export const settingType = ( db ) => ( block, attr ) => db.prepare( 'SELECT attr_type FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( block, attr )?.attr_type ?? null;

// Whether the framework database holds a setting of a block (block_attributes, FP-1): WooCommerce's own blocks carry the framework's
// extension settings (the chips' sgsChipCountPill, the cart's sgsFieldLabelPosition) that no SGS block.json lists.
export const settingDeclared = ( db ) => ( block, attr ) => !! db.prepare( 'SELECT 1 FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( block, attr );

// Whether a block draws the part of a look (`draws( look, attributes )`, look: { surface, block, part }): every block does, except where the
// surface's locator group names an owner for the part's anchor (lib/part-look-instances.mjs::ownersOfPart: the pill button's padding goes to
// the pill, never to the icon button beside it).
export function drawsLook( { db, locators = readLocators() } ) {
	const groups = new Map();
	return ( look, attrs ) => {
		const key = `${ look.surface } ${ look.block }`;
		groups.has( key ) || groups.set( key, instanceOfLocators( { locators, db } )( look.surface, look.block ) );
		const group = groups.get( key );
		const own = group ? ownersOfPart( group.spec, group.owners, look.part ) : [];
		const defaults = Object.fromEntries( ( group?.rows || [] ).filter( ( r ) => null !== r.default_value && undefined !== r.default_value ).map( ( r ) => [ r.attr_name, parsed( r.default_value ) ] ) );
		return ! own.length || own.some( ( o ) => blockDraws( attrs, group.owners[ o ], defaults ) );
	};
}
const parsed = ( s ) => {
	try {
		return JSON.parse( s );
	} catch {
		return s;
	}
};

// Runs part-look's draft read for the surfaces this Fill surface reads and writes their mode rules (modeWrites). o: { client, repo,
// entry (the surface's surfaces.json entry), nodes, flat, refOf, db (settings are checked in it; attrExists overrides), out (part-look's report folder), log, run
// (runPartLook; a stand-in in tests), locators, pairedByFill and drawnAt (modeWrites), site (the site the run is aimed at: its products and uploaded
// pictures are what a rule naming one reads; no live page of it is read) }. A read that throws, a refusal and a verify failure are notes, and nothing of that
// surface is written; the surfaces whose read threw are `unread` ([ { surface, why } ]), which Fill stops on.
export async function partLookModeWrites( o ) {
	const locators = withEachNode( o.locators ?? readLocators(), o.nodes );
	const wanted = partLookSurfacesFor( { locators, template: o.entry?.target?.template ?? null, nodes: o.nodes, surfaceKey: o.surfaceKey ?? null } );
	const empty = { writes: [], unmapped: [], notes: [], siteOptions: [], kept: [], lost: [], placed: {}, cssLooks: [], moveLooks: [], statuses: {}, layoutGaps: [], layouts: [], entrances: [], paints: [], signedIn: null, signedOut: null, unread: [], surfaces: wanted.map( ( w ) => w.surface ) };
	if ( ! wanted.length || o.entry?.noDraft ) {
		return empty;
	}
	const keys = [ ...new Set( wanted.map( ( w ) => locators.surfaces[ w.surface ].entryOf || w.surface ) ) ];
	let report;
	try {
		const run = o.run ?? ( await import( '../part-look.mjs' ) ).runPartLook;
		( { report } = await run( { readCache: o.readCache ?? null, client: o.client, repo: o.repo, inputSite: o.site ?? null, derive: true, entries: Object.fromEntries( keys.map( ( k ) => [ k, o.entry ] ) ), locators, surfaces: wanted.map( ( w ) => w.surface ), nodeParts: nodePartsOf( { wanted, locators, nodes: o.nodes } ), out: o.out, shots: false, log: o.log ?? ( () => {} ) } ) );
	} catch ( e ) {
		const surface = wanted.map( ( w ) => w.surface ).join( ', ' );
		const why = `the draft read failed, so no mode setting is written: ${ String( e.message || e ).split( '\n' )[ 0 ] }`;
		return { ...empty, notes: [ `part-look (${ surface }): ${ why }` ], unread: [ { surface, why } ] };
	}
	const refused = [ ...( report.refusals || [] ), ...( report.failures || [] ) ];
	for ( const { surface } of wanted ) {
		const { settings } = locators.surfaces[ surface ];
		settings && report.surfaces?.[ surface ] && ( report.surfaces[ surface ] = listedOnly( report.surfaces[ surface ], settings ) );
	}
	// A refused surface's read is not evidence: its rules are not written.
	const ok = wanted.filter( ( w ) => ! refused.some( ( f ) => f.startsWith( `${ w.surface }:` ) ) );
	const got = modeWrites( { results: report.surfaces, wanted: ok, nodes: o.nodes, flat: o.flat, refOf: o.refOf, attrExists: o.attrExists ?? settingDeclared( o.db ), attrType: o.attrType ?? ( o.db ? settingType( o.db ) : undefined ), attrShape: o.attrShape ?? ( o.db ? settingShape( o.db ) : undefined ), pairedByFill: o.pairedByFill, drawnAt: o.drawnAt, instanceOf: o.instanceOf ?? instanceOfLocators( { locators, db: o.db } ) } );
	// The draft boxes of a surface any page can draw (`nodeParts`: an accordion's own filter) and the text sizes its parts have no setting
	// for, with the node they were read for: lib/fill-filter-band.mjs places the filter from them.
	const placed = Object.fromEntries( ok.filter( ( w ) => undefined !== w.node && report.surfaces?.[ w.surface ]?.located ).map( ( w ) => {
		const s = report.surfaces[ w.surface ];
		return [ w.surface, { node: w.node, located: s.located, sizes: Object.fromEntries( ( s.build?.noSetting || [] ).filter( ( n ) => 'font-size' === n.property && 'rest' === ( n.state ?? 'rest' ) ).map( ( n ) => [ n.part, n.draft ] ) ) } ];
	} ) );
	// The copies of the block a read was taken for, where that is not all of them: a loop-card read, or one named node's (`only`).
	const readFor = ( w ) => o.nodes.filter( ( n ) => n.name === w.block && ( ! w.cross || loopCard( n ) ) && ( undefined === w.node || n.index === w.node ) ).map( ( n ) => n.index );
	const looksOf = ( w ) => ( report.surfaces?.[ w.surface ]?.cssLooks || [] ).map( ( l ) => ( { surface: w.surface, ...l, ...( w.cross || undefined !== w.node ? { only: readFor( w ) } : {} ) } ) );
	const cssLooks = ok.filter( ( w ) => ! w.cross ).flatMap( looksOf );
	// For Fill's motion step, a loop-card read's hover moves and their timing too: its settings are written from that read, so a move no
	// setting holds is the card's motion hover there as on the card's own page.
	const moveLooks = [ ...cssLooks, ...ok.filter( ( w ) => w.cross ).flatMap( looksOf ).filter( ( l ) => ( 'transform' === l.property && 'hover' === l.state ) || ( 'transition' === l.property && 'rest' === l.state ) ) ];
	// Why the shop read wrote or left each setting of a block (lib/fill-part-look.mjs `settings`), for the Custom CSS writer.
	const statuses = {};
	ok.filter( ( w ) => ! w.cross ).forEach( ( w ) => Object.entries( report.surfaces?.[ w.surface ]?.build?.settings || {} ).forEach( ( [ attr, s ] ) => ( ( statuses[ w.block ] ??= {} )[ attr ] ??= s.code ) ) );
	// The arrangements a block's own parts take from the draft (lib/fill-part-layout.mjs), for the same writer.
	const layouts = ok.flatMap( ( w ) => {
		const rules = ( report.surfaces?.[ w.surface ]?.partLayout?.rules || [] ).filter( ( r ) => ! w.cross || r.perCard );
		return rules.length ? [ { surface: w.surface, block: report.surfaces[ w.surface ].block, rules, ...( w.cross ? { only: readFor( w ) } : {} ) } ] : [];
	} );
	// The draft elements a block's motion parts were read from (lib/part-look-entrance.mjs), for the entrances Fill's motion step writes.
	const holds = readData( 'part-entrances.json' );
	const entrances = ok.filter( ( w ) => ! w.cross && report.surfaces?.[ w.surface ]?.entranceHomes ).map( ( w ) => ( { surface: w.surface, block: w.block, holds: holds[ w.block ], homes: report.surfaces[ w.surface ].entranceHomes } ) );
	// The paint timing each located part's draft element gives its hover and press looks, for Fill's motion step.
	// A loop-card read's paint timing is written only beside a motion layer (`movingOnly`), which would otherwise put the paint on another speed.
	const paints = ok.filter( ( w ) => report.surfaces?.[ w.surface ]?.paint ).map( ( w ) => ( { surface: w.surface, block: w.block, parts: report.surfaces[ w.surface ].paint, ...( w.cross ? { only: readFor( w ), movingOnly: true } : {} ) } ) );
	// The draft layout no setting holds, listed in the report and never written (lib/part-look-layout-gaps.mjs).
	const gapsOfLayout = ok.filter( ( w ) => ! w.cross ).flatMap( ( w ) => unownedGaps( report.surfaces?.[ w.surface ]?.layoutGaps || [], o.flat ).map( ( g ) => ( { surface: w.surface, block: w.block, ...g } ) ) );
	const layoutNotes = ok.flatMap( ( w ) => ( report.surfaces?.[ w.surface ]?.partLayout?.notes || [] ).map( ( n ) => `part-look ${ w.surface }: ${ n }` ) );
	const signedKey = Object.keys( report.surfaces || {} ).find( ( s ) => locators.surfaces[ s ]?.signedIn );
	const signedIn = report.surfaces?.[ signedKey ]?.located ?? null;
	const signedOut = report.surfaces?.[ locators.surfaces[ signedKey ]?.entryOf ]?.located ?? null;
	return { ...got, placed, cssLooks, moveLooks, statuses, layoutGaps: gapsOfLayout, layouts, entrances, paints, signedIn, signedOut, unread: report.unread.map( ( u ) => ( { surface: u.surface, why: u.why } ) ), siteOptions: got.siteOptions, notes: [ ...refused.map( ( f ) => `part-look refused ${ f }` ), ...( report.notes || [] ).map( ( n ) => `part-look ${ n }` ), ...layoutNotes, ...got.notes ], surfaces: empty.surfaces };
}

// The notes of a Fill run that say part-look's draft read failed (a surface's settings decided from no read, or none written): a run says so on
// its summary line, never only in its report.
export const partLookRefusals = ( notes = [] ) => notes.filter( ( n ) => /^part-look refused /.test( n ) || /^part-look \(.*\): the draft read failed/.test( n ) );

// The locator group and framework database rows of a surface's block, for the instance plan: the part each setting was read from and the
// owner each part belongs to (data/part-locators.json `groups`).
export function instanceOfLocators( { locators, db } ) {
	return ( surface, block ) => {
		const group = locators?.groups?.[ locators.surfaces?.[ surface ]?.group ];
		return group ? { spec: { anchors: group.anchors, parts: group.parts, probe: group.probe, probePart: group.probePart }, owners: group.owners || {}, rows: db ? db.prepare( 'SELECT * FROM block_attributes WHERE block_slug = ?' ).all( block ) : [] } : null;
	};
}

// Ends Fill when a part-look surface's draft read failed (partLookModeWrites `unread`): its settings were left undecided, so mark( why )
// puts the reason on the run and the run stops. A part the draft does not draw is a note and ends nothing.
export function stopOnUnread( { surface, unread, mark } ) {
	if ( ! unread.length ) {
		return;
	}
	const why = `${ surface }: ${ unread.map( ( u ) => `part-look ${ u.surface }: ${ u.why }` ).join( '; ' ) }`;
	mark( why );
	throw new Error( why );
}
