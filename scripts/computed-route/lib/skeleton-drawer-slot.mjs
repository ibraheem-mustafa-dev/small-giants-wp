// The drawer's own top-row icon slot (rule drawerIconRun, data/skeleton-decisions.json): a group of two or more icon-only Site Info
// links in the drawer's top row is the drawer's `icons` slot (`slot`: { block sgs/nav-drawer, attribute chromeSlotType, value icons }),
// whichever rule built the group (the run rule itself, or the social icons block drawing the group's links). This writes the slot on
// the drawer node, with `chromeSlotPlacement` read from where the group sits in the draft's top row (the drawer lifts the group into
// that row: includes/nav-drawer-chrome-icons.php). Placement, from the group's and the close button's boxes at the drawer's own
// width: beside the close (the group's right edge within a tenth of the drawer's width of the close button's left edge) is `end`, a
// group centred in the drawer is `center`, any other is `after-logo`, the block's default.
const AT = '375';
const box = ( m, key ) => m.byKey[ key ]?.box?.[ AT ] ?? null;

// { attribute, value, placement } for the drawer node, or null when no icon group sits in the top row. D: rules.drawerIconRun;
// groups: the keys of the nodes of block D.block that hold a Site Info row of at least D.minItems and sit in the top row; rows:
// the proposal's rows; root: the drawer's root element; m: the inventory model.
export function drawerSlot( { D, groups, rows, root, m } ) {
	if ( ! D?.slot || ! groups.length ) {
		return null;
	}
	const boxes = groups.flatMap( ( key ) => [ key, ...rows.filter( ( r ) => r.into === key ).map( ( r ) => r.key ) ] ).map( ( key ) => box( m, key ) ).filter( Boolean );
	const close = rows.filter( ( r ) => 'drawerClose' === r.rule ).map( ( r ) => box( m, r.key ) ).find( Boolean );
	const frame = box( m, root.key );
	let placement = 'after-logo';
	if ( boxes.length && frame?.w > 0 ) {
		const left = Math.min( ...boxes.map( ( b ) => b.x ) );
		const right = Math.max( ...boxes.map( ( b ) => b.x + b.w ) );
		const tenth = frame.w / 10;
		if ( close && close.x - right >= -1 && close.x - right <= tenth ) {
			placement = 'end';
		} else if ( Math.abs( ( left + right ) / 2 - ( frame.x + frame.w / 2 ) ) <= tenth ) {
			placement = 'center';
		}
	}
	return { attribute: D.slot.attribute, value: D.slot.value, placement };
}
