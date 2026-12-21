// A mega menu's drawer copy as a surface of its own (Spec 36 FR-36-34). The draft's drawer shows each mega item's panel inside an
// accordion row: a handoff record of kind `accordion` whose parent is the drawer record ("Drawer accordion: Sectors"), beside the
// header's `menu` record of the same item ("Sectors mega menu"). When the row draws different code from the panel (other template
// ids) the clone carries both versions in the one mega post: intake reads the row as a surface (lib/intake-skeletons.mjs::surfaceRoots),
// the manifest registers it as the panel's `<key>-drawer` twin (lib/manifest-build.mjs::drawerTwinEntries), Fill reads it open
// (lib/state-openers.mjs::withParentKeys opens the drawer under it), and the build merges its Filled tree into the panel's
// (lib/mega-drawer-version.mjs::mergeDrawerTwin, scripts/computed-route/site-run.mjs::drawerVersionTree).

const norm = ( s ) => String( s ?? '' ).toLowerCase().replace( /[^a-z0-9]+/g, ' ' ).trim();

// The label a drawer accordion row's name gives its mega item: "Drawer accordion: Sectors" -> "sectors".
export const accordionLabel = ( name ) => norm( String( name ?? '' ).replace( /^[^:]*:/, '' ) );

// { menu, parent } for a handoff record that is a mega item's drawer copy: an accordion whose parent is a drawer record and whose
// label starts the name of exactly one `menu` record (Sectors, "Sectors mega menu"); null for any other record. `records`: the
// handoff's surfaces.json records.
export function drawerCopyOf( r, records ) {
	if ( 'accordion' !== r?.kind ) {
		return null;
	}
	const parent = ( records || [] ).find( ( p ) => p.id === r.parent );
	const label = accordionLabel( r.name );
	if ( 'drawer' !== parent?.kind || ! label ) {
		return null;
	}
	const menus = ( records || [] ).filter( ( m ) => 'menu' === m.kind && ( norm( m.name ) === label || norm( m.name ).startsWith( `${ label } ` ) ) );
	return 1 === menus.length ? { menu: menus[ 0 ], parent } : null;
}

// The template number of a skeleton row's key (`Site/158#0` -> "158").
const tplOf = ( key ) => /\/(\d+)#\d+$/.exec( String( key ) )?.[ 1 ] ?? null;

// The rows of an intake skeleton record: its own, and those of each surface named in `rowsIn` (a surface whose every row is an earlier
// surface's, because both draw the same template elements, keeps none of its own: lib/intake-run-collapse.mjs::collapseSkeletons).
export const rowsOfSkeleton = ( skeleton, skeletons = {} ) => [ ...( skeleton?.rows || [] ), ...( skeleton?.rowsIn || [] ).flatMap( ( slug ) => skeletons[ slug ]?.rows || [] ) ];

// Whether a drawer copy is separate code from its panel: fewer than half of the copy's rows below its root stand on a template number
// the panel's own rows use. `copy`, `panel`: intake.json skeleton records (their rows, each with a `key`, and the copy's `root.tpl`);
// `skeletons`: intake.json's whole `skeletons` map, which resolves a record whose rows sit in another surface's.
// A draft reusing one tree for both places gives the copy the panel's template numbers (it overlaps whole); one drawing the row
// itself (the copy's own cards, rows and labels) shares none of them.
export function separateCode( { copy, panel, skeletons = {} } ) {
	const ours = new Set( rowsOfSkeleton( panel, skeletons ).map( ( r ) => tplOf( r.key ) ).filter( Boolean ) );
	const own = rowsOfSkeleton( copy, skeletons ).map( ( r ) => tplOf( r.key ) ).filter( ( t ) => t && t !== String( copy?.root?.tpl ) );
	return own.filter( ( t ) => ours.has( t ) ).length * 2 < own.length;
}

// The key of a mega panel's drawer copy surface in surfaces.json.
export const twinKeyOf = ( key ) => `${ key }-drawer`;
