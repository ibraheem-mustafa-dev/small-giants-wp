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
// - A block Fill's own pairing never reads (it has no calibration file: WooCommerce's filter chips and catalog sorting, which the
//   framework extends with look settings and part-look pairs by part) takes part-look's look values too, their companions with them,
//   since part-look is the only reader of its looks. A calibrated block's looks stay Fill's own pairing's.
// - A setting of a calibrated block that its calibration has no entry for (a part the block's default look leaves undrawn until a
//   setting turns it on: a product card's brand overlay, saving badge and no-photo label) cannot be read by Fill's own pairing
//   either, so it takes part-look's look value and its companions too (`fillReadsSetting`). A setting the calibration does hold
//   stays Fill's own pairing's.
// A setting the block lacks, a value the node already holds differently, a rule part-look leaves as a gap and a surface it refuses
// are rows or notes, never written silently.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setAttr } from './tree.mjs';
import { instancePlan } from './part-look-instances.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const json = ( v ) => JSON.stringify( v ?? null );
const readData = ( name ) => JSON.parse( fs.readFileSync( path.join( HERE, '..', 'data', name ), 'utf8' ) );
export const readLocators = () => readData( 'part-locators.json' );
// Whether a Fill node is a loop card: it stands for every item of a loop (`itemTemplate`) or is one tile of a loop the skeleton placed
// tile by tile (`loopItem`, lib/skeleton-propose.mjs: the product tiles of rules.productTile).
export const loopCard = ( rec ) => !! ( rec.node?.itemTemplate || rec.node?.loopItem );

// Whether Fill's own pairing can read a setting's look from the draft: the block's calibration holds an entry for the setting (its
// slot, where Fill reads the draft element), or for the setting a companion write belongs to (`companionOf`). Settings of a part the
// default look never draws have no entry, so part-look is their only reader. cal: the block's calibration, or null.
export const fillReadsSetting = ( cal, w ) => !! cal && !! cal.settings?.[ w.companionOf ?? w.attr ];

// Whether Fill's own pairing reads a setting of `block` from the draft: a WooCommerce host block (the Cart, the Checkout, the shop's
// filter and sorting blocks) is never read by it, because the draft has no element of its own for the block or its parts (the skeleton
// stands the block in for a region, `draftStandsFor`), so part-look's draft read is the only reader of its parts' looks and the setting
// record's entry for a setting does not make Fill the reader. Every other block follows `fillReadsSetting`, unless Fill's own report
// lists the setting as unread on a node of the block (`unread`: lib/fill-unread.mjs::unreadOf rows { block, settings }): its calibration
// holds an entry, but no draftSlots finder reached the element it paints, so Fill never read it and part-look is its only reader.
export const pairedByFill = ( block, cal, w, unread = [] ) => ! /^woocommerce\//.test( block ) && fillReadsSetting( cal, w ) && ! unread.some( ( u ) => u.block === block && ( u.settings || [] ).includes( w.companionOf ?? w.attr ) );

// The settings the mode rules of a block decide (data/part-look-modes.json): only their gaps are this writer's rows.
export const ruleSettingsOf = ( modes, block ) => new Set( ( modes?.blocks?.[ block ]?.rules || [] ).map( ( r ) => r.setting ) );

// The part-look surfaces a Fill surface reads: [ { surface, block, cross } ] (`cross`: the rules apply to the block's loop cards only: a
// block whose own page is another template, or a surface whose locator says `loopCards`, the related row's cards on the product page,
// so a lone card there takes no rule read from the row). nodes: lib/fill-skeleton.mjs::skeletonNodes; template: the surface's target template; surfaceKey:
// its surfaces.json key.
export function partLookSurfacesFor( { locators, template, nodes, surfaceKey = null } ) {
	const out = [];
	for ( const [ surface, loc ] of Object.entries( locators?.surfaces || {} ) ) {
		const of = loc.block ? nodes.filter( ( r ) => r.name === loc.block ) : [];
		if ( ! of.length ) {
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

// What part-look found and no setting holds, as the unmapped rows Fill reports (and the run ledger and the sweep count): a look the draft's
// element carries and no setting of its part holds, a located part whose settings no draft element pairs, and a part with no locator. They
// sit on the first node of the block: the gap is the surface's, not one node's.
const GAP_REASONS = { 'no-setting': 'a look the draft element carries and no setting of its part holds', unpaired: 'a locator, no draft element', 'no-locator': 'no locator for the part, so the draft was not read for it' };
export function gapRows( { surface, block, build, ref } ) {
	const widest = ( draft ) => ( draft ? draft[ 1440 ] ?? Object.values( draft ).find( ( v ) => undefined !== v && null !== v ) ?? null : null );
	const part = ( kind, p, property, value, extra = '' ) => ( { node: ref, block, slot: p ?? '', property, value: json( value ), state: null, reason: `part-look ${ surface }: ${ GAP_REASONS[ kind ] }${ extra }` } );
	return [
		...( build?.noSetting || [] ).map( ( n ) => part( 'no-setting', n.part, n.property, widest( n.draft ) ) ),
		...( build?.unpaired || [] ).map( ( u ) => part( 'unpaired', u.part, '(part)', null, ` (${ u.settings } settings)` ) ),
		...( build?.noLocator || [] ).map( ( u ) => part( 'no-locator', u.part, '(part)', null, ` (${ u.settings } settings)` ) ),
	];
}

// The mode writes of part-look's surfaces onto the tree. results: runPartLook's report surfaces ({ [surface]: { block, build } });
// wanted: partLookSurfacesFor's list; pairedByFill( block, write ): whether Fill's own pairing reads the write's setting (default:
// every setting, so only the mode rules are written); instanceOf( surface, block ): { spec, owners, rows } of the surface's locator group,
// so a setting read from a part only some of several nodes of the block draw goes to those nodes (lib/part-look-instances.mjs::instancePlan).
// Writes into the tree; returns { writes, unmapped, notes }.
export function modeWrites( { results, wanted, nodes, flat, refOf, attrExists, attrType = () => null, pairedByFill = () => true, instanceOf = () => null, modes = readData( 'part-look-modes.json' ) } ) {
	const out = { writes: [], unmapped: [], notes: [], siteOptions: [] };
	for ( const { surface, block, cross } of wanted ) {
		const r = results?.[ surface ];
		if ( ! r?.build ) {
			continue;
		}
		const recs = nodes.filter( ( n ) => n.name === block && ( ! cross || loopCard( n ) ) );
		// A mode rule that names a `siteOption` sets one key of a site-wide option, not a setting of the block (the order number
		// prefix is one for the whole site): it goes to the site options Fill writes (siteOptionsOf), once, and to no node.
		for ( const w of ( r.build.writes || [] ).filter( ( x ) => x.mode && x.siteOption ) ) {
			recs.length && out.siteOptions.push( { option: w.siteOption.option, key: w.siteOption.key, value: w.value, record: `part-look ${ surface }: ${ w.evidence || w.attr }` } );
		}
		// The rules' values, and the look values of a setting Fill's own pairing never reads (a block with no calibration, or a setting
		// its calibration holds no entry for); a calibrated setting's look is Fill's own pairing's, and a built-in button preset is
		// lib/fill-preset.mjs's.
		const decided = ( r.build.writes || [] ).filter( ( w ) => ! w.preset && ! w.siteOption && ( w.mode || ! pairedByFill( block, w ) ) );
		const group = recs.length > 1 ? instanceOf( surface, block ) : null;
		const plan = group ? instancePlan( { blocks: recs.map( ( rec ) => flat[ rec.index ].attributes || {} ), spec: group.spec, owners: group.owners, writes: decided, rows: group.rows } ) : null;
		! cross && recs.length && out.unmapped.push( ...gapRows( { surface, block, build: r.build, ref: refOf( flat[ recs[ 0 ].index ] ) } ) );
		for ( const [ i, rec ] of recs.entries() ) {
			const node = flat[ rec.index ];
			const ref = refOf( node );
			for ( const w of decided ) {
				const row = { node: ref, block, slot: w.mode ? '' : w.part || '', property: w.property || '(mode)', value: json( w.value ), state: null };
				const what = w.mode ? ( w.evidence || 'mode rule' ) : `the draft's ${ w.part } ${ w.property }`;
				// A write to one key of an object setting (`strings.orders`, the account's tab words) is that key of the setting, merged
				// into what the node holds of it (part-look.mjs::mergeKeyWrites does the same for a site write).
				const dot = w.attr.indexOf( '.' );
				const top = dot < 0 ? w.attr : w.attr.slice( 0, dot );
				const key = dot < 0 ? null : w.attr.slice( dot + 1 );
				if ( plan && ! plan.takes( top, i ) ) {
					continue;
				}
				if ( ! attrExists( block, top ) ) {
					out.unmapped.push( { ...row, reason: `part-look ${ surface }: ${ block } has no ${ top } setting (${ what })` } );
					continue;
				}
				const whole = node.attributes?.[ top ];
				if ( null !== key && undefined !== whole && ( null === whole || 'object' !== typeof whole || Array.isArray( whole ) ) ) {
					out.unmapped.push( { ...row, reason: `conflict: ${ top } holds ${ json( whole ) }, not an object to set ${ key } in; part-look ${ surface } reads ${ json( w.value ) }` } );
					continue;
				}
				const held = null === key ? whole : whole?.[ key ];
				if ( undefined !== held && json( held ) !== json( w.value ) ) {
					out.unmapped.push( { ...row, reason: `conflict: ${ w.attr } already holds ${ json( held ) }; part-look ${ surface } reads ${ json( w.value ) } (${ what })` } );
					continue;
				}
				if ( undefined !== held ) {
					continue;
				}
				const value = typedValue( w.value, null === key ? attrType( block, top ) : null );
				const { before, after } = setAttr( node, { attr: top, value: null === key ? value : { ...( whole || {} ), [ key ]: value }, merge: 'replace' } );
				out.writes.push( { node: ref, index: rec.index, block, slot: row.slot, prop: row.property, attr: top, ...( null === key ? {} : { key } ), before, after, widths: w.mode ? [] : Object.keys( w.draft || {} ).map( Number ), how: w.mode ? 'part-look-mode' : 'part-look-look', note: `part-look ${ surface }${ cross ? ' (read on this page\'s loop cards)' : '' }: ${ what }` } );
			}
			for ( const g of ( r.build.gaps || [] ).filter( ( x ) => ruleSettingsOf( modes, block ).has( x.setting ) ) ) {
				out.unmapped.push( { node: ref, block, slot: '', property: `(mode) ${ g.setting }`, value: json( g.evidence ?? null ), state: null, reason: `part-look ${ surface }: ${ g.what }` } );
			}
		}
	}
	return out;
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

// The declared type of a setting of a block (block_attributes.attr_type), or null.
export const settingType = ( db ) => ( block, attr ) => db.prepare( 'SELECT attr_type FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( block, attr )?.attr_type ?? null;

// Whether the framework database holds a setting of a block (block_attributes, FP-1): WooCommerce's own blocks carry the framework's
// extension settings (the chips' sgsChipCountPill, the cart's sgsFieldLabelPosition) that no SGS block.json lists.
export const settingDeclared = ( db ) => ( block, attr ) => !! db.prepare( 'SELECT 1 FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( block, attr );

// Runs part-look's draft read for the surfaces this Fill surface reads and writes their mode rules (modeWrites). o: { client, repo,
// entry (the surface's surfaces.json entry), nodes, flat, refOf, db (settings are checked in it; attrExists overrides), out (part-look's report folder), log, run
// (runPartLook; a stand-in in tests), locators, pairedByFill (modeWrites) }. A read that throws, a refusal and a verify failure are notes, and nothing of that
// surface is written.
export async function partLookModeWrites( o ) {
	const wanted = partLookSurfacesFor( { locators: o.locators ?? readLocators(), template: o.entry?.target?.template ?? null, nodes: o.nodes, surfaceKey: o.surfaceKey ?? null } );
	const empty = { writes: [], unmapped: [], notes: [], siteOptions: [], surfaces: wanted.map( ( w ) => w.surface ) };
	if ( ! wanted.length || o.entry?.noDraft ) {
		return empty;
	}
	const locators = o.locators ?? readLocators();
	const keys = [ ...new Set( wanted.map( ( w ) => locators.surfaces[ w.surface ].entryOf || w.surface ) ) ];
	let report;
	try {
		const run = o.run ?? ( await import( '../part-look.mjs' ) ).runPartLook;
		( { report } = await run( { client: o.client, repo: o.repo, derive: true, entries: Object.fromEntries( keys.map( ( k ) => [ k, o.entry ] ) ), surfaces: wanted.map( ( w ) => w.surface ), out: o.out, shots: false, log: o.log ?? ( () => {} ) } ) );
	} catch ( e ) {
		return { ...empty, notes: [ `part-look (${ wanted.map( ( w ) => w.surface ).join( ', ' ) }): the draft read failed, so no mode setting is written: ${ String( e.message || e ).split( '\n' )[ 0 ] }` ] };
	}
	const refused = [ ...( report.refusals || [] ), ...( report.failures || [] ) ];
	// A refused surface's read is not evidence: its rules are not written.
	const ok = wanted.filter( ( w ) => ! refused.some( ( f ) => f.startsWith( `${ w.surface }:` ) ) );
	const got = modeWrites( { results: report.surfaces, wanted: ok, nodes: o.nodes, flat: o.flat, refOf: o.refOf, attrExists: o.attrExists ?? settingDeclared( o.db ), attrType: o.attrType ?? ( o.db ? settingType( o.db ) : undefined ), pairedByFill: o.pairedByFill, instanceOf: o.instanceOf ?? instanceOfLocators( { locators, db: o.db } ) } );
	return { ...got, siteOptions: got.siteOptions, notes: [ ...refused.map( ( f ) => `part-look refused ${ f }` ), ...( report.notes || [] ).map( ( n ) => `part-look ${ n }` ), ...got.notes ], surfaces: empty.surfaces };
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
