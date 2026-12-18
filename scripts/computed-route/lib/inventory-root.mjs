// The element a saved inventory's page is rooted at, shown at some width. An inventory's `root` is either a bare tag name (a page
// read from its own `main`) or a selector (a surface the intake cut out of a draft, e.g. `[data-dc-tpl="6"]:has(...)`), which no
// element's tag equals: the root is then the element `checks.rootKey` names, else the first element with no parent. Returns
// the inventory element, or null when none is shown.
const BARE_TAG = /^[a-z][a-z0-9-]*$/;
const shown = ( e ) => !! e && Object.values( e.visible || {} ).some( Boolean );

export function shownRootElement( inventory ) {
	const els = inventory?.elements || [];
	const root = String( inventory?.root ?? '' );
	if ( BARE_TAG.test( root ) ) {
		return els.find( ( e ) => e.tag === root && shown( e ) ) || null;
	}
	const named = els.find( ( e ) => e.key === inventory?.checks?.rootKey );
	if ( shown( named ) ) {
		return named;
	}
	return els.find( ( e ) => ! e.parentKey && shown( e ) ) || null;
}
