// The glyph a draft's code draws as an element's first content with no stamp of its own (`{{ pinIcon }}`, `this.icon('pin', 14)`),
// which the inventory records as the element's `drawnLead` ({ svg, at, rowAt }: lib/skeleton-inventory.mjs). The glyph is no stamped
// element, so no `tpl` finder names it; it is found by position from the block's own draft element, with a plain function finder
// the walker runs inside that element (scripts/parity/lib/collect.mjs::resolveFinder, `js`).
//   - leadFinder(): the element's own first <svg> child (`:scope > svg`), for a block drawn from the element itself (a label's marker);
//   - rowLeadFinder( row, root ): the first <svg> child of a row that is a direct child of the block's element, or a sibling of it when
//     the block's element is its first row (a list's item marker).
// An element without a record has no finder (null).

// The first <svg> child of the block's own draft element.
export const leadFinder = () => ( { js: "( root ) => ( root && root.querySelector( ':scope > svg' ) ) || null" } );

// The first <svg> child of `row`, a row whose parent is the block's element (`root`), or whose parent is the block element's parent
// (root is the first row). row, root: inventory elements.
export function rowLeadFinder( row, root ) {
	if ( ! row?.drawnLead || ! root || ! Number.isInteger( row.drawnLead.rowAt ) ) {
		return null;
	}
	const at = `':scope > :nth-child(${ row.drawnLead.rowAt + 1 }) > svg'`;
	if ( row.parentKey === root.key ) {
		return { js: `( root ) => ( root && root.querySelector( ${ at } ) ) || null` };
	}
	return row.parentKey === root.parentKey ? { js: `( root ) => { const up = root && root.parentElement; return ( up && up.querySelector( ${ at } ) ) || null; }` } : null;
}
