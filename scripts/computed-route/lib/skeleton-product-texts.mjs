// The product page's texts at every catalogue product (Spec 48 FR-48-116). The inventory reads the draft showing one product, so a
// text a draft builds from the product's record is that one product's. This reads the page again with each catalogue product chosen
// (the state key its id lookup compares with, catalogue.json `source.stateKey`) in the opening state and in each state a tab or
// other control reveals, and lib/catalogue-texts.mjs::classifyTexts sorts what differs. A draft whose lookup reads the page address
// instead (`?id=<draftId>`, the parameter the handoff record's route names) is opened once per product at that address. A branch
// (`sc-if`) without controls that the opening product does not draw and others do (lib/skeleton-data-branches.mjs) is those
// products' own content: its words go on the product, and `branches` lists which products draw it. The rows go into the inventory as
// `productTexts` for the product-text piece (lib/template-piece-product-text.mjs) and into catalogue.json's `texts` for the site build.
// A product with options is also read at each of its variations (lib/catalogue-choices.mjs), each product otherwise at its defaults.
// The reads run side by side on further pages of the draft, as many as the machine has room for (parity/lib/page-pool.mjs). Each
// read sets every key set before it in reading order, so it shows what one page reading them in turn would show.
import { setDraftState, snapshotDraftState, restoreDraftState, readDraftState, renderValsOf } from './intake-state.mjs';
import { recordBranchCandidates } from './skeleton-data-branches.mjs';
import { SERVED_ROOT } from './key-space.mjs';
import { settleAnimations } from '../../parity/lib/devtools.mjs';
import fs from 'node:fs';
import { classifyTexts, withTexts } from './catalogue-texts.mjs';
import { choiceAxes, defaultKeys, variationChoices } from './catalogue-choices.mjs';
import { catalogueFile, loadCatalogue } from './catalogue-read.mjs';
import { catalogueProblems } from './intake-catalogue-run.mjs';
import { handoffRecords, mountedComponents } from './skeleton-reveal.mjs';
import { inPool, pagePool } from '../../parity/lib/page-pool.mjs';

const SLOT = 'product-texts';

// The state value for a draft id: the id's own text when the key holds text now, else a number where the id reads as one (a lookup that
// compares with ===; a key that is null until a product is picked holds the records' own type, which a numeric id is).
export const asState = ( id, current ) => ( 'string' !== typeof current && Number.isFinite( Number( id ) ) && '' !== String( id ).trim() ? Number( id ) : id );

// The states to read: the opening one and each tab or panel state of the component (not a state inside another, not one that sets the
// product key). Returns [ { keys } ] with the opening state first.
export function stateSet( states, component, stateKey ) {
	const own = ( states || [] ).filter( ( s ) => 'nested' !== s.source && s.component === component && ! ( stateKey in ( s.keys || {} ) ) );
	const seen = new Set();
	return [ { keys: {} }, ...own.map( ( s ) => ( { keys: s.keys } ) ) ].filter( ( s ) => ! seen.has( JSON.stringify( s.keys ) ) && seen.add( JSON.stringify( s.keys ) ) );
}

// The address parameter that picks the product on the draft's product page: the one a handoff record's route for that page sets to a
// catalogue draft id (`Product.dc.html?id=<draftId>`), or null.
export function addressKeyOf( records, productPage, ids ) {
	for ( const r of records || [] ) {
		const [ file, query ] = String( r.route || '' ).split( '?' );
		const hit = file === productPage && query ? [ ...new URLSearchParams( query ) ].find( ( [ , value ] ) => ids.includes( value ) ) : null;
		if ( hit ) {
			return hit[ 0 ];
		}
	}
	return null;
}

// Reads the page at each product, and each of its variations, in each state. `read` returns the inventory records of the page as it is now.
// `more`, when given, opens one more page of the draft prepared as `page` was (with `address`, at that parameter: `more( { [ address ]: id } )`)
// and resolves { page, read }; without it `page` reads alone, which only a state key allows. Returns
// { stateKey, component, ids, rows, branches? } (rows: lib/catalogue-texts.mjs::classifyTexts; branches: the record branches some
// product draws, each with the values that show it at the product that draws most), or null when the page holds no component with
// the key, or an address read has no `more`. The page is back in its opening state.
export async function readProductTexts( { page, stateKey = null, address = null, products, states, read, candidates = [], more = null, pool = pagePool(), log = () => {} } ) {
	const mounted = await page.evaluate( mountedComponents );
	// With an address, the component is the one that holds a product's option keys, else the page's first.
	const host = address ? mounted.find( ( m ) => products.some( ( p ) => choiceAxes( p, m.keys ).length ) ) ?? mounted[ 0 ] : mounted.find( ( m ) => m.keys.includes( stateKey ) );
	const component = host?.name;
	if ( ! component || products.length < 2 || ( address && ! more ) ) {
		return null;
	}
	const ids = products.map( ( p ) => String( p.draftId ) );
	const axes = products.map( ( p ) => choiceAxes( p, host.keys ) );
	const reads = {};
	const choices = {};
	const elements = new Map();
	const free = [ { page, read } ];
	const own = new Map();
	// A product's own page, opened once at its address.
	const pageOf = ( id ) => own.get( id ) ?? own.set( id, more( { [ address ]: id } ) ).get( id );
	// The option keys' opening values, per product when each has its own page.
	const openingOf = async ( on ) => {
		const opening = {};
		for ( const axis of axes.flat() ) {
			axis.key in opening || ( opening[ axis.key ] = ( await readDraftState( on.page, { component, key: axis.key } ) )[ 0 ] );
		}
		return opening;
	};
	const current = address ? null : ( await readDraftState( page, { component, key: stateKey } ) )[ 0 ];
	const openings = address ? await inPool( ids, async ( id ) => openingOf( await pageOf( id ) ), pool ) : ids.map( () => null );
	if ( ! address ) {
		const opening = await openingOf( free[ 0 ] );
		openings.fill( opening );
		await snapshotDraftState( page, SLOT );
	}
	const optionKeys = new Set( openings.flatMap( ( o ) => Object.keys( o ) ) );
	const names = [ ...new Set( candidates.flatMap( ( b ) => [ b.test, ...b.lists ] ) ) ];
	const hosts = [ component, SERVED_ROOT ];
	const readOn = async ( on, keys ) => {
		if ( Object.keys( keys ).length && ! await setDraftState( on.page, { component, keys } ) ) {
			throw new Error( `the keys ${ Object.keys( keys ).join( ', ' ) } cannot be set on ${ component }` );
		}
		await settleAnimations( on.page, { floor: 250, cap: 2500 } );
		const records = ( await on.read() ).filter( ( r ) => 'string' === typeof r.words && r.words.trim() );
		names.length && ( records.vals = await on.page.evaluate( renderValsOf, { hosts, names } ) );
		return records;
	};
	const onFreePage = async ( keys ) => {
		const on = free.pop() ?? await more();
		try {
			return await readOn( on, keys );
		} finally {
			free.push( on );
		}
	};
	// Each job's keys on the product's own page, one product per page, the jobs of a product in order.
	const onOwnPages = async ( jobs ) => {
		const got = new Array( jobs.length );
		await inPool( ids, async ( id ) => {
			const on = await pageOf( id );
			for ( const [ n, job ] of jobs.entries() ) {
				job.id === id && ( got[ n ] = await readOn( on, job.keys ) );
			}
		}, pool );
		return got;
	};
	const onSharedPages = async ( jobs ) => {
		const got = more ? await inPool( jobs.map( ( j ) => j.keys ), onFreePage, pool ) : [];
		for ( let i = got.length; i < jobs.length; i++ ) {
			got.push( await readOn( free[ 0 ], jobs[ i ].keys ) );
		}
		return got;
	};
	// The words by element key for each of `wanted`, [ product id, keys ] in reading order. Each read sets every key set before it
	// on the same page.
	const set = {};
	const vals = {};
	const readAll = async ( wanted ) => {
		const jobs = wanted.map( ( [ id, keys ] ) => {
			const at = address ? id : '';
			set[ at ] = { ...set[ at ], ...keys, ...( address ? {} : { [ stateKey ]: asState( id, current ) } ) };
			return { id, keys: set[ at ] };
		} );
		const got = address ? await onOwnPages( jobs ) : await onSharedPages( jobs );
		return got.map( ( records, n ) => {
			records.vals && ( vals[ jobs[ n ].id ] ??= records.vals );
			records.forEach( ( r ) => elements.has( r.key ) || elements.set( r.key, { parentKey: r.parentKey ?? null, words: r.words } ) );
			return new Map( records.map( ( r ) => [ `${ r.key }`, r.words ] ) );
		} );
	};
	try {
		for ( const st of stateSet( states, component, stateKey ) ) {
			const perId = await readAll( ids.map( ( id, i ) => [ id, { ...defaultKeys( axes[ i ], openings[ i ] ), ...st.keys } ] ) );
			const fresh = [];
			for ( const key of new Set( perId.flatMap( ( m ) => [ ...m.keys() ] ) ) ) {
				const texts = perId.map( ( m ) => m.get( key ) ?? null );
				key in reads || ( reads[ key ] = texts, fresh.push( key ) );
			}
			// A state that sets an option itself holds its texts at that option, so its variations are not driven.
			if ( ! fresh.length || Object.keys( st.keys ).some( ( k ) => optionKeys.has( k ) ) ) {
				continue;
			}
			// Each product's choices not already read, then every variation from the read of its choices.
			const wanted = [];
			const byProduct = ids.map( ( id, i ) => {
				const seen = new Map( [ [ JSON.stringify( defaultKeys( axes[ i ], openings[ i ] ) ), () => perId[ i ] ] ] );
				return variationChoices( products[ i ], axes[ i ], openings[ i ] ).map( ( { sku, keys } ) => {
					const at = JSON.stringify( keys );
					if ( ! seen.has( at ) ) {
						const n = wanted.push( [ id, { ...keys, ...st.keys } ] ) - 1;
						seen.set( at, ( got ) => got[ n ] );
					}
					return { sku, words: seen.get( at ) };
				} );
			} );
			const got = await readAll( wanted );
			for ( const [ i, id ] of ids.entries() ) {
				for ( const { sku, words } of byProduct[ i ] ) {
					for ( const key of fresh ) {
						( ( choices[ key ] ||= {} )[ id ] ||= {} )[ sku ] = words( got ).get( key ) ?? '';
					}
				}
			}
		}
	} finally {
		if ( ! address ) {
			await restoreDraftState( page, SLOT );
			await settleAnimations( page, { floor: 120, cap: 2500 } );
		}
	}
	const branches = candidates.flatMap( ( b ) => {
		const draws = ids.filter( ( id ) => vals[ id ] && Boolean( vals[ id ][ b.test ] ) === b.keys[ b.test ] );
		if ( ! draws.length ) {
			return [];
		}
		const size = ( id ) => b.lists.reduce( ( sum, l ) => sum + ( vals[ id ][ l ]?.length || 0 ), 0 );
		const most = draws.reduce( ( a, c ) => ( size( c ) > size( a ) ? c : a ) );
		return [ { component: b.component, el: b.el, test: b.test, hosts, record: b.el, draws, tpls: b.tpls, keys: { ...b.keys, ...Object.fromEntries( b.lists.map( ( l ) => [ l, vals[ most ][ l ] ] ) ) } } ];
	} );
	const rows = classifyTexts( { ids, reads, products, elements, choices, branches } );
	log( `product texts: ${ Object.keys( reads ).length } texts read at ${ ids.length } products, ${ rows.filter( ( r ) => 'bound' === r.kind ).length } printed by a catalogue field, ${ rows.filter( ( r ) => 'meta' === r.kind ).length } of their own, ${ rows.filter( ( r ) => 'partial' === r.kind ).length } at some products only, ${ rows.filter( ( r ) => r.variations ).length } that change with a choice` );
	return { stateKey, ...( address ? { address } : {} ), component, ids, rows, ...( branches.length ? { branches } : {} ) };
}

// What readInventory takes as `productTexts` for a client: { stateKey, products, candidates } from its catalogue.json (the products the
// review kept) and the product page's record branch candidates, or { address, ... } when the draft picks the product from its page
// address, or null when neither says how.
export function productTextsOption( { repo, client } ) {
	const catalogue = loadCatalogue( repo, client );
	const stateKey = catalogue?.source?.stateKey;
	const products = ( catalogue?.products || [] ).filter( ( p ) => ! ( catalogue.dropped || [] ).includes( p.draftId ) );
	if ( products.length < 2 ) {
		return null;
	}
	const address = stateKey ? null : addressKeyOf( handoffRecords( { repo, client } ), catalogue.source?.productPage, products.map( ( p ) => String( p.draftId ) ) );
	if ( ! stateKey && ! address ) {
		return null;
	}
	const candidates = recordBranchCandidates( { repo, client, component: String( catalogue.source?.productPage || '' ).replace( /\.dc\.html$/i, '' ) } );
	return { ...( stateKey ? { stateKey } : { address } ), products, candidates };
}

// Writes the rows' per-product texts into the client's catalogue.json `texts` (validated first, the file untouched when it would not
// validate). Returns the number of meta keys now held.
export function recordProductTexts( { repo, client, rows } ) {
	const file = catalogueFile( repo, client );
	const next = withTexts( JSON.parse( fs.readFileSync( file, 'utf8' ) ), rows );
	const problems = catalogueProblems( next );
	if ( problems.length ) {
		throw new Error( `catalogue.json with the product page texts does not validate: ${ problems.join( '; ' ) }` );
	}
	fs.writeFileSync( file, `${ JSON.stringify( next, null, 2 ) }\n` );
	return Object.keys( next.texts || {} ).length;
}
