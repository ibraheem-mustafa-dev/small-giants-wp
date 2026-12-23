// The site trail's record on disk and its writes to a site (Spec 48 FR-48-123; lib/site-trail.mjs decides what they are).
//   recordSiteTrail  after the Fills: sites/<client>/build/site-trail.json and the part's tree
//   writeSiteTrail   the part, the option and each page's meta on the site, read back
//   solveTrail       what solve.mjs knows of one surface's trail
//   saveAsks, takeAsks  what each surface's Solve would change in the look, joined into the part
import fs from 'node:fs';
import path from 'node:path';
import { META, OPTION, PART_SLUG, RECORD, mergeAsks, partTree, planSiteTrail, recordTrails, trailBlockTest } from './site-trail.mjs';
import { writePart } from './template-frame.mjs';
import { permalinkOf } from './fill-route.mjs';
import { DECISIONS_FILE } from './skeleton-facts.mjs';
import { parentRow, rowKey } from './site-build-map.mjs';
import { ROW_META } from './site-build-state.mjs';

const ASKS = 'site-trail.asks.json';
const PLUGIN = '\\SGS\\Blocks\\Page_Breadcrumbs';

export const recordFile = ( buildDir ) => path.join( buildDir, RECORD );
export const readRecord = ( buildDir ) => ( fs.existsSync( recordFile( buildDir ) ) ? JSON.parse( fs.readFileSync( recordFile( buildDir ), 'utf8' ) ) : null );
// The record's plan ({ block, part, option, pages, disagreements }), or null when it names no site trail.
export const planOf = ( record ) => ( record?.option ? record : null );

const save = ( buildDir, record ) => {
	fs.mkdirSync( buildDir, { recursive: true } );
	fs.writeFileSync( recordFile( buildDir ), `${ JSON.stringify( record, null, 2 ) }\n` );
	planOf( record ) && writePart( buildDir, { slug: PART_SLUG, tree: partTree( record ) } );
};

// Joins this run's Filled trees ({ key: tree }) to the record and writes it, with the part's tree. Returns the record when it
// plans a site trail, else null. A client with no site trail and no record gets no file.
export function recordSiteTrail( { buildDir, surfaces, trees, rows, snapshot, decisionsFile = DECISIONS_FILE } ) {
	const held = readRecord( buildDir );
	const isTrail = trailBlockTest( { decisions: JSON.parse( fs.readFileSync( decisionsFile, 'utf8' ) ) } );
	const recorded = recordTrails( held?.surfaces, { trees, surfaces, isTrail } );
	const plan = planSiteTrail( { recorded, surfaces, rows, snapshot, address: ( row ) => permalinkOf( row, rows ) ?? '' } );
	if ( ! held && ! plan ) {
		return null;
	}
	save( buildDir, { surfaces: recorded, ...( plan ?? {} ) } );
	return plan;
}

// What the run says of a plan: one line, then one per setting the draft's pages disagree on.
export function planLines( plan ) {
	const hidden = plan.pages.filter( ( p ) => p.meta.hide ).length;
	return [
		`one look in the ${ PART_SLUG } part (${ Object.keys( plan.part ).join( ', ' ) }), shown on ${ plan.option.types.join( ', ' ) }, ${ plan.pages.length } page(s) with their own values${ hidden ? `, hidden on ${ hidden }` : '' }`,
		...plan.disagreements.map( ( d ) => `${ d.setting } differs between pages (${ d.values.map( ( v ) => `${ JSON.stringify( v.value ?? null ) } on ${ v.pages.length }` ).join( ', ' ) }): ${ 'string' === typeof d.chosen && d.chosen.startsWith( 'each page' ) ? d.chosen : `the part takes ${ JSON.stringify( d.chosen ) }` }` ),
	];
}

// Each planned page with what finds its post on the site: its page-map row's recorded id, row key and full path (`trade/apply`).
const findable = ( pages, rows ) => pages.map( ( page ) => {
	const row = rows.find( ( r ) => r.postType === page.postType && r.slug === page.slug ) ?? page;
	const up = [];
	for ( let p = parentRow( rows, row ); p && ! up.includes( p.slug ); p = parentRow( rows, p ) ) {
		up.unshift( p.slug );
	}
	return { ...page, id: row.id ?? null, rowKey: rowKey( page ), path: [ ...up, page.slug ].join( '/' ) };
} );

// The option and the pages' meta, written and read back. A page's post is the one at its row's recorded id that carries the row
// key (or carries none and holds its slug: ids can come from another copy of the site), else the post carrying the row key, else
// the one at its full path: a slug alone names more than one page. What the site's option already hides (hideLayers) stays.
export const siteTrailPhp = ( { option, pages }, rows = [] ) => `if ( ! class_exists( '${ PLUGIN }' ) ) {
	echo 'null';
	return;
}
$plan = json_decode( base64_decode( '${ Buffer.from( JSON.stringify( { option, pages: findable( pages, rows ) } ) ).toString( 'base64' ) }' ), true );
$stored = get_option( '${ OPTION }', array() );
update_option( '${ OPTION }', array_merge( is_array( $stored ) ? $stored : array(), $plan['option'] ) );
$missing = array();
$written = 0;
foreach ( $plan['pages'] as $page ) {
	$type  = 'shop' === $page['postType'] ? 'page' : $page['postType'];
	$found = $page['id'] ? get_post( $page['id'] ) : null;
	if ( $found ) {
		$key = (string) get_post_meta( $found->ID, '${ ROW_META }', true );
		if ( $found->post_type !== $type || ( $key !== $page['rowKey'] && ( '' !== $key || $found->post_name !== $page['slug'] ) ) ) {
			$found = null;
		}
	}
	if ( ! $found ) {
		$marked = get_posts( array( 'post_type' => $type, 'post_status' => 'any', 'numberposts' => 1, 'meta_key' => '${ ROW_META }', 'meta_value' => $page['rowKey'], 'suppress_filters' => true ) );
		$found  = $marked ? $marked[0] : get_page_by_path( $page['path'], OBJECT, $type );
	}
	if ( ! $found ) {
		$missing[] = $type . '/' . $page['path'];
		continue;
	}
	if ( empty( $page['meta'] ) ) {
		delete_post_meta( $found->ID, '${ META }' );
	} else {
		update_post_meta( $found->ID, '${ META }', wp_slash( $page['meta'] ) );
	}
	++$written;
}
echo wp_json_encode( array( 'option' => get_option( '${ OPTION }' ), 'written' => $written, 'missing' => $missing ) );`;

// The part, then the option and the meta. `rows`: the page map as this site holds it; `buildPart( slug, file )` builds the part's
// tree as a wp_template_part. Returns { ok, detail }.
export async function writeSiteTrail( { buildDir, plan, rows, buildPart, runPhp } ) {
	const file = writePart( buildDir, { slug: PART_SLUG, tree: partTree( plan ) } );
	await buildPart( PART_SLUG, file );
	const back = JSON.parse( String( await runPhp( siteTrailPhp( plan, rows ) ) ).trim().split( /\r?\n/ ).pop() );
	if ( ! back ) {
		return { ok: false, detail: `the site's plugin draws no site trail (no ${ PLUGIN.slice( 1 ) }): deploy the plugin and run again` };
	}
	if ( plan.option.mode !== back.option?.mode || JSON.stringify( plan.option.types ) !== JSON.stringify( back.option?.types ) ) {
		return { ok: false, detail: `the site's ${ OPTION } reads back as ${ JSON.stringify( back.option ) }` };
	}
	if ( back.missing.length ) {
		return { ok: false, detail: `${ back.written } page(s) written; the site has no post for ${ back.missing.join( ', ' ) }` };
	}
	return { ok: true, detail: `the ${ PART_SLUG } part, ${ OPTION } (${ plan.option.types.join( ', ' ) }) and ${ back.written } page(s)` };
}

// One surface's trail as Solve meets it: { ref, block, part } when its draft page shows the site trail, else null.
export function solveTrail( buildDir, surface ) {
	const record = planOf( readRecord( buildDir ) );
	const own = record?.surfaces?.[ surface ];
	return own?.ref ? { ref: own.ref, block: record.block, part: record.part } : null;
}

export const asksFile = ( buildDir, surface ) => path.join( buildDir, 'qa', 'solve', surface, ASKS );
export function saveAsks( buildDir, surface, writes ) {
	const file = asksFile( buildDir, surface );
	fs.mkdirSync( path.dirname( file ), { recursive: true } );
	fs.writeFileSync( file, `${ JSON.stringify( writes.map( ( { attr, after } ) => ( { attr, value: after } ) ), null, 2 ) }\n` );
}

// The asks the Solves of `keys` saved since `since` (ms), joined: what all of them ask goes into the record's part (and the
// part's tree). Returns { apply, report, compared }.
export function takeAsks( { buildDir, keys, since = 0 } ) {
	const asks = Object.fromEntries( keys.map( ( k ) => [ k, asksFile( buildDir, k ) ] ).filter( ( [ , f ] ) => fs.existsSync( f ) && fs.statSync( f ).mtimeMs >= since ).map( ( [ k, f ] ) => [ k, JSON.parse( fs.readFileSync( f, 'utf8' ) ) ] ) );
	const merged = mergeAsks( asks );
	const record = planOf( readRecord( buildDir ) );
	if ( record && Object.keys( merged.apply ).length ) {
		save( buildDir, { ...record, part: { ...record.part, ...merged.apply } } );
	}
	return { ...merged, compared: Object.keys( asks ).length };
}
