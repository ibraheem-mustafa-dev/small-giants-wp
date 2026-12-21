// Two versions of a mega panel (Bean, 2026-12-21; Spec 36 FR-36-34). A mega menu prints its panel twice: in the nav bar's dropdown and
// in the mobile drawer's accordion row. Where the draft draws the drawer's copy of a mega item as code of its own, not the one tree
// the bar draws, the clone carries both: the bar's blocks marked `sgsShowIn: bar`, the drawer's blocks (cloned from the draft's
// drawer markup) marked `sgsShowIn: drawer`, all in the same `sgs/mega-panel`, each printed only in its own context (the server
// drops the other context's blocks, plugins/sgs-blocks/includes/device-visibility.php). The route then writes no `drawer*` setting
// of that panel (apply-chrome-drawer-look, -grid, -tiers, the hover and aside rules): those settings stay on the panel for sites
// built by hand and are not extended. A mega item whose drawer copy reuses the bar's own tree keeps one unmarked version, restyled by
// the `drawer*` settings as before.
//
//   drawerCopyVersion  whether one mega item's drawer copy is the bar's markup or code of its own (the draft's template ids)
//   separateDrawerCopy the same, from an applier context
//   markVersions       the panel block with its bar blocks and drawer blocks marked, in one tree
//   mergeDrawerTwin    the bar surface's tree and the drawer copy's tree, joined into the one tree the build makes
//   versionSurvey      each mega surface's verdict, for a report
import { surfaceFor } from './apply-skeleton.mjs';
import { ownPanel } from './apply-chrome-aside.mjs';

export const SHOW_IN = 'sgsShowIn';
const PANEL = 'sgs/mega-panel';

const inside = ( nodes, panel ) => nodes.slice( panel.index + 1, panel.last + 1 );

// The version of one mega item's drawer copy. `skeleton`: the client's skeleton surfaces ([ { id, nodes } ], lib/apply-skeleton.mjs::
// loadSkeleton); `surface`: the mega surface ({ name: 'mega-<item>' }); `nodes` and `panel`: the drawer surface's nodes and the node
// of that item's panel copy (apply-chrome-aside.mjs::ownPanel). Template ids are the draft's own identity of an element
// (`data-dc-tpl`), so a drawer copy whose blocks all sit in templates the bar's panel also holds is one tree drawn twice; one with a
// block in a template of its own is separate code. Returns { version: 'separate' | 'same' | 'unjudged', own, why }: `own` are the
// drawer copy's template ids the bar's panel lacks; 'unjudged' when the bar's panel or either side's blocks are not in the skeleton
// (nothing then shows the copy to be separate, and the route keeps its `drawer*` path).
export function drawerCopyVersion( { skeleton, surface, nodes, panel } ) {
	// The manifest registered the drawer row as a twin surface of this panel (surfaces.json `drawerTwin`, lib/manifest-build.mjs): intake's own
	// rows of the two showed the row to be separate code, so the skeleton's template ids need not say it again.
	if ( surface?.drawerTwin ) {
		return { version: 'separate', own: [], why: `the manifest registered the drawer copy as ${ surface.drawerTwin }` };
	}
	const bar = surface?.name ? surfaceFor( skeleton ?? [], surface.name ) : null;
	const barPanel = bar && ! bar.nodes.some( ( n ) => 'sgs/nav-drawer' === n.b ) ? bar.nodes.find( ( n ) => PANEL === n.b ) : null;
	if ( ! barPanel || ! panel ) {
		return { version: 'unjudged', own: [], why: 'the bar surface or the drawer copy is not in the skeleton' };
	}
	const idsOf = ( list ) => list.flatMap( ( n ) => n.ids ?? [] );
	const drawerIds = idsOf( inside( nodes, panel ) );
	const barIds = new Set( idsOf( inside( bar.nodes, barPanel ) ) );
	if ( ! drawerIds.length || ! barIds.size ) {
		return { version: 'unjudged', own: [], why: 'the panel holds no template ids on one side' };
	}
	const own = [ ...new Set( drawerIds.filter( ( id ) => ! barIds.has( id ) ) ) ];
	return own.length
		? { version: 'separate', own, why: `the drawer copy draws template ${ own.slice( 0, 6 ).join( ', ' ) }${ own.length > 6 ? ' and more' : '' }, which the bar's panel does not` }
		: { version: 'same', own, why: 'every template of the drawer copy is one the bar\'s panel draws' };
}

// The drawer skeleton's nodes and this surface's panel node in an applier context, or null when the surface owns no drawer panel.
export function drawerPanelOf( ctx ) {
	const nodes = ctx.skeleton?.find( ( s ) => s.nodes.some( ( n ) => 'sgs/nav-drawer' === n.b ) )?.nodes;
	const panel = nodes && ownPanel( nodes, ctx.surface );
	return panel ? { nodes, panel } : null;
}

// Whether the draft draws this surface's drawer copy as code of its own, so the clone carries a drawer-only version and writes no
// `drawer*` setting for it.
export function separateDrawerCopy( ctx ) {
	if ( ctx.surface?.drawerTwin ) {
		return true;
	}
	const found = drawerPanelOf( ctx );
	return !! found && 'separate' === drawerCopyVersion( { skeleton: ctx.skeleton, surface: ctx.surface, ...found } ).version;
}

const marked = ( block, value ) => ( { ...block, attributes: { ...( block.attributes ?? {} ), [ SHOW_IN ]: value } } );

// A panel block with its own blocks marked for the nav bar and the drawer copy's blocks marked for the drawer, in one block. Only the
// panel's direct children are marked: a marked block takes everything inside it with it.
export function markVersions( { panel, drawerBlocks } ) {
	return {
		...panel,
		innerBlocks: [ ...( panel.innerBlocks ?? [] ).map( ( b ) => marked( b, 'bar' ) ), ...drawerBlocks.map( ( b ) => marked( b, 'drawer' ) ) ],
	};
}

// The blocks of a drawer copy's tree the panel takes in: the drawer's accordion row wrapper (the open and close clip, which the drawer
// menu draws itself) is the tree's root, so its blocks are the root's children; a root with none is the block itself.
export function drawerCopyBlocks( twinTree ) {
	return ( [].concat( twinTree ?? [] ) ).flatMap( ( root ) => ( root.innerBlocks?.length ? root.innerBlocks : [ root ] ) );
}

// The bar surface's tree and the drawer copy's tree as the one tree the build makes: the first `sgs/mega-panel` of the bar's tree with
// both versions marked. A bar tree with no panel, or a copy with no blocks, comes back unchanged.
export function mergeDrawerTwin( { bar, twin } ) {
	const roots = [].concat( bar ?? [] );
	const at = roots.findIndex( ( b ) => PANEL === b.name );
	const drawerBlocks = drawerCopyBlocks( twin );
	if ( at < 0 || ! drawerBlocks.length ) {
		return bar;
	}
	return roots.map( ( b, i ) => ( i === at ? markVersions( { panel: b, drawerBlocks } ) : b ) );
}

// Each mega surface's verdict: [ { surface, version, own, why } ] for every `mega-<item>` surface whose panel the drawer skeleton copies.
export function versionSurvey( { skeleton, surfaces } ) {
	const nodes = skeleton?.find( ( s ) => s.nodes.some( ( n ) => 'sgs/nav-drawer' === n.b ) )?.nodes;
	return ( surfaces ?? [] ).filter( ( s ) => /^mega-/.test( s.name ?? '' ) ).map( ( surface ) => {
		const panel = nodes && ownPanel( nodes, surface );
		return panel
			? { surface: surface.name, ...drawerCopyVersion( { skeleton, surface, nodes, panel } ) }
			: { surface: surface.name, version: 'none', own: [], why: 'the drawer draws no panel copy of this item' };
	} );
}
