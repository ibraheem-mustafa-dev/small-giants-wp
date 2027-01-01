// The agreed differences (qa/divergences.json) over every look a Fill run writes, asked with the block, the part and the property
// through lib/ledger.mjs::match. A rule ruling leaves the look unwritten; a value ruling lets a write stand only while it holds the
// ruled value. Entries Fill wrote itself (breakpoint snaps) record what Fill did and rule nothing here.
import { ledgerIndex } from './apply-ledger.mjs';
import { rulingFor } from './apply-rulings.mjs';
import { fillWrote, holdsValue, match } from './ledger.mjs';
import { refOf as treeRef, walk } from './tree.mjs';
import { partSelector } from './fill-part-css.mjs';
import { LINK_STATES } from './fill-state-tokens.mjs';
import { blockClass as classOf } from '../../parity/lib/divergences.mjs';

// The states a look can have: the other keys of a look map name lists beside them (lib/fill-state-tokens.mjs::ringLook).
const INTERACTIONS = [ 'focus', 'active', ...LINK_STATES ];

const ruledOnly = ( entries ) => entries.filter( ( e ) => ! fillWrote( e ) );
// The block a ruling is about: the one it states, else the block type its node names.
const blockOf = ( e ) => e.block ?? ( e.node.includes( '/' ) ? e.node : null );

// The first ruling covering one look: { ref, block, part, properties, widths, state }.
function rulingOn( entries, { ref, block, part, properties, widths, state } ) {
	for ( const property of properties ) {
		for ( const width of widths?.length ? widths.map( Number ) : [ undefined ] ) {
			const e = match( entries, { ref, block: classOf( block ), part: part ?? '', property, state: state ?? undefined, kind: 'hover' === state ? 'hover' : 'style', width } );
			if ( e ) {
				return e;
			}
		}
	}
	return null;
}

const holds = ( e, value ) => undefined !== e.expected.value && holdsValue( e.expected.value, 'object' === typeof value && value ? Object.values( value )[ 0 ] : value );

// Takes back every write of `writes` a ruling covers: the setting returns to what it held before the run's first ruled write of it.
// The element and property of a write are the ones the framework database gives its setting, else the write's own.
// Returns { writes (those that stand), held (rows for the report) }.
export function heldWrites( { writes, flat, refOf, db, entries } ) {
	const rules = ruledOnly( entries );
	if ( ! rules.length ) {
		return { writes, held: [] };
	}
	const nodes = new Map( flat.map( ( n ) => [ refOf( n ), n ] ) );
	const settingOf = db.prepare( 'SELECT css_property, css_element FROM block_attributes WHERE block_slug = ? AND attr_name = ?' );
	const held = [];
	const taken = new Set();
	const first = new Map();
	for ( const w of writes ) {
		const row = settingOf.get( w.block, w.attr );
		const e = rulingOn( rules, { ref: w.node, block: w.block, part: row?.css_element ?? w.slot, properties: [ ...new Set( [ row?.css_property, w.prop ].filter( Boolean ) ) ], widths: w.widths, state: w.state } );
		if ( ! e || holds( e, w.after ) ) {
			continue;
		}
		taken.add( w );
		const at = `${ w.node } ${ w.attr }`;
		first.has( at ) || first.set( at, w );
		held.push( { id: e.id, node: w.node, prop: w.prop, slot: w.slot, attr: w.attr, applied: false, ruled: true } );
	}
	for ( const w of first.values() ) {
		const node = nodes.get( w.node );
		if ( ! node?.attributes ) {
			continue;
		}
		if ( null === w.before || undefined === w.before ) {
			delete node.attributes[ w.attr ];
		} else {
			node.attributes[ w.attr ] = w.before;
		}
	}
	return { writes: writes.filter( ( w ) => ! taken.has( w ) ), held };
}

// A ruled value (`apply.set`, lib/apply-rulings.mjs) is a setting of a block: it is set on every block of the finished tree the ruling
// names, never as one of the run's writes, which the same ruling takes back. Returns a `held` row of the report per setting changed.
export function ruledSettings( { tree, surface, entries } ) {
	const index = ledgerIndex( ruledOnly( entries ).filter( ( e ) => e.apply?.set ) );
	const held = [];
	index.length && walk( tree, ( node ) => {
		const ref = treeRef( node );
		const rule = rulingFor( index, { ref, surface, block: node.name, attrs: node.attributes ?? {} } );
		for ( const { attr, value, unset } of rule.writes ) {
			const ids = rule.rows.filter( ( r ) => attr in r.apply.set ).map( ( r ) => r.id );
			if ( ! ids.length ) {
				continue;
			}
			node.attributes ??= {};
			unset ? delete node.attributes[ attr ] : ( node.attributes[ attr ] = value );
			held.push( { id: ids.join( ', ' ), node: ref ?? node.name, prop: attr, attr, applied: true } );
		}
	} );
	return held;
}

// The part looks and part layouts (lib/fill-part-look-modes.mjs `cssLooks`, `layouts`) no ruling covers, before they become
// Custom CSS, where one declaration cannot be taken back.
export function unruledLooks( { looks, layouts, db, entries } ) {
	const rules = ruledOnly( entries );
	const held = [];
	const kept = looks.filter( ( l ) => {
		const e = rulingOn( rules, { block: l.block, part: l.part, properties: [ l.property ], widths: Object.keys( l.draft || {} ), state: 'rest' === l.state ? undefined : l.state } );
		e && held.push( { id: e.id, node: l.block, prop: l.property, slot: l.part, applied: false, ruled: true } );
		return ! e;
	} );
	const parts = rules.filter( ( e ) => e.part && '*' !== e.part && blockOf( e ) );
	const laid = layouts.map( ( layout ) => {
		const here = parts.filter( ( e ) => blockOf( e ) === layout.block ).map( ( e ) => ( { e, sel: partSelector( { db, block: layout.block, part: e.part } ) ?? `.${ classOf( layout.block ) }__${ e.part }` } ) );
		if ( ! here.length ) {
			return layout;
		}
		return { ...layout, rules: layout.rules.map( ( r ) => ( { ...r, css: Object.fromEntries( Object.entries( r.css ).map( ( [ width, props ] ) => [ width, Object.fromEntries( Object.entries( props ).filter( ( [ property ] ) => {
			const hit = here.find( ( x ) => r.sel.endsWith( x.sel ) && ( '*' === x.e.property || x.e.property === property ) );
			hit && held.push( { id: hit.e.id, node: layout.block, prop: property, slot: hit.e.part, applied: false, ruled: true } );
			return ! hit;
		} ) ) ] ) ) } ) ) };
	} );
	return { looks: kept, layouts: laid, held };
}

// The state looks of one element that go to the stylesheet (lib/fill-state-tokens.mjs::applyTokenLooks) without the properties a ruling
// covers: a stylesheet value reaches every block of its kind on every page, so a ruled look of one element never sets it.
// looks: { <state>: { <property>: value } } beside lists of names, kept as they are. Returns { looks, held (rows for the report) }.
export function unruledTokenLooks( { looks, from, entries } ) {
	const rules = ruledOnly( entries );
	const held = [];
	const kept = {};
	for ( const [ state, look ] of Object.entries( looks ) ) {
		if ( ! rules.length || ! INTERACTIONS.includes( state ) ) {
			kept[ state ] = look;
			continue;
		}
		const stands = Object.entries( look ).filter( ( [ property, value ] ) => {
			const e = rulingOn( rules, { ref: from.node, block: from.block, part: from.slot, properties: [ property ], state } );
			const ruled = e && ! holds( e, value );
			ruled && held.push( { node: from.node, slot: from.slot, prop: property, state, reason: `${ e.id } rules this look, so it sets no stylesheet value` } );
			return ! ruled;
		} );
		// A look with every property ruled is no look: no key of its state stays.
		( stands.length || ! Object.keys( look ).length ) && ( kept[ state ] = Object.fromEntries( stands ) );
	}
	return { looks: kept, held };
}

// The unmapped rows no ruling covers: a ruled one is not written as Custom CSS either.
export function unruledRows( { rows, entries } ) {
	const rules = ruledOnly( entries );
	const held = [];
	const kept = rows.filter( ( r ) => {
		if ( ! r.block || ! r.property ) {
			return true;
		}
		const e = rulingOn( rules, { ref: r.node, block: r.block, part: r.slot, properties: [ r.property ], state: r.state } );
		e && held.push( { id: e.id, node: r.node, prop: r.property, slot: r.slot, applied: false, ruled: true } );
		return ! e;
	} );
	return { rows: kept, held };
}

// The rulings naming a part that match nothing here, each as one line: one that names this surface needs its block on the page,
// and any whose block is on the page needs that block to have the part.
export function unmatchedRulings( { entries, nodes, surface, db } ) {
	const known = db.prepare( 'SELECT 1 FROM block_attributes WHERE block_slug = ? AND css_element = ?' );
	const draws = db.prepare( 'SELECT 1 FROM setting_placements WHERE block_slug = ? AND part LIKE ?' );
	const problems = [];
	for ( const e of ruledOnly( entries ) ) {
		if ( ! e.part || '*' === e.part ) {
			continue;
		}
		const block = blockOf( e );
		const names = e.surfaces ? e.surfaces.includes( surface ) : e.scope === surface;
		// On the page: a block of the tree, or one a block of the tree draws (it places settings on that block's classes).
		const here = nodes.some( ( n ) => n.name === block || ( block && draws.get( n.name, `${ classOf( block ) }%` ) ) );
		if ( ! block ) {
			problems.push( `${ e.id } names part "${ e.part }" and no block` );
		} else if ( names && ! here ) {
			problems.push( `${ e.id } names part "${ e.part }" of ${ block } on this surface, and no ${ block } is on it` );
		} else if ( here && ! known.get( block, e.part ) ) {
			problems.push( `${ e.id } names part "${ e.part }", which ${ block } does not have` );
		}
	}
	return problems;
}
