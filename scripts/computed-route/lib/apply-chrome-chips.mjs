// Applier rule: a post grid's filter chips show in the draft's order. The block prints its own "All" chip, then the taxonomy's terms
// by name, so a draft whose chips run another way needs filterOrder term_order and the site's term IDs, which only the site
// knows. The draft's chip words are the buttons the skeleton recorded as absorbed into the grid
// (lib/skeleton-removed-consumers.mjs); the terms are read on the mirror the run writes.
import fs from 'node:fs';
import path from 'node:path';

const GRID = 'sgs/post-grid';
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', '#039': "'" };
const key = ( name ) => String( name ?? '' ).replace( /&(amp|lt|gt|quot|#039);/g, ( _, e ) => ENTITIES[ e ] ).replace( /\s+/g, ' ' ).trim().toLowerCase();

// { surface: [ { tpl, labels } ] }: each draft element (by key, `Root/333#0`, as a pair names it) that absorbed two or more worded
// buttons, with their words in draft order.
export function loadChipRows( repo, client ) {
	const dir = path.join( repo, 'sites', client, 'build', 'skeleton' );
	const out = {};
	for ( const file of fs.existsSync( dir ) ? fs.readdirSync( dir ).filter( ( f ) => f.endsWith( '.proposal.json' ) ) : [] ) {
		const rows = JSON.parse( fs.readFileSync( path.join( dir, file ), 'utf8' ) ).rows ?? [];
		const hosts = new Map();
		for ( const r of rows.filter( ( x ) => 'absorbed' === x.action && 'button' === x.tag && String( x.words ?? '' ).trim() ) ) {
			hosts.set( r.into, [ ...( hosts.get( r.into ) ?? [] ), String( r.words ).trim() ] );
		}
		const found = [ ...hosts ].filter( ( [ , labels ] ) => labels.length > 1 ).map( ( [ tpl, labels ] ) => ( { tpl, labels } ) );
		found.length && ( out[ file.slice( 0, -'.proposal.json'.length ) ] = found );
	}
	return out;
}

const filtered = ( b ) => GRID === b?.block && b.attrs?.showFilters;

// { taxonomy: [ { term_id, name } ] } for the filtered grids the run's surfaces hold, read with wp-cli on `site` (`run` is
// apply-options.mjs::siteWp, replaceable in tests). Nothing is asked of a site whose surfaces state no chips.
export function readChipTerms( { site, surfaces, blocks, chipRows, run } ) {
	const wanted = surfaces.filter( ( s ) => chipRows[ s.name ] ).flatMap( ( s ) => Object.values( blocks[ s.postId ]?.blocks ?? {} ).filter( filtered ) );
	const out = {};
	for ( const taxonomy of new Set( wanted.map( ( b ) => b.attrs.filterTaxonomy || 'category' ) ) ) {
		if ( ! /^[a-z0-9_-]+$/.test( taxonomy ) ) {
			continue;
		}
		const r = run( site, `term list ${ taxonomy } --format=json --fields=term_id,name` );
		if ( 0 !== r.status ) {
			throw new Error( `could not list the ${ taxonomy } terms of ${ site }: ${ r.stderr || r.stdout }` );
		}
		out[ taxonomy ] = JSON.parse( r.stdout );
	}
	return out;
}

export function chipOrderRule( { target, surface, block, saved, clientData } ) {
	if ( GRID !== block || target.slot || ! saved?.showFilters ) {
		return [];
	}
	const row = clientData?.chipRows?.[ surface.name ]?.find( ( r ) => r.tpl === target.tpl );
	const terms = clientData?.terms?.[ saved.filterTaxonomy || 'category' ];
	if ( ! row || ! terms ) {
		return [];
	}
	const byName = new Map( terms.map( ( t ) => [ key( t.name ), Number( t.term_id ) ] ) );
	// The first chip naming no term is the block's own "All" chip.
	const labels = byName.has( key( row.labels[ 0 ] ) ) ? row.labels : row.labels.slice( 1 );
	const unknown = labels.filter( ( l ) => ! byName.has( key( l ) ) );
	const item = ( status, why, more = {} ) => ( { status, prop: 'filterTermIds', why, ...more } );
	if ( unknown.length ) {
		return [ item( 'differs', `the draft's chips ${ unknown.join( ', ' ) } name no ${ saved.filterTaxonomy || 'category' } term on the site, so their order is not written` ) ];
	}
	const byWords = [ ...labels ].sort( ( a, b ) => key( a ).localeCompare( key( b ) ) );
	if ( labels.every( ( l, i ) => l === byWords[ i ] ) ) {
		return [ item( 'equal', 'the draft lists its chips in name order, the block default' ) ];
	}
	const ids = labels.map( ( l ) => byName.get( key( l ) ) );
	if ( 'term_order' === saved.filterOrder && JSON.stringify( ids ) === JSON.stringify( saved.filterTermIds ) ) {
		return [ item( 'equal', 'the chips already run in the draft order' ) ];
	}
	return [ item( 'op', `the draft lists its chips ${ labels.join( ', ' ) }`, { writes: [ { attr: 'filterOrder', value: 'term_order' }, { attr: 'filterTermIds', value: ids } ], checks: [] } ) ];
}
