// The product page's texts at every catalogue product (Spec 48 FR-48-116). The inventory reads the draft showing one product, so a
// text a draft builds from the product's record is that one product's. This reads the page again with each catalogue product chosen
// (the state key its id lookup compares with, catalogue.json `source.stateKey`) in the opening state and in each state a tab or
// other control reveals, and lib/catalogue-texts.mjs::classifyTexts sorts what differs. The rows go into the inventory as
// `productTexts` for the product-text piece (lib/template-piece-product-text.mjs) and into catalogue.json's `texts` for the site build.
import { setDraftState, snapshotDraftState, restoreDraftState, readDraftState } from './intake-state.mjs';
import { settleAnimations } from '../../parity/lib/devtools.mjs';
import fs from 'node:fs';
import { classifyTexts, withTexts } from './catalogue-texts.mjs';
import { catalogueFile, loadCatalogue } from './catalogue-read.mjs';
import { catalogueProblems } from './intake-catalogue-run.mjs';
import { mountedComponents } from './skeleton-reveal.mjs';

const SLOT = 'product-texts';

// The state value for a draft id: the id's own text when the key holds text now, else a number where the id reads as one (a lookup that
// compares with ===; a key that is null until a product is picked holds the records' own type, which a numeric id is).
const asState = ( id, current ) => ( 'string' !== typeof current && Number.isFinite( Number( id ) ) && '' !== String( id ).trim() ? Number( id ) : id );

// The states to read: the opening one and each tab or panel state of the component (not a state inside another, not one that sets the
// product key). Returns [ { keys } ] with the opening state first.
export function stateSet( states, component, stateKey ) {
	const own = ( states || [] ).filter( ( s ) => 'nested' !== s.source && s.component === component && ! ( stateKey in ( s.keys || {} ) ) );
	const seen = new Set();
	return [ { keys: {} }, ...own.map( ( s ) => ( { keys: s.keys } ) ) ].filter( ( s ) => ! seen.has( JSON.stringify( s.keys ) ) && seen.add( JSON.stringify( s.keys ) ) );
}

// Reads the page at each product in each state. `read` returns the inventory records of the page as it is now. Returns
// { stateKey, component, ids, rows } (rows: lib/catalogue-texts.mjs::classifyTexts), or null when the page holds no component with
// the key. The page is back in its opening state.
export async function readProductTexts( { page, stateKey, products, states, read, log = () => {} } ) {
	const mounted = await page.evaluate( mountedComponents );
	const component = mounted.find( ( m ) => m.keys.includes( stateKey ) )?.name;
	if ( ! component || products.length < 2 ) {
		return null;
	}
	const ids = products.map( ( p ) => String( p.draftId ) );
	const current = ( await readDraftState( page, { component, key: stateKey } ) )[ 0 ];
	await snapshotDraftState( page, SLOT );
	const reads = {};
	const elements = new Map();
	try {
		for ( const st of stateSet( states, component, stateKey ) ) {
			const perId = [];
			for ( const id of ids ) {
				if ( ! await setDraftState( page, { component, keys: { ...st.keys, [ stateKey ]: asState( id, current ) } } ) ) {
					throw new Error( `the key ${ stateKey } cannot be set on ${ component }` );
				}
				await settleAnimations( page, { floor: 250, cap: 2500 } );
				const records = ( await read() ).filter( ( r ) => 'string' === typeof r.words && r.words.trim() );
				records.forEach( ( r ) => elements.has( r.key ) || elements.set( r.key, { parentKey: r.parentKey ?? null, words: r.words } ) );
				perId.push( new Map( records.map( ( r ) => [ `${ r.key }`, r.words ] ) ) );
			}
			for ( const key of new Set( perId.flatMap( ( m ) => [ ...m.keys() ] ) ) ) {
				const texts = perId.map( ( m ) => m.get( key ) ?? null );
				key in reads || ( reads[ key ] = texts );
			}
		}
	} finally {
		await restoreDraftState( page, SLOT );
		await settleAnimations( page, { floor: 120, cap: 2500 } );
	}
	const rows = classifyTexts( { ids, reads, products, elements } );
	log( `product texts: ${ Object.keys( reads ).length } texts read at ${ ids.length } products, ${ rows.filter( ( r ) => 'bound' === r.kind ).length } printed by a catalogue field, ${ rows.filter( ( r ) => 'meta' === r.kind ).length } of their own, ${ rows.filter( ( r ) => 'partial' === r.kind ).length } at some products only` );
	return { stateKey, component, ids, rows };
}

// What readInventory takes as `productTexts` for a client: { stateKey, products } from its catalogue.json (the products the review kept), or
// null when the client has no catalogue or its id lookup compares with no state key.
export function productTextsOption( { repo, client } ) {
	const catalogue = loadCatalogue( repo, client );
	const stateKey = catalogue?.source?.stateKey;
	const products = ( catalogue?.products || [] ).filter( ( p ) => ! ( catalogue.dropped || [] ).includes( p.draftId ) );
	return stateKey && products.length > 1 ? { stateKey, products } : null;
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
