// Data branches of a draft surface (Spec 48 §3.4 step 1, FR-48-96), the companion of lib/skeleton-reveal.mjs. The inventory
// reads a draft in its opening state, and the reveal reader opens what a click or a state key shows. A branch (`sc-if`) whose
// test the logic derives from data (a store, a fixture object, a global, or the order a one-file draft's order action keeps in its
// state; never other `this.state` or `this.props`) is shown only for
// some data, such as an order confirmation's gift note or its signed-in link: no click and no state key reaches it, so its
// elements never reach the skeleton. This finds those branches and reads the page again with each one shown.
//
// Which surfaces: only a page surface whose template opts in through the pieces map (data/template-pieces.json
// `dataBranches: true`, inventoryBranches), because a state a working block draws itself (a signed-in account, an empty
// basket, a product type) read into the skeleton would build the static imitation the working block replaces. Which
// branches: every `sc-if` of the surface's component inside the surface's root whose test is a renderVals key (or its
// negation) that is falsy at every width at rest (the fact record's sample of the test) and whose value in renderVals (a
// renderVals that spreads other objects: the logic's value of that name) reads no state, no props and no method of the
// component (its AST, lib/intake-ast.mjs), apart from state keys that hold the order: the keys the draft's order action writes
// and nothing else fills (lib/template-piece-order-read.mjs::orderStateOf, found from a reference the surface writes as fixed
// words, F-13), such as a `lastOrder` key. A test shown at rest, a width condition, a
// state value and a loop item's field are left as they are (the reveal and width reads cover them); a test of one field of a
// data value (`gift.on`) is not forced and is a note. Sibling branches that are each other's opposite need no pairing: the one
// hidden at rest is read, the one shown at rest is in the opening read.
//
// The seam: the runtime renders every template value from `{ ...props, ...logic.renderVals() }`, and an `sc-if` reads its test
// from those values. The read wraps the mounted component's own `logic.renderVals` so the test's key returns the value that
// shows the branch, and asks the runtime to render again through the logic's own setState; nothing of the draft's data source
// is replaced, so it works for any draft whatever feeds its data. A text value inside the branch that is empty at rest is given
// its key's name, so the element renders with words and is not taken for an empty, never-shown element.
//
// Bounds: one read per branch hidden at rest at each inventory width, as the reveal reader reads a state. A data branch nested directly inside it is forced in the same read (one level);
// a data branch nested deeper is not forced and is named in a note. A branch's opposite (`noNote` beside `hasNote`) is not
// touched: it keeps its resting value, so its elements stay as the opening read has them. Only elements the opening read does
// not hold are kept from a forced read, each marked `branch: { component, hosts, keys }` (the component, the page's hosts of
// it and the values that show it; lib/fill-data-branches.mjs forces the same for Fill's read) and placed in the
// opening records at its document position: before its first later sibling in the template (same host, higher template
// number or copy), else after the last element under its parent.
import fs from 'fs';
import path from 'path';
import { loadDraft, resolveName } from './intake-ast.mjs';
import { forceRenderVals } from './intake-state.mjs';
import { stateKeysOf } from './read-logic-conditions.mjs';
import { parseInstanceKey, templateKey } from './fact-key.mjs';
import { factsFile, loadFacts } from './fact-record.mjs';
import { SERVED_ROOT } from './key-space.mjs';
import { loadPieces, readsDataBranches } from './template-pieces.mjs';
import { LAYOUT_KINDS, signInBranches } from './skeleton-sign-in.mjs';
import { orderStateOf, originsOf, referencesIn, statePathOf, topValues } from './template-piece-order-read.mjs';
import { settleAnimations } from '../../parity/lib/devtools.mjs';
import { tplKeyOf } from '../../parity/lib/collect.mjs';
import { basketControlsInPage, BASKET_CONTROL, drawnByBasket, fillBasket } from './ledger-cart.mjs';

export { forceRenderVals };

const DEPTH = 8;
const SKIP = new Set( [ 'loc', 'start', 'end', 'extra', 'leadingComments', 'trailingComments', 'innerComments', 'range' ] );
const KEY = /^[A-Za-z_$][\w$]*$/;
const strip = ( v ) => String( v ?? '' ).replace( /^\s*\{\{\s*|\s*\}\}\s*$/g, '' ).trim();
const falsy = ( x ) => [ 'undefined', 'null' ].includes( x.t ) || ( 'boolean' === x.t && ! x.v ) || ( 'number' === x.t && 0 === x.v ) || ( 'string' === x.t && '' === x.v );


// Whether a value reads the component's state, props or one of its methods, through the variables it uses. `orderKeys`: state
// keys that hold the draft's order (lib/template-piece-order-read.mjs::orderStateOf); a read of the state under one of them is
// the order's data, not the component's.
export function readsComponent( L, node, orderKeys = null ) {
	const seen = new Set();
	const visit = ( n, depth ) => {
		if ( ! n || depth > DEPTH || seen.has( n ) ) {
			return false;
		}
		seen.add( n );
		if ( 'ThisExpression' === n.type ) {
			return true;
		}
		if ( orderKeys?.size && 'MemberExpression' === n.type ) {
			const from = originsOf( L, n );
			if ( from.length && from.every( ( o ) => orderKeys.has( statePathOf( o )?.[ 0 ] ) ) ) {
				return false;
			}
		}
		if ( 'Identifier' === n.type ) {
			const r = resolveName( L, n );
			return 'var' === r?.kind && r.init ? visit( r.init, depth + 1 ) : false;
		}
		for ( const k of Object.keys( n ) ) {
			if ( SKIP.has( k ) ) {
				continue;
			}
			const v = n[ k ];
			for ( const c of Array.isArray( v ) ? v : [ v ] ) {
				// A property name is no read of a variable (`o.gift` reads `o`, not a variable `gift`).
				if ( c && 'string' === typeof c.type && ! ( 'property' === k && 'MemberExpression' === n.type && ! n.computed ) && ! ( 'key' === k && 'ObjectProperty' === n.type && ! n.computed ) && visit( c, depth ) ) {
					return true;
				}
			}
		}
		return false;
	};
	return visit( node, 0 );
}

// The data branches of a surface: { branches: [ { component, el, test, keys, nested } ], notes }. `record` is the fact record,
// `draft` the component's draft file (loadDraft), `component` the component the surface renders, `within` the template key of
// the surface's root element (null: the whole component). `only( name )`: the tests to force are those of these names, whatever they
// read (lib/skeleton-sign-in.mjs::signInBranches).
export function dataBranches( { record, draft, component, within = null, only = null } ) {
	const notes = [];
	const L = draft?.idx;
	if ( ! L ) {
		return { branches: [], notes: [ `${ component }: the draft's logic cannot be read, so no data branch is forced` ] };
	}
	const stateKeys = new Set( stateKeysOf( L ) );
	const els = Object.entries( record?.elements || {} ).filter( ( [ k, e ] ) => k.startsWith( `${ component }/` ) && ( ! within || k === within || ( e.template?.parentChain || [] ).includes( within ) ) ).map( ( [ key, e ] ) => ( { key, ...e } ) );
	// The state a one-file draft's order action keeps the order in (only it sets those keys): a branch testing it is shown by the
	// order's data, as a branch testing a store or a fixture is, so it is forced too (F-13).
	const orderKeys = orderStateOf( L, referencesIn( els ) )?.keys ?? null;
	const tests = new Map();
	// Each hidden data branch: the key and value that show it, or a note naming why it is not forced.
	for ( const e of els.filter( ( x ) => 'sc-if' === x.template?.tag ) ) {
		const raw = strip( e.template.own?.value );
		const hole = ( e.template.holes || [] ).find( ( h ) => 'attr:value' === String( h.where ).split( '#' )[ 0 ] );
		const vs = Object.values( e.logic?.holes?.[ hole?.id ] || {} ).flatMap( ( w ) => w?.v || [] );
		if ( ! vs.length || ! vs.every( falsy ) || e.logic?.width ) {
			continue;
		}
		const negated = raw.startsWith( '!' );
		const key = raw.replace( /^!\s*/, '' );
		// The value the test starts from: a loop item's field is per item (no renderVals key), a state value is the reveal
		// reader's; only a test whose renderVals value reads data is forced.
		const top = key.split( '.' )[ 0 ];
		const loopVar = ( e.template.membership?.scFor || [] ).some( ( f ) => f.as === top );
		// A state key is never looked up by its name elsewhere in the logic (its starting value is no renderVals value).
		const values = KEY.test( top ) && ! loopVar ? topValues( L, top, ! stateKeys.has( top ) ) : [];
		if ( only ? loopVar || ! only( top ) : ! values.length || values.some( ( v ) => readsComponent( L, v, orderKeys ) ) ) {
			continue;
		}
		if ( ! KEY.test( key ) ) {
			notes.push( `${ e.key } ({{ ${ raw } }}) is hidden at rest and tests a field of the data value ${ top }: only a whole value is forced, so it is not read` );
			continue;
		}
		tests.set( e.key, { key, value: ! negated } );
	}
	// A text value inside a branch that is empty at rest: its key gets its own name for the forced read.
	const samplesIn = ( branchKey ) => Object.fromEntries( els.filter( ( x ) => ( x.template?.membership?.scIf || [] ).some( ( s ) => s.key === branchKey ) ).flatMap( ( x ) => ( x.template.holes || [] ).filter( ( h ) => 'text' === String( h.where ).split( '#' )[ 0 ] && KEY.test( h.expr ) && ! stateKeys.has( h.expr ) ).filter( ( h ) => Object.values( x.logic?.holes?.[ h.id ] || {} ).flatMap( ( w ) => w?.v || [] ).every( falsy ) ).map( ( h ) => [ h.expr, h.expr ] ) ) );
	const outer = ( k ) => ( record.elements[ k ]?.template?.membership?.scIf || [] ).map( ( s ) => s.key ).filter( ( b ) => tests.has( b ) );
	const branches = [];
	for ( const [ el, t ] of tests ) {
		const up = outer( el );
		if ( up.length ) {
			if ( up.length > 1 ) {
				notes.push( `${ el } ({{ ${ t.key } }}) sits ${ up.length } data branches deep (${ up.join( ', ' ) }): only one level is forced, so it is not read` );
			}
			continue;
		}
		const nested = [ ...tests ].filter( ( [ k ] ) => 1 === outer( k ).length && outer( k )[ 0 ] === el );
		const keys = { ...samplesIn( el ), ...Object.fromEntries( nested.flatMap( ( [ k ] ) => Object.entries( samplesIn( k ) ) ) ), [ t.key ]: t.value, ...Object.fromEntries( nested.map( ( [ , n ] ) => [ n.key, n.value ] ) ) };
		branches.push( { component, el, test: t.key, keys, nested: nested.map( ( [ k ] ) => k ) } );
	}
	return { branches, notes };
}

const CONTROL_TAG = /^(button|input|select|textarea)$/;

// The data branches of a product page that can be a record's own content (Spec 48 FR-48-116): those that hold no control, since
// a control (the option buttons, the quantity buttons) is the working block's to draw. Each carries `tpls`, the template keys
// inside it, and `lists`, the names of the lists it repeats. Which products draw each is read from the products' own pages
// (lib/skeleton-product-texts.mjs). `component`: the product page's draft file without `.dc.html`.
export function recordBranchCandidates( { repo, client, component } ) {
	const folder = path.join( repo, 'sites', client, 'handoff' );
	if ( ! component || ! fs.existsSync( path.join( folder, `${ component }.dc.html` ) ) || ! fs.existsSync( factsFile( repo, client ) ) ) {
		return [];
	}
	const record = loadFacts( client, { repo } );
	const { branches } = dataBranches( { record, draft: loadDraft( folder, `${ component }.dc.html` ), component } );
	return branches.flatMap( ( b ) => {
		const inside = Object.entries( record.elements || {} ).filter( ( [ , e ] ) => ( e.template?.membership?.scIf || [] ).some( ( s ) => s.key === b.el ) );
		if ( inside.some( ( [ , e ] ) => CONTROL_TAG.test( e.template.tag ) || ( e.template.holes || [] ).some( ( h ) => /^attr:on[A-Z]/.test( h.where ) ) ) ) {
			return [];
		}
		const lists = inside.filter( ( [ , e ] ) => 'sc-for' === e.template.tag ).map( ( [ , e ] ) => strip( e.template.own?.list ) ).filter( ( k ) => KEY.test( k ) );
		return [ { ...b, tpls: inside.map( ( [ k ] ) => k ), lists } ];
	} );
}

// The data branches of one surface from its files: the client's fact record and the component's draft in the handoff folder.
// `rootTpl`: the surface root's template number (the intake skeleton's `root.tpl`), so a branch outside the surface is not read.
export function surfaceDataBranches( { repo, client, component, rootTpl = null } ) {
	const folder = path.join( repo, 'sites', client, 'handoff' );
	if ( ! component || ! fs.existsSync( path.join( folder, `${ component }.dc.html` ) ) ) {
		return { branches: [], notes: [ `no draft file for ${ component ?? 'the surface' }, so no data branch is forced` ] };
	}
	const record = loadFacts( client, { repo } );
	return dataBranches( { record, draft: loadDraft( folder, `${ component }.dc.html` ), component, within: null == rootTpl ? null : templateKey( { dc: component, tpl: String( rootTpl ) } ) } );
}

// The document order of two sibling records: by template number, then copy, when both are elements of the same host; null
// when they cannot be compared (another host's element).
function before( a, b ) {
	const x = parseInstanceKey( a.key );
	const y = parseInstanceKey( b.key );
	if ( ! x || ! y || x.chain.join( '>' ) !== y.chain.join( '>' ) ) {
		return null;
	}
	return x.tpl < y.tpl || ( x.tpl === y.tpl && x.copy < y.copy );
}

// The opening records with each read's new records put in at their document position (see the header). reads: [ { branch:
// { component, keys }, records } ], each read's records in its own document order. A record whose key the opening records or
// an earlier read already hold is the same element and is not added again.
export function mergeDataReads( base, reads ) {
	const out = [ ...base ];
	const have = new Set( base.filter( ( r ) => ! r.reveal ).map( ( r ) => r.key ) );
	for ( const { branch, records } of reads ) {
		const fresh = records.filter( ( r ) => ! have.has( r.key ) );
		const freshKeys = new Set( fresh.map( ( r ) => r.key ) );
		for ( const root of fresh.filter( ( r ) => ! freshKeys.has( r.parentKey ) ) ) {
			// The root and the new records under it, in the read's order.
			const under = new Set( [ root.key ] );
			const group = fresh.filter( ( r ) => ( r === root || under.has( r.parentKey ) ) && under.add( r.key ) ).map( ( r ) => ( { ...r, branch } ) );
			const parentAt = out.findIndex( ( r ) => r.key === root.parentKey );
			const next = out.findIndex( ( r, i ) => i > parentAt && r.parentKey === root.parentKey && ! r.reveal && true === before( root, r ) );
			let at = next;
			if ( at < 0 ) {
				// After the last record under the parent (or at the end when the parent is not in the read).
				const inside = new Set( [ root.parentKey ] );
				at = parentAt < 0 ? out.length : parentAt + 1;
				while ( at < out.length && inside.has( out[ at ].parentKey ) ) {
					inside.add( out[ at ].key );
					at++;
				}
			}
			out.splice( at, 0, ...group );
			group.forEach( ( r ) => have.add( r.key ) );
		}
	}
	return out;
}

// One read per data branch at the page's current width: force it, settle, read, restore, settle. `read()` returns the records
// of the surface's root as the opening read does; `hosts` maps a component to the host names it renders as on this page (the
// served root is `Root`). Returns the opening records with each branch's new elements in place.
export async function readDataBranches( { page, branches, read, base, settle = () => settleAnimations( page, { floor: 500, cap: 3000 } ), hosts = ( c ) => [ c ], log = () => {} } ) {
	const reads = [];
	for ( const b of branches ) {
		const names = b.hosts ?? hosts( b.component );
		if ( ! await page.evaluate( forceRenderVals, { hosts: names, patch: b.keys } ) ) {
			log( `data branch ${ b.el } ({{ ${ b.test } }}): ${ b.component } is not mounted` );
			continue;
		}
		try {
			await settle();
			reads.push( { branch: { component: b.component, hosts: names, keys: b.keys, ...( b.record ? { record: b.record } : {} ) }, records: await read() } );
		} finally {
			// A read or settle that throws still puts the page's renderVals back, so the caller's page is never left forced.
			await page.evaluate( forceRenderVals, { hosts: names, patch: null } );
		}
		await settle();
	}
	return mergeDataReads( base, reads );
}

// What the inventory reader forces for one manifest surface: { list (dataBranches), hosts, notes }. Only a page surface whose
// template (surfaces.json `target.template`) opts in through the pieces map (`data`, data/template-pieces.json) forces
// anything. The surface's component is its draft file (surfaces.json `draftIndex`), served as the runtime's root host; its
// root is the intake skeleton's root element (intake.json `skeletons[intakeSurface].root.tpl`). A surface with no intake
// skeleton or no draft file forces nothing. `branchesOf` finds the branches (surfaceDataBranches; tests plant one).
// A part every page carries (header, footer, drawer) forces the signed-in branches of the draft's components instead
// (lib/skeleton-sign-in.mjs::signInBranches), so its skeleton holds both sides of sign-in.
export function inventoryBranches( { repo, client, surface, data = loadPieces(), branchesOf = surfaceDataBranches } ) {
	const read = ( file ) => ( fs.existsSync( file ) ? JSON.parse( fs.readFileSync( file, 'utf8' ) ) : null );
	const entry = read( path.join( repo, 'sites', client, 'build', 'surfaces.json' ) )?.[ surface ];
	const skel = entry?.intakeSurface ? read( path.join( repo, 'sites', client, 'build', 'intake', 'intake.json' ) )?.skeletons?.[ entry.intakeSurface ] : null;
	const component = entry?.draftIndex ? path.basename( entry.draftIndex ).replace( /\.dc\.html$/i, '' ) : null;
	if ( skel && component && LAYOUT_KINDS.includes( skel.kind ) ) {
		const folder = path.join( repo, 'sites', client, 'handoff' );
		const list = fs.existsSync( folder ) ? signInBranches( { folder, record: loadFacts( client, { repo } ), find: dataBranches } ) : [];
		return { list, hosts: ( c ) => ( list.length && c === component ? [ c, SERVED_ROOT ] : [ c ] ), notes: [] };
	}
	if ( ! skel || ! component || 'page' !== skel.kind || ! readsDataBranches( entry?.target?.template, data ) ) {
		return { list: [], hosts: ( c ) => [ c ], notes: skel && component ? [] : [ `${ surface }: no intake skeleton or draft file, so no data branch is forced` ] };
	}
	const { branches, notes } = branchesOf( { repo, client, component, rootTpl: skel.root?.tpl ?? null } );
	return { list: branches, hosts: ( c ) => ( c === component ? [ c, SERVED_ROOT ] : [ c ] ), notes };
}

// The inventory reader's step at one width (lib/skeleton-inventory.mjs): with `branches` ({ list, hosts }, inventoryBranches)
// it reads each data branch with `collect( ...args )`, the reader's own in-page collector, and puts the new elements into
// `res.records`. Nothing happens without branches.
export async function addDataBranches( { page, res, collect, args, branches, w, log = () => {}, settle = undefined } ) {
	if ( ! branches?.list?.length ) {
		return;
	}
	const read = async () => {
		const r = await page.evaluate( collect, args );
		if ( r.error ) {
			throw new Error( `${ r.error } in a data branch at ${ w }px` );
		}
		return r.records;
	};
	const before = res.records.length;
	res.records = await readDataBranches( { page, branches: branches.list, hosts: branches.hosts, read, base: res.records, log, ...( settle ? { settle } : {} ) } );
	log( `inventory ${ w }px data branches: ${ branches.list.length } read, ${ res.records.length - before } elements added` );
}

// The filled basket beside the forced branches: a surface that holds a basket control (a header, a bar, a menu) is read
// again once the basket holds an item, and what the control draws only then (lib/ledger-cart.mjs::drawnByBasket) joins the
// records, each marked `branch: { basket: 'filled' }` (lib/fill-data-branches.mjs fills the basket for Fill's read). No
// shop, key or name is assumed: the control and the add control are found by their names, and a press that changes nothing
// leaves the surface read with an empty basket, which the log says. `filled`: the basket already holds the item (a page
// read at a second width). read(): the reader's records now. Returns { records, holds, filled }.
export async function addFilledBasket( { page, records, root, read, w, filled = false, beforePress = async () => {}, log = () => {}, settle = () => settleAnimations( page, { floor: 700, cap: 3000 } ) } ) {
	const control = await page.evaluate( basketControlsInPage, [ root, BASKET_CONTROL, tplKeyOf.toString() ] );
	if ( ! control ) {
		return { records, holds: false, filled };
	}
	let keys = control.keys;
	if ( ! filled ) {
		await beforePress();
		const got = await fillBasket( page, { root, settle, keyOf: tplKeyOf.toString() } );
		if ( ! got.filled ) {
			log( `inventory ${ w }px: the surface holds a basket control and no add control on this page changes it (${ got.tried?.join( ', ' ) || 'none found' }), so it is read with an empty basket only` );
			return { records, holds: true, filled: false };
		}
		keys = got.keys;
	}
	const drawn = drawnByBasket( records, await read(), keys );
	drawn.length && log( `inventory ${ w }px filled basket: ${ drawn.length } elements added` );
	return { records: drawn.length ? mergeDataReads( records, [ { branch: { basket: 'filled' }, records: drawn } ] ) : records, holds: true, filled: true };
}
