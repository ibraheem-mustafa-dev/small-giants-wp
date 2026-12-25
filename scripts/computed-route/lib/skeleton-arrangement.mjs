// The layout setting a block needs around its children to keep the draft element's: a block with no `layout` setting of its
// own (a tab), standing for a grid or flex element that holds two or more blocks, would stack them one under another, so the
// wrapper block takes the element's layout (a flex column is the wrapper's `stack` when it has one). Returns { layout } for
// the wrapper, or null when nothing is lost. hasLayout: the block has a `layout` setting; layouts: the wrapper's values.
export function keptLayout( { element, children, hasLayout, layouts = [] } ) {
	if ( hasLayout || children < 2 || ! [ 'grid', 'flex' ].includes( element?.display ) ) {
		return null;
	}
	const want = 'flex' === element.display && 'column' === element.flexDirection && layouts.includes( 'stack' ) ? 'stack' : element.display;
	return layouts.includes( want ) ? { layout: want } : null;
}

// How a block that draws a list lays its items out, from how the draft lays them out (data/skeleton-decisions.json
// `rules.listArrangement`). A timeline block draws its entries down the page by default; a draft that sets the same entries
// side by side in one row (each a year, a title and a line of words under a connecting line) is the block's horizontal
// orientation. The block is the client's or a rule's choice; this only reads the draft's geometry for the block's own setting.

// Whether the items sit in one row: each has a box, each starts at or beyond the previous one's right edge, and each overlaps
// the first item's vertical extent. box( e ): the element's box { x, y, w, h } at the widest width it renders at, or null.
export function inOneRow( items, box ) {
	const boxes = items.map( box );
	return boxes.length >= 2 && boxes.every( Boolean ) && boxes.every( ( b, i ) => ( ! i || b.x >= boxes[ i - 1 ].x + boxes[ i - 1 ].w - 1 ) && b.y < boxes[ 0 ].y + boxes[ 0 ].h && boxes[ 0 ].y < b.y + b.h );
}

// Whether the items are all one width (within a pixel): a row of equal columns, not a row of items sized by their words.
export function equalWidths( items, box ) {
	const widths = items.map( ( it ) => box( it )?.w );
	return widths.length >= 2 && widths.every( ( w ) => Number.isFinite( w ) && Math.abs( w - widths[ 0 ] ) <= 1 );
}

// Whether two boxes sit side by side: one starts at or beyond the other's right edge and they overlap vertically.
const beside = ( a, b ) => ( a.x >= b.x + b.w - 1 || b.x >= a.x + a.w - 1 ) && a.y < b.y + b.h && b.y < a.y + a.h;

// How every item lays its picture and its words: 'text-first' (the words left of the picture), 'picture-first', or null when some item does
// not set the two side by side (a picture above its words, a card with no picture). parts( item ): the item's own block children;
// pictureIn( element ): whether the element is or holds a picture; box: as above.
export function pictureBesideWords( { items, parts, pictureIn, box } ) {
	const order = items.map( ( it ) => {
		const kids = parts( it );
		const pic = kids.find( ( k ) => pictureIn( k ) );
		const txt = kids.find( ( k ) => k !== pic && ! pictureIn( k ) );
		const [ pb, tb ] = [ pic, txt ].map( ( k ) => ( k ? box( k ) : null ) );
		return pb && tb && beside( pb, tb ) ? ( tb.x < pb.x ? 'text-first' : 'picture-first' ) : null;
	} );
	return order.length >= 2 && order.every( ( o ) => o && o === order[ 0 ] ) ? order[ 0 ] : null;
}

// The settings a listed block takes for its items' arrangement: { [setting]: value } when the draft sets them in one row, else {};
// with the entry's `equalShare` ({ setting, value }) also when that row is of equal columns, and with the rule's `sideCard`
// ({ setting, value, textFirst?: { setting, value } }) when every item sets its picture and its words side by side (the card's
// own side layout, the words first when the draft puts them first).
// rule: `rules.listArrangement` ({ blocks: [ { block, setting, value, equalShare?, sideCard? } ] }); items: the draft's repeated units under the
// block's element; box: lib/skeleton-model.mjs::inventoryModel's `box`; parts, pictureIn: as pictureBesideWords (needed for sideCard only).
export function listArrangement( { rule, block, items, box, parts = null, pictureIn = null } ) {
	const hit = ( rule?.blocks || [] ).find( ( b ) => b.block === block );
	if ( ! hit || ! inOneRow( items, box ) ) {
		return {};
	}
	const side = hit.sideCard && parts && pictureIn ? pictureBesideWords( { items, parts, pictureIn, box } ) : null;
	return {
		[ hit.setting ]: hit.value,
		...( hit.equalShare && equalWidths( items, box ) ? { [ hit.equalShare.setting ]: hit.equalShare.value } : {} ),
		...( side ? { [ hit.sideCard.setting ]: hit.sideCard.value } : {} ),
		...( 'text-first' === side && hit.sideCard.textFirst ? { [ hit.sideCard.textFirst.setting ]: hit.sideCard.textFirst.value } : {} ),
	};
}
