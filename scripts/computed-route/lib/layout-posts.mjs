// The one resolver of a layout surface's post (a header, footer or nav drawer): a run takes the post from the site it builds on,
// never from an id a committed file recorded on another copy (Spec 48 FR-48-55).
//
// sites/<client>/build/surfaces.json and page-map.json hold the ids the layout posts had on ONE copy of the site (the surface's
// `site`). Every other copy holds the same pages and forms under the same ids (a database copy), but its layout posts are made
// again (lib/site-build-plan.mjs::planBuild builds a layout whose id names nothing; scripts/local-wp/scratch-mirror.sh strip
// deletes them), so the committed id names no post there, or another post.
//   - layoutRowOf: the page-map row a surface entry builds, read from its tree path (trees/sgs_<kind>/<slug>.json), or null.
//   - pickLayoutPost: the post of a row among the posts a site holds: the one carrying the row's key (the site build marks every
//     post it makes with `<postType>:<slug>`), else the stored id when that post carries no key of any row, else the one post of
//     that type with the row's slug; it throws, naming the row, when the site has none (or two that cannot be told apart).
//   - layoutPostsPhp, readLayoutPosts: the layout posts of a site, read in one `wp eval-file` (read only).
//   - layoutEntryOnSite: a surface entry (surfaces.json's, or apply's `{ postId, tree }` form) on `site`: its post id replaced by
//     the site's own post. No change on the entry's own site. lib/site-targets.mjs::surfaceOnSite calls it, so every command that
//     moves a surface onto a site (site-run, apply, solve, trial, gate-chain) gets the site's post.
//   - layoutRowsOnSite: the page-map rows after the same step: each layout row that a resolved surface builds takes that surface's id.
import { evalScript } from './calibration-refs.mjs';
import { LAYOUT_TYPES, rowKey } from './site-build-map.mjs';
import { ROW_META } from './site-build-state.mjs';

const TREE_PATH = new RegExp( `(?:^|/)(${ Object.keys( LAYOUT_TYPES ).join( '|' ) })/([^/]+)\\.json$` );
const MARK = 'SGS_LAYOUT_POSTS:';

// { postType, slug, key } of the layout row a surface entry builds (its tree is trees/sgs_<kind>/<slug>.json), or null for any
// other surface.
export function layoutRowOf( entry ) {
	const m = TREE_PATH.exec( String( entry?.tree ?? '' ).replace( /\\/g, '/' ) );
	return m ? { postType: m[ 1 ], slug: m[ 2 ], key: rowKey( { postType: m[ 1 ], slug: m[ 2 ] } ) } : null;
}

// The post of `row` ({ postType, slug, id }, id the committed one) among `posts` ([ { id, type, slug, status, rowKey } ], every layout post
// of the site), as { id, how }. Throws when there is none, naming the row and the command that makes it.
export function pickLayoutPost( { row, posts, site, client = '<client>' } ) {
	const key = rowKey( row );
	const ofType = ( posts ?? [] ).filter( ( p ) => p.type === row.postType && 'trash' !== p.status );
	const marked = ofType.filter( ( p ) => p.rowKey === key );
	if ( marked.length ) {
		const own = marked.find( ( p ) => p.id === row.id ) ?? ( 1 === marked.length ? marked[ 0 ] : null );
		if ( ! own ) {
			throw new Error( `layout row ${ key } on ${ site }: ${ marked.length } posts carry its row key (${ marked.map( ( p ) => p.id ).join( ', ' ) }) and none is the stored id ${ row.id ?? 'none' }, so the run cannot tell which one to build; trash all but one` );
		}
		return { id: own.id, how: 'row key' };
	}
	// A post with no row key may be this row's post that a person renamed or made by hand: the stored id keeps it (the planner's rule).
	const stored = Number.isInteger( row.id ) ? ofType.find( ( p ) => p.id === row.id && ! p.rowKey ) : null;
	if ( stored ) {
		return { id: stored.id, how: 'stored id' };
	}
	const slugged = ofType.filter( ( p ) => p.slug === row.slug && ! p.rowKey );
	if ( 1 === slugged.length ) {
		return { id: slugged[ 0 ].id, how: 'slug' };
	}
	throw new Error( `layout row ${ key } on ${ site } has no post there: its stored id ${ row.id ?? 'none' } names no ${ row.postType } of this row, and no ${ row.postType } carries its row key or the slug ${ row.slug } (the id belongs to another copy of the site). Build the layout on ${ site } first: node scripts/computed-route/site-build.mjs ${ client } --site ${ site }` );
}

// The PHP that prints every layout post of a site (any status but trash) after the marker, as JSON.
export function layoutPostsPhp() {
	return `
$out = array();
foreach ( array( ${ Object.keys( LAYOUT_TYPES ).map( ( t ) => `'${ t }'` ).join( ', ' ) } ) as $type ) {
	foreach ( get_posts( array( 'post_type' => $type, 'post_status' => array( 'publish', 'draft', 'pending', 'private', 'future' ), 'numberposts' => -1, 'orderby' => 'ID', 'order' => 'ASC', 'suppress_filters' => true ) ) as $p ) {
		$out[] = array( 'id' => (int) $p->ID, 'type' => $type, 'slug' => $p->post_name, 'status' => $p->post_status, 'rowKey' => (string) get_post_meta( $p->ID, '${ ROW_META }', true ) );
	}
}
echo '${ MARK }' . wp_json_encode( $out ) . "\\n";
`;
}

// The layout posts a `wp` runner (lib/calibration-refs.mjs::wpCommand) reads; throws when the answer carries no list.
export function readLayoutPosts( wp ) {
	const out = String( wp( [ 'eval-file', '-' ], evalScript( layoutPostsPhp() ) ) );
	const line = out.split( /\r?\n/ ).find( ( l ) => l.startsWith( MARK ) );
	if ( ! line ) {
		throw new Error( `the layout posts could not be read from the site: ${ out.slice( 0, 200 ).trim() || 'no output' }` );
	}
	return JSON.parse( line.slice( MARK.length ) );
}

// `entry` on `site`. `entry.site` is the copy whose layout ids the file holds; on any other site the id is the site's own post:
// `posts` is the site's layout posts (a list, or a function returning it, read only when an entry needs it). An entry that builds no
// layout row, or sits on its own site, is returned as it is. The id is set where the entry holds it (`target.postId`, `postId`).
export function layoutEntryOnSite( entry, site, { posts, client } = {} ) {
	const row = layoutRowOf( entry );
	if ( ! row || ! site || site === entry.site ) {
		return entry;
	}
	const stored = entry.target?.postId ?? entry.postId;
	const list = 'function' === typeof posts ? posts() : posts;
	const { id } = pickLayoutPost( { row: { ...row, id: Number.isInteger( stored ) ? stored : Number( stored ) || null }, posts: list, site, client } );
	return {
		...entry,
		...( entry.target && 'postId' in entry.target ? { target: { ...entry.target, postId: id } } : {} ),
		...( 'postId' in entry ? { postId: id } : {} ),
	};
}

// The page-map rows with each layout row that a surface of `surfaces` ({ key: entry }, already on the site) builds set to that surface's id,
// so a row's id and its surface's `target.postId` name one post (a row key names its type, so only a layout row matches). Other rows are returned as they are.
export function layoutRowsOnSite( rows, surfaces ) {
	const ids = new Map();
	for ( const entry of Object.values( surfaces ?? {} ) ) {
		const row = layoutRowOf( entry );
		Number.isInteger( entry?.target?.postId ) && row && ids.set( row.key, entry.target.postId );
	}
	return rows.map( ( r ) => ( ids.has( rowKey( r ) ) ? { ...r, id: ids.get( rowKey( r ) ) } : r ) );
}
