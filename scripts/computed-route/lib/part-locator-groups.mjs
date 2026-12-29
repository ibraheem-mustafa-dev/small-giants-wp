// A locator group that reads another group's parts inside a box of a third (data/part-locators.json): `partsOf` names the group whose
// anchors, parts and probe it takes; `within` names the box: `group` and `anchors` (the anchors it takes from that group), `anchor`
// (the box, in place of the page) and `outside` (a box inside it that no part is taken from). A locator that reads the page with
// `scope: page`, which leaves the header and the fixed panels out, reads the box instead. The group's own parts and settings are added
// over the ones it takes; with no `within` they are read as that group reads them, from the anchors this one names. The basket drawer's gift box is the basket page's gift parts read inside the drawer. Pure.

const inside = ( locator, { anchor, outside } ) => {
	if ( locator.any ) {
		return { ...locator, any: locator.any.map( ( l ) => inside( l, { anchor, outside } ) ) };
	}
	if ( 'page' !== locator.from || 'page' !== locator.match?.scope ) {
		return locator;
	}
	const { scope, ...match } = locator.match;
	return { ...locator, from: anchor, match: { ...match, ...( outside ? { notInAnchor: outside } : {} ) } };
};
const allInside = ( locators, within ) => Object.fromEntries( Object.entries( locators ).map( ( [ name, l ] ) => [ name, inside( l, within ) ] ) );

export function expandGroups( data ) {
	const groups = Object.fromEntries( Object.entries( data.groups ).map( ( [ name, group ] ) => {
		if ( ! group.partsOf ) {
			return [ name, group ];
		}
		const { partsOf, within, ...own } = group;
		const source = data.groups[ partsOf ];
		if ( ! within ) {
			return [ name, { ...source, ...own, anchors: { ...source.anchors, ...own.anchors }, parts: { ...source.parts, ...own.parts } } ];
		}
		const box = data.groups[ within.group ];
		return [ name, {
			...source,
			...own,
			anchors: { ...Object.fromEntries( within.anchors.map( ( a ) => [ a, box.anchors[ a ] ] ) ), ...allInside( source.anchors, within ), ...own.anchors },
			parts: { ...allInside( source.parts, within ), ...own.parts },
		} ];
	} ) );
	return { ...data, groups };
}
