// The records of one shared template that draw a view of their own (a product page per product), so a comparison of a clone with
// its draft opens each of them and not only the one the walker names. A record's view is its product type, its card badge and the
// record branches the draft draws for it (the inventory's `productTexts.branches`): the first record of each such view stands for
// it, and the view the walker's own page already shows is not opened again. A uniform shop therefore adds no page.
//
// A draft reaches a record by the address parameter a handoff record names (`?id=<draftId>`), or else by the state key its id
// lookup compares with (catalogue.json `source.stateKey`). The clone reaches it at the product's own address.
import fs from 'fs';
import path from 'path';
import { asState, addressKeyOf } from './skeleton-product-texts.mjs';
import { handoffRecords, mountedComponents } from './skeleton-reveal.mjs';
import { readDraftState, setDraftState } from './intake-state.mjs';

const readJson = ( f ) => ( fs.existsSync( f ) ? JSON.parse( fs.readFileSync( f, 'utf8' ) ) : null );
const viewOf = ( p, branches ) => JSON.stringify( [ p.type ?? '', p.card?.badge ?? '', branches.map( ( b ) => ( b.draws || [] ).includes( String( p.draftId ) ) ) ] );
const slugIn = ( url ) => new URL( url ).pathname.split( '/' ).filter( Boolean ).pop() ?? '';

// { param, stateKey, baseSlug, records: [ { id, slug, name } ] } for the surface `key` whose walker shows `liveUrl`, or null
// when the shop has no second view or nothing says how the draft reaches a record.
export function recordViews( { repo, client, key, liveUrl } ) {
	const build = path.join( repo, 'sites', client, 'build' );
	const catalogue = readJson( path.join( build, 'catalogue.json' ) );
	const products = ( catalogue?.products || [] ).filter( ( p ) => p.draftId && p.slug );
	const stateKey = catalogue?.source?.stateKey ?? null;
	const param = stateKey ? null : addressKeyOf( handoffRecords( { repo, client } ), catalogue?.source?.productPage, products.map( ( p ) => String( p.draftId ) ) );
	const baseSlug = slugIn( liveUrl );
	const base = products.find( ( p ) => p.slug === baseSlug );
	if ( ! base || ! ( param || stateKey ) ) {
		return null;
	}
	const branches = readJson( path.join( build, 'skeleton', `${ key }.inventory.json` ) )?.productTexts?.branches || [];
	const seen = new Set( [ viewOf( base, branches ) ] );
	const records = products.filter( ( p ) => ! seen.has( viewOf( p, branches ) ) && seen.add( viewOf( p, branches ) ) )
		.map( ( p ) => ( { id: String( p.draftId ), slug: p.slug, name: p.name } ) );
	return records.length ? { param, stateKey, baseSlug, records } : null;
}

// The two addresses of one record, from the addresses of the walker's own page. A draft reached by a state key keeps its address.
export const recordUrls = ( view, record, { draftUrl, liveUrl } ) => {
	const draft = new URL( draftUrl );
	view.param && draft.searchParams.set( view.param, record.id );
	const live = new URL( liveUrl );
	live.pathname = live.pathname.replace( `/${ view.baseSlug }/`, `/${ record.slug }/` );
	return { draftUrl: draft.href, liveUrl: live.href };
};

// Puts an opened draft page at the record, where the draft picks it by a state key.
export async function setRecord( page, view, record ) {
	if ( ! view.stateKey ) {
		return;
	}
	const component = ( await page.evaluate( mountedComponents ) ).find( ( m ) => m.keys.includes( view.stateKey ) )?.name;
	const current = component && ( await readDraftState( page, { component, key: view.stateKey } ) )[ 0 ];
	if ( ! component || ! await setDraftState( page, { component, keys: { [ view.stateKey ]: asState( record.id, current ) } } ) ) {
		throw new Error( `the draft holds no ${ view.stateKey } to set, so the ${ record.id } record was not reached` );
	}
	await page.waitForTimeout( 500 );
}
