// The controls of a draft component that the page map turns into ordinary links (R153, lib/intake-pagemap.mjs::linkMap): a control outside
// the header whose click handler is the one that opens a header mega panel, when every link inside that panel reaches one route. Bean ruled on
// 12 December 2026 that such a footer link goes to the page, so no panel opens from it and a visitor to the clone cannot open the panel
// through it. lib/opener-offered.mjs::widthsNotOffered therefore leaves these controls out of the ones that open a surface, and a width the
// header's own opener is hidden at is then not applicable, as for a panel no footer link also opens.
// The decision is the page map's own (the routing links the reader found as bare controls that the link map writes as a row), never a second
// reading of the rule here. A control is named as the template element the runtime stamps (`data-dc-tpl`, its number the element's place among
// the template's start tags, lib/intake-census-template.mjs).
import { proposePageMap } from './intake-pagemap.mjs';
import { readRouting } from './intake-routing.mjs';
import { loadDraft } from './intake-ast.mjs';

const memo = new Map();

// The `data-dc-tpl` numbers (strings) of the controls of `${ dc }.dc.html` in `folder` that the link map writes as links. The empty set when
// the folder holds no readable routing or no such draft.
export function controlsMadeLinks( { folder, dc } ) {
	const key = `${ folder }\u0000${ dc }`;
	if ( memo.has( key ) ) {
		return memo.get( key );
	}
	let out = new Set();
	try {
		const routing = readRouting( { folder } );
		// The same page map the intake builds (lib/intake-run-stages.mjs: surfaces.json read from the folder), so a panel route the page
		// map holds only through that record is rewritten here as it is there.
		const { linkMap } = proposePageMap( { folder, routing } );
		const d = loadDraft( folder, `${ dc }.dc.html` );
		const made = new Set( routing.links.filter( ( l ) => l.control ).map( ( l ) => l.from ) );
		out = new Set( linkMap.filter( ( e ) => 'row' === e.kind && made.has( e.from ) ).flatMap( ( e ) => {
			const m = /^(.+?):(\d+):(\d+)(?:\s|$)/.exec( e.from );
			const at = m && m[ 1 ] === d.file ? d.tags.findIndex( ( t ) => t.line === Number( m[ 2 ] ) && t.col === Number( m[ 3 ] ) ) : -1;
			return at < 0 ? [] : [ String( at ) ];
		} ) );
	} catch {
		out = new Set();
	}
	memo.set( key, out );
	return out;
}
