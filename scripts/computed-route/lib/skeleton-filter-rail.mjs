// The shop's filter rail (Spec 48 FR-48-61): on the shop template's surface, the draft's filter rail placed as the
// framework's working filter, WooCommerce's product filters inside the theme's `#sgs-shop-filters` aside, the shape the
// framework's archive-product.html composes and the theme's filter drawer builds its groups from (each
// `.sgs-shop-filters__group-heading` and the blocks after it become a `.sgs-shop-filters__group`,
// assets/js/sgs-shop-filters-accordion.js). Found by structure, from the catalogue's facets (FR-48-92), never by a client's
// words or name:
//   - a facet's group label is the draft's own text of the filter group drawing its state key (lib/catalogue-facets.mjs),
//     so each placeable facet (one the catalogue step makes or finds as a global attribute, a variation axis included, the
//     attribute WooCommerce's filter reads by; not an on-off switch, which the theme's boolean toggle draws) is found as the
//     shown element outside the product listing whose own words are its label; a label shown more than once, or nowhere, places no group for that facet;
//   - the rail is the branch beside the product listing holding every found label: the child, holding them all, of the
//     lowest element holding them and the listing (the shop's commerce region, lib/skeleton-commerce-region.mjs);
//   - a facet's group is its label's highest ancestor below the rail holding no other facet's label; the groups' parent
//     holds the draft's other groups, each placed when the catalogue says what it filters: a price range (its text shows a
//     currency amount), brands (it names two or more of the catalogue's brands) or categories (two or more of its
//     categories); any other group (an on-off switch row, a group the catalogue holds nothing for) is listed in the notes;
//   - each group is a heading (the label, read at the draft's label element so Fill takes its look) followed by its filter,
//     in the draft's order; a group the draft shows open starts open (the heading's open class), a facet with swatches
//     takes the swatch look, and a group showing checkboxes is a checkbox list, else chips;
//   - each group is drawn the way the draft draws it (F-32), a group closed at rest read in the draft's opened view of it (the
//     inventory's `revealed`, lib/skeleton-reveal.mjs): a number beside the label is the heading's count class, a group's options
//     show counts only when two or more show a number (a closed group no opened view shows keeps the rule's own), a text box above the options is a search
//     box (rules.filterRail.search, its placeholder the draft's, inside the filter it narrows, read at the draft's box), and a
//     facet's row of three or more buttons whose first is no term of the facet (an "all") and the rest its terms is the
//     heading's segmented class;
//   - words a group shows besides its label, search box, choices and their counts (a line saying what the choices mean) are a text
//     block after the choices, read at the draft's element; a control that is no choice the catalogue holds is listed in the notes.
// A facet's filter names its attribute by slug (`facet`); the site's attribute id is a carried id (lib/skeleton-carried.mjs),
// recorded by the catalogue step for each written facet and for each variation axis a facet names (a product's colour
// picker and the shop's Colour filter are one attribute, `pa_colour`).
// The draft's rail element stands for the whole placed filter: the node built from it keeps the rail's own look (its draftRef),
// each group's heading reads its label, and every other element of the rail's subtree (the filters' chips, boxes and swatches,
// the phone drawer's own look) is drawn by WooCommerce's blocks, so its paint is read at no node. `railRun` names the rail's
// element as the run the placed filter replaced, the way a template piece does (lib/template-pieces-context.mjs::piecesPaint),
// so that paint is the filter's missing features and not a paint conservation problem.
// Pure: the inventory model, the commerce region and the catalogue's filter data in, the rail out.

import { parseTemplate } from './shop-parts-read.mjs';
import { PLAIN_EMPTY, emptyStateOf } from './draft-shop-empty.mjs';
import { revealId, stable } from './reveal-merge.mjs';

const squash = ( s ) => String( s ?? '' ).replace( /\s+/g, ' ' ).trim();
const shown = ( e ) => Object.values( e.visible || {} ).some( Boolean );
const attr = ( e, name ) => String( e.attrs?.[ name ] ?? new RegExp( `^<[^>]*\\s${ name }="([^"]*)"`, 'i' ).exec( e.snippet || '' )?.[ 1 ] ?? '' );

// The facets the rail places: every facet that is a global attribute on the site, those the catalogue step writes as
// filter attributes and the variation axes a facet names (an axis is a global attribute too, so WooCommerce's attribute
// filter reads it); an on-off switch is the theme's toggle, never placed.
export const placeableFacets = ( facets ) => ( facets || [] ).filter( ( f ) => 'boolean' !== f.kind && 'price' !== f.kind );

// The draft's own button that opens and closes the rail's drawer: the shop template has one Filter button, placed by the site build
// (lib/site-build-shop-blocks.mjs::placeFilterToggle, with this button's words) or, where it places none, drawn by the theme's drawer
// script, so a second one built from the draft would show two. It is the shown
// button or link outside the rail whose click handler is also the handler of an element inside the rail (the drawer's close
// control and its "show results" button run the same handler that opens it), found by the handler, never by its words.
// `inventory`: the served inventory (its `revealed` elements hold the rail's drawer view); `railKey`: the placed rail's element;
// `source`: the entry draft's own file, whose template holds the drawer's controls even where the inventory never revealed them
// (a saved inventory: the rail's buttons inside the drawer's closed branch are read from the template element the rail's stamp names).
// Returns { key } for the one such button, { notes } when several are (none is taken), or null.
const CLICK = [ 'sc-camel-on-click', 'onClick' ];
const handlerOf = ( e ) => CLICK.map( ( name ) => String( attr( e, name ) ).replace( /^\{\{\s*|\s*\}\}$/g, '' ).trim() ).find( Boolean ) ?? '';
// The click handlers of the buttons inside the template element stamped `tpl` (support.js stamps the k-th element of the entry
// draft's template with data-dc-tpl k: lib/shop-parts-read.mjs::parseTemplate), when that element is the rail's own tag (an
// inventory read from another version of the draft numbers its elements differently, and reads nothing here).
function templateHandlers( source, tpl, tag ) {
	if ( ! source || null == tpl ) {
		return [];
	}
	const find = ( n ) => {
		for ( const c of n.children || [] ) {
			const hit = c.tag ? ( c.tpl === Number( tpl ) ? c : find( c ) ) : null;
			if ( hit ) {
				return hit;
			}
		}
		return null;
	};
	const all = ( n ) => ( n.children || [] ).filter( ( c ) => c.tag ).flatMap( ( c ) => [ c, ...all( c ) ] );
	const node = find( parseTemplate( source ) );
	return node && node.tag === tag ? all( node ).filter( ( c ) => 'button' === c.tag ).map( ( c ) => String( c.attrs.onClick || c.attrs.onclick || '' ).replace( /^\{\{\s*|\s*\}\}$/g, '' ).trim() ).filter( Boolean ) : [];
}

export function railToggle( { inventory, railKey, source = null } ) {
	const all = [ ...( inventory?.elements || [] ), ...( inventory?.revealed || [] ) ];
	const byKey = new Map();
	all.forEach( ( e ) => byKey.has( e.key ) || byKey.set( e.key, e ) );
	const chain = ( k ) => {
		const out = [];
		for ( let x = k; byKey.has( x ) && ! out.includes( x ); x = byKey.get( x ).parentKey ) {
			out.push( x );
		}
		return out;
	};
	if ( ! byKey.has( railKey ) ) {
		return null;
	}
	const inside = ( e ) => chain( e.key ).includes( railKey );
	const rail = byKey.get( railKey );
	const handlers = new Set( [ ...all.filter( ( e ) => e.key !== railKey && inside( e ) ).map( handlerOf ).filter( Boolean ), ...( 'Root' === rail.template ? templateHandlers( source, rail.tpl, rail.tag ) : [] ) ] );
	const hits = ( inventory.elements || [] ).filter( ( e ) => [ 'button', 'a' ].includes( e.tag ) && shown( e ) && ! inside( e ) && handlers.has( handlerOf( e ) ) );
	if ( hits.length > 1 ) {
		return { notes: [ `the rail's drawer has ${ hits.length } buttons outside it running the handler its own controls run (${ hits.map( ( e ) => e.key ).join( ', ' ) }), so none is taken for the filter button` ] };
	}
	return hits.length ? { key: hits[ 0 ].key } : null;
}

// What the placed rail does to the tree and the proposal (see the header). The draft's filter button (railToggle) is left out of the
// skeleton, since the shop template has its own (railToggle): its row becomes a removal naming the rail's rule and its node leaves the tree. The
// rail's draft element and the button's are the filter's run (railRun). Returns { skeleton, proposal: { rows, counts, filterRail }, run }
// with the inputs unchanged; the same tree, an empty proposal part and a null run when the proposal placed no rail or no button.
export function railPass( { inventory, proposal, skeleton, source = null } ) {
	const key = proposal?.filterRail?.key;
	const toggle = key ? railToggle( { inventory, railKey: key, source } ) : null;
	const walk = ( list ) => ( list || [] ).flatMap( ( n ) => [ n, ...walk( n.innerBlocks ) ] );
	const node = toggle?.key ? walk( skeleton ).find( ( n ) => toggle.key === n.draftRef?.tpl ) : null;
	const drop = ( list ) => ( list || [] ).filter( ( n ) => n !== node ).map( ( n ) => ( n.innerBlocks?.length ? { ...n, innerBlocks: drop( n.innerBlocks ) } : n ) );
	const notes = [ ...( toggle?.notes || [] ), ...( node ? [ `the draft's filter button ${ toggle.key } is the theme's drawer trigger (archive-product.html), which the placed rail keeps, so no second button is built; its look is a missing feature of the filter` ] : [] ) ];
	const rows = ( proposal?.rows || [] ).map( ( r ) => ( node && r.key === toggle.key ? { ...r, action: 'remove', rule: 'filterRail', reason: notes.at( -1 ) } : r ) );
	const out = node ? { rows, counts: { ...proposal.counts, skeletonNodes: proposal.counts.skeletonNodes - 1, expandedNodes: proposal.counts.expandedNodes - 1, removed: proposal.counts.removed + 1 }, filterRail: { ...proposal.filterRail, toggle: toggle.key, notes: [ ...( proposal.filterRail.notes || [] ), ...notes ] } } : {};
	return { skeleton: node ? drop( skeleton ) : skeleton, proposal: out, run: railRun( { proposal, skeleton, extra: node ? [ toggle.key ] : [] } ) };
}

// The placed filter's run (see the header): { id: 'filter-rail', block, at, run: [ the rail's draft element, then `extra` ] } for a
// proposal that placed a rail (`proposal.filterRail.key`) whose node the skeleton holds, else null. `skeleton`: the tree after the rules.
export function railRun( { proposal, skeleton, extra = [] } ) {
	const key = proposal?.filterRail?.key;
	const walk = ( list ) => ( list || [] ).flatMap( ( n ) => [ n, ...walk( n.innerBlocks ) ] );
	const node = key ? walk( skeleton ).find( ( n ) => key === n.draftRef?.tpl ) : null;
	return node ? { id: 'filter-rail', block: node.name, at: key, run: [ key, ...extra ] } : null;
}

// o: { m (lib/skeleton-model.mjs), region (the shop's commerce region: { key }), filters ({ facets, brands, categories }),
// rule (rules.filterRail), money (rules.commerceRegion.money) }. Returns { key, attributes, ownAlternativeBelow, inner, groups, notes,
// reason }, or { note } when the labels sit apart, or null when the surface has no rail to place. `ownAlternativeBelow` is
// rules.filterRail's marker ({ setting, scope }: the theme option below whose width the theme's drawer replaces the rail),
// carried onto the rail's skeleton node as a node field (lib/skeleton-propose.mjs), never a block attribute.
export function filterRail( { m, region, filters, rule, money } ) {
	const listing = region?.key ? m.byKey[ region.key ] : null;
	const facets = placeableFacets( filters?.facets );
	if ( ! listing || ! rule || ! facets.length ) {
		return null;
	}
	const ancestors = ( e ) => {
		const out = [];
		for ( let p = e; p; p = m.byKey[ p.parentKey ] ) {
			out.push( p );
		}
		return out;
	};
	const under = ( e, a ) => ancestors( e ).includes( a );
	const outside = m.els.filter( ( e ) => shown( e ) && ! under( e, listing ) );
	const notes = [];
	const found = [];
	for ( const f of facets ) {
		const hits = outside.filter( ( e ) => squash( m.words( e ) ) === squash( f.label ) );
		if ( 1 === hits.length ) {
			found.push( { facet: f, label: hits[ 0 ] } );
		} else if ( hits.length ) {
			notes.push( `the facet "${ f.label }" is labelled ${ hits.length } times (${ hits.map( ( e ) => e.key ).join( ', ' ) }), so it places no group` );
		}
	}
	if ( ! found.length ) {
		return null;
	}
	// The lowest element holding every label and the listing; the rail is its child holding the labels.
	const first = ancestors( found[ 0 ].label );
	const top = first.find( ( a ) => under( listing, a ) && found.every( ( x ) => under( x.label, a ) ) );
	const branches = new Set( found.map( ( x ) => ancestors( x.label ).find( ( a ) => a.parentKey === top?.key )?.key ) );
	const rail = 1 === branches.size ? m.byKey[ [ ...branches ][ 0 ] ] : null;
	if ( ! rail ) {
		return { note: `the facet labels (${ found.map( ( x ) => x.label.key ).join( ', ' ) }) sit in ${ branches.size } branches beside the product listing, so no filter rail is placed` };
	}
	// A facet's group: its label's highest ancestor below the rail holding no other facet's label.
	const groupOf = ( label ) => {
		const others = found.map( ( x ) => x.label ).filter( ( l ) => l !== label );
		return ancestors( label ).filter( ( a ) => a !== rail && under( a, rail ) && ! others.some( ( l ) => under( l, a ) ) ).at( -1 );
	};
	found.forEach( ( x ) => ( x.group = groupOf( x.label ) ) );
	const parents = new Set( found.map( ( x ) => x.group.parentKey ) );
	const parent = 1 === parents.size ? m.byKey[ [ ...parents ][ 0 ] ] : null;
	const amount = new RegExp( money );
	const named = ( text, list ) => ( list || [] ).filter( ( n ) => n && text.includes( n ) ).length >= 2;
	const groups = [];
	for ( const g of parent ? m.els.filter( ( e ) => e.parentKey === parent.key && shown( e ) ) : m.els.filter( ( e ) => found.some( ( x ) => x.group === e ) ) ) {
		const hit = found.find( ( x ) => x.group === g );
		if ( hit ) {
			groups.push( { kind: 'facet', group: g, label: hit.label, facet: hit.facet } );
			continue;
		}
		// Another group of the rail: its label is its first shown element (in the draft's order) with words of its own.
		const label = m.els.find( ( e ) => shown( e ) && squash( m.words( e ) ) && ( e === g || under( e, g ) ) );
		const text = String( g.allText ?? '' );
		const kind = amount.test( text ) ? 'price' : named( text, filters.brands ) ? 'brand' : named( text, filters.categories ) ? 'category' : null;
		kind ? groups.push( { kind, group: g, label } ) : notes.push( `the rail's group ${ g.key }${ label ? ` "${ squash( m.words( label ) ) }"` : '' } filters nothing the catalogue holds, so it is not placed` );
	}
	// A group is open when it shows anything beside the child holding its label.
	const open = ( x ) => m.els.some( ( c ) => c.parentKey === x.group.key && shown( c ) && ! ( c === x.label || under( x.label, c ) ) );
	const checkboxes = ( x ) => [ ...m.els.filter( ( c ) => under( c, x.group ) ), ...body( x ) ].some( ( c ) => shown( c ) && 'input' === c.tag && 'checkbox' === attr( c, 'type' ).toLowerCase() );
	const copy = ( n ) => ( { name: n.name, attributes: { ...( n.attributes || {} ) }, innerBlocks: ( n.innerBlocks || [] ).map( copy ) } );
	// How the draft draws a group (F-32), read from what it shows: the row holding its label, the numbers beside the label
	// and beside its options, a text box above its options, and a one-choice row whose first option is no term (an "all").
	const labelRow = ( x ) => ancestors( x.label ).find( ( a ) => a.parentKey === x.group.key ) || x.label;
	const isNumber = ( c ) => /^\(?\d+\)?$/.test( squash( m.words( c ) ) );
	// What the draft shows in a facet's group closed at rest once it is opened: in each state the inventory read, the options are the
	// elements in the rail whose words are two or more of the facet's terms, and the body is what the state adds beside them. A state's
	// records hold only what it adds and a list is numbered from the top of each read, so an element's place is followed through the
	// state's own records and never through the element that has its parent's key at rest.
	const states = new Map();
	( m.revealed || [] ).filter( shown ).forEach( ( e ) => states.set( revealId( e.reveal ), [ ...( states.get( revealId( e.reveal ) ) || [] ), e ] ) );
	const added = new Map( ( m.revealed || [] ).map( ( e ) => [ e.key, e ] ) );
	const inRail = ( key, seen = [] ) => key === rail.key || ( !! key && ! seen.includes( key ) && inRail( ( m.byKey[ key ] ?? added.get( key ) )?.parentKey, [ ...seen, key ] ) );
	const groupKeys = new Set( groups.map( ( x ) => x.group.key ) );
	const views = [ ...states.values() ].map( ( records ) => {
		const own = new Map( records.map( ( e ) => [ e.key, e ] ) );
		// The element's highest ancestor the state adds within its group: what that hangs from (`from`) is the element's place.
		const top = ( e ) => {
			let at = e;
			while ( own.has( at.parentKey ) && ! groupKeys.has( at.parentKey ) ) {
				at = own.get( at.parentKey );
			}
			return at;
		};
		return records.map( ( e ) => ( { e, top: top( e ).key, from: top( e ).parentKey } ) ).filter( ( v ) => inRail( v.from ) );
	} );
	// One state for an element two states show (a phone's drawer, open, with the group open in it): both together where they agree.
	const bothStates = ( a, b ) => ( a.component === b.component && Object.keys( b.keys ).every( ( k ) => ! ( k in a.keys ) || stable( a.keys[ k ] ) === stable( b.keys[ k ] ) ) ? { component: a.component, keys: { ...a.keys, ...b.keys } } : a );
	const openedBody = ( x ) => {
		const terms = new Set( ( x.facet?.terms || [] ).map( ( t ) => squash( t.name ) ) );
		const seen = new Map();
		for ( const view of views ) {
			const options = view.filter( ( { e, from } ) => terms.has( squash( m.words( e ) ) ) && ( from === x.group.key || ! groupKeys.has( from ) ) );
			for ( const place of new Set( options.map( ( o ) => o.from ) ) ) {
				const words = new Set( options.filter( ( o ) => o.from === place ).map( ( o ) => squash( m.words( o.e ) ) ) );
				words.size >= 2 && view.filter( ( v ) => v.from === place && v.top !== labelRow( x ).key ).forEach( ( { e } ) => seen.set( e.key, seen.has( e.key ) ? { ...seen.get( e.key ), reveal: bothStates( seen.get( e.key ).reveal, e.reveal ) } : e ) );
			}
		}
		return [ ...seen.values() ];
	};
	const body = ( x ) => ( open( x ) ? m.els.filter( ( c ) => shown( c ) && c !== x.group && under( c, x.group ) && ! under( c, labelRow( x ) ) ) : openedBody( x ) );
	// Where Fill reads a node's look: at an element of the resting view by its key, at one only an opened view shows in that state.
	const readAt = ( e ) => ( e.reveal ? { draftRef: m.tplFinder( e ), draftFingerprint: m.fingerprint( e ), draftReveal: { component: e.reveal.component, keys: e.reveal.keys } } : { draftKey: e.key } );
	const headCount = ( x ) => m.els.some( ( c ) => shown( c ) && under( c, labelRow( x ) ) && isNumber( c ) );
	const optionCounts = ( x ) => body( x ).filter( isNumber ).length >= 2;
	const searchBox = ( x ) => body( x ).find( ( c ) => 'input' === c.tag && [ '', 'text', 'search' ].includes( attr( c, 'type' ).toLowerCase() ) ) || null;
	const segmented = ( x ) => {
		const options = body( x ).filter( ( c ) => 'button' === c.tag );
		const terms = new Set( ( x.facet?.terms || [] ).map( ( t ) => squash( t.name ) ) );
		return options.length >= 3 && ! terms.has( squash( m.words( options[ 0 ] ) ) ) && options.slice( 1 ).every( ( o ) => terms.has( squash( m.words( o ) ) ) );
	};
	const heading = ( x, swatches ) => ( {
		name: rule.heading.block,
		attributes: { ...rule.heading.attributes, content: squash( m.words( x.label ) ), className: [ rule.heading.className, open( x ) && rule.heading.openClass, swatches && rule.heading.swatchClass, headCount( x ) && rule.heading.countClass, 'facet' === x.kind && segmented( x ) && rule.heading.segmentedClass ].filter( Boolean ).join( ' ' ) },
		innerBlocks: [],
		draftKey: x.label.key,
	} );
	// The group's search box: the draft's text box above its options, narrowing them (searchMode attribute-chips, shown at once).
	const searchOf = ( x, filter ) => {
		const box = rule.search ? searchBox( x ) : null;
		if ( ! box ) {
			return null;
		}
		const placeholder = attr( box, 'placeholder' );
		return { name: rule.search.block, attributes: { ...rule.search.attributes, ...( placeholder ? { placeholder } : {} ), ...( filter.attributes.taxonomy ? { taxonomy: filter.attributes.taxonomy } : {} ) }, innerBlocks: [], ...readAt( box ), ...( x.facet ? { facet: x.facet.slug } : {} ) };
	};
	// What a group shows that is none of its parts: `lines`, words outside every control, each the outermost element saying them, and
	// `controls`, the words of buttons and links that name nothing the group filters by. The choices are the controls, the names the
	// group filters by, and the words beside a tick box; a price's amounts and what stands beside them are its slider's.
	const isControl = ( e ) => [ 'button', 'a', 'label', 'input', 'select', 'option', 'textarea' ].includes( e.tag ) || !! handlerOf( e );
	const others = ( x ) => {
		const list = body( x );
		const here = new Map( list.map( ( e ) => [ e.key, e ] ) );
		const above = ( e ) => ( here.has( e.parentKey ) ? [ here.get( e.parentKey ), ...above( here.get( e.parentKey ) ) ] : [] );
		const beside = ( e ) => list.filter( ( b ) => b !== e && b.parentKey === e.parentKey );
		const names = new Set( { facet: ( x.facet?.terms || [] ).map( ( t ) => t.name ), brand: filters.brands, category: filters.categories }[ x.kind ]?.map( squash ) );
		const said = ( e ) => squash( m.words( e ) );
		const isName = ( e ) => names.has( said( e ).replace( /\s*\(?\d+\)?$/, '' ) );
		const isOwn = ( e ) => isName( e ) || isNumber( e ) || ( 'price' === x.kind && [ e, ...beside( e ) ].some( ( b ) => amount.test( said( b ) ) ) ) || [ 'checkbox', 'radio' ].includes( attr( list[ list.indexOf( e ) - 1 ] ?? {}, 'type' ).toLowerCase() );
		const worded = list.filter( ( e ) => /\p{L}/u.test( said( e ) ) && ! isOwn( e ) );
		const lines = worded.filter( ( e ) => ! [ e, ...above( e ) ].some( isControl ) );
		return {
			lines: lines.filter( ( e ) => ! above( e ).some( ( a ) => lines.includes( a ) ) ),
			controls: 'price' === x.kind || segmented( x ) ? [] : worded.filter( ( e ) => ! lines.includes( e ) && ! [ e, ...above( e ) ].some( ( a ) => 'label' === a.tag ) ).map( said ),
		};
	};
	const esc = ( text ) => text.replace( /&/g, '&amp;' ).replace( /</g, '&lt;' );
	const linesOf = ( x ) => {
		const { lines, controls } = others( x );
		controls.length && notes.push( `the rail's group ${ x.group.key } "${ squash( m.words( x.label ) ) }" shows ${ controls.map( ( t ) => `"${ t }"` ).join( ', ' ) }, no choice the catalogue holds, so not placed` );
		return lines.map( ( e ) => ( { name: 'sgs/text', attributes: { text: esc( squash( e.allText ?? m.words( e ) ) ) }, innerBlocks: [], ...readAt( e ) } ) );
	};
	const shaped = ( x, filter ) => {
		const search = searchOf( x, filter );
		// Counts are read where the draft shows the group's options, at rest or opened: a group it never shows open is no evidence.
		const counts = 'price' !== x.kind && body( x ).length && 'showCounts' in ( filter.attributes || {} ) ? { showCounts: optionCounts( x ) } : {};
		return { ...filter, attributes: { ...filter.attributes, ...counts }, innerBlocks: [ ...( search ? [ search ] : [] ), ...filter.innerBlocks, ...linesOf( x ) ] };
	};
	const filterOf = ( x ) => {
		if ( 'facet' !== x.kind ) {
			return shaped( x, copy( rule.groups[ x.kind ] ) );
		}
		const style = rule.displayStyles[ checkboxes( x ) ? 'checkbox' : 'choice' ];
		return { ...shaped( x, { ...copy( rule.groups.facet ), attributes: { ...rule.groups.facet.attributes, displayStyle: style }, innerBlocks: [ { name: style, attributes: {}, innerBlocks: [] } ] } ), facet: x.facet.slug };
	};
	const inner = [ { ...copy( rule.filters ), innerBlocks: [ ...copy( rule.filters ).innerBlocks, ...groups.flatMap( ( x ) => [ heading( x, x.facet?.terms?.some( ( t ) => t.swatch ) ), filterOf( x ) ] ) ] } ];
	const said = groups.map( ( x ) => ( x.facet ? `${ x.facet.label } (attribute ${ x.facet.slug })` : `${ squash( m.words( x.label ) ) } (${ x.kind })` ) );
	return { key: rail.key, attributes: { ...rule.attributes }, ...( rule.ownAlternativeBelow ? { ownAlternativeBelow: { ...rule.ownAlternativeBelow } } : {} ), inner, groups: groups.map( ( x ) => ( { kind: x.kind, key: x.group.key, label: x.label.key, ...( x.facet ? { facet: x.facet.slug } : {} ) } ) ), notes, reason: `${ rule.reason } (${ groups.length } group(s): ${ said.join( ', ' ) })` };
}

// The blocks of a filtered list's "nothing matches" message: the draft's sentence and its button, which clears the filters
// whose state it sets back (every filter where it names none of them). The address is one the plugin turns into the page's own
// without those filters (includes/product-filter-clear-links.php). A list with no message in the draft gets the plain sentence.
function emptyWords( state, facets ) {
	const centre = { desktop: 'center' };
	const esc = ( s ) => String( s ).replace( /&/g, '&amp;' ).replace( /</g, '&lt;' );
	if ( ! state ) {
		return [ { name: 'sgs/text', attributes: { text: PLAIN_EMPTY.text, textAlign: centre }, innerBlocks: [] } ];
	}
	const cleared = ( facets || [] ).filter( ( f ) => state.clears.includes( f.key ) ).map( ( f ) => ( 'price' === f.kind ? 'price' : f.slug ) );
	const url = `#clear-${ cleared.join( ',' ) || 'filters' }`;
	const text = state.inline ? `${ esc( state.text ) } <a href="${ url }">${ esc( state.action ) }</a>` : esc( state.text );
	return [
		{ name: 'sgs/text', attributes: { text, textAlign: centre, ...state.look.text, ...state.look.link }, innerBlocks: [] },
		...( state.inline ? [] : [ { name: 'sgs/button', attributes: { label: state.action, url }, innerBlocks: [] } ] ),
	];
}

// A page's own filtered product list (lib/skeleton-rules.mjs places its chips as WooCommerce filters and marks each
// `narrowsListing`, the key of the element holding the product cards). WooCommerce's filters count and filter only the product
// collection they sit in, so: the listing becomes the collection's product template (the first card, bound to the loop's
// product) and its no-results block (the draft's own "nothing matches" sentence), and the run of sibling blocks from the first
// filter to the list goes inside one filterable product collection. `rule`: rules.commerceRegion.roles.shop (the collection's
// block and settings); `source`: the draft file; `facets`: the catalogue's filters. Returns { skeleton, run, notes, problems }; the marks are always removed.
export function listPass( { skeleton, inventory, source = null, rule, facets = [] } ) {
	const walk = ( list ) => ( list || [] ).flatMap( ( n ) => [ n, ...walk( n.innerBlocks ) ] );
	const key = walk( skeleton ).find( ( n ) => n.narrowsListing )?.narrowsListing;
	if ( ! key ) {
		return { skeleton, run: null, notes: [], problems: [] };
	}
	const pathTo = ( list, test, at = [] ) => ( list || [] ).flatMap( ( n, i ) => [ ...( test( n ) ? [ [ ...at, i ] ] : [] ), ...pathTo( n.innerBlocks, test, [ ...at, i ] ) ] );
	const clean = ( list ) => list.map( ( { narrowsListing, ...n } ) => ( { ...n, ...( n.innerBlocks ? { innerBlocks: clean( n.innerBlocks ) } : {} ) } ) );
	const tree = structuredClone( skeleton );
	const listing = walk( tree ).find( ( n ) => key === n.draftRef?.tpl );
	const cards = listing?.innerBlocks || [];
	if ( ! rule || ! cards.length || cards.some( ( c ) => 'sgs/product-card' !== c.name ) ) {
		return { skeleton: clean( skeleton ), run: null, notes: [], problems: [ `the page's filters narrow the list at ${ key }, which is not a list of product cards, so no product collection holds them and they show nothing` ] };
	}
	const paths = pathTo( tree, ( n ) => n.narrowsListing || n === listing );
	const elements = inventory?.elements || [];
	const items = elements.filter( ( e ) => e.parentKey === key );
	const top = items[ 0 ]?.box?.[ 1440 ]?.y;
	const row = items.filter( ( e ) => null != top && e.box?.[ 1440 ]?.y === top ).length;
	const list = items[ 0 ]?.membership?.find( ( x ) => 'sc-for' === x.kind )?.list ?? null;
	const state = emptyStateOf( { source, list: list?.replace( /[{}\s]/g, '' ) } );
	const centre = { desktop: 'center' };
	const none = { name: 'woocommerce/product-collection-no-results', attributes: {}, innerBlocks: [ { name: 'sgs/container', attributes: { tagName: 'div', layout: 'flex', flexDirection: 'column', alignItems: centre, ...state?.look.box }, innerBlocks: emptyWords( state, facets ) } ] };
	// One card stands for every product the list shows: it names no product of its own (the collection gives it one).
	const { productId, ...bound } = cards[ 0 ].attributes || {};
	const card = { ...cards[ 0 ], attributes: bound, itemTemplate: true, eachRecord: true };
	const template = { name: 'woocommerce/product-template', attributes: {}, draftRef: listing.draftRef, ...( listing.draftFingerprint ? { draftFingerprint: listing.draftFingerprint } : {} ), innerBlocks: [ card ] };
	for ( const k of Object.keys( listing ) ) {
		delete listing[ k ];
	}
	Object.assign( listing, template );
	const attributes = structuredClone( rule.attributes || {} );
	attributes.query = { ...attributes.query, inherit: false, filterable: true, postType: 'product', order: 'asc', orderBy: 'menu_order', offset: 0, pages: 0 };
	row > 0 && attributes.displayLayout && ( attributes.displayLayout.columns = row );
	// The nearest block list holding every filter and the list, and the run of its blocks that does.
	let depth = 0;
	while ( paths.every( ( p ) => p.length > depth + 1 && p[ depth ] === paths[ 0 ][ depth ] ) ) {
		depth++;
	}
	const holder = paths[ 0 ].slice( 0, depth ).reduce( ( l, i ) => l[ i ].innerBlocks, tree );
	const at = paths.map( ( p ) => p[ depth ] );
	const first = Math.min( ...at );
	const last = Math.max( ...at );
	// The product list itself sits beside the empty state inside the collection, so the pair takes the list's place.
	const place = ( l ) => l.flatMap( ( n ) => ( n === listing ? [ n, none ] : [ { ...n, ...( n.innerBlocks ? { innerBlocks: place( n.innerBlocks ) } : {} ) } ] ) );
	const inside = place( holder.slice( first, last + 1 ) );
	holder.splice( first, last - first + 1, { name: rule.block, attributes, innerBlocks: inside } );
	return { skeleton: clean( tree ), run: { id: 'filtered-list', block: rule.block, at: key, run: [ key ] }, notes: [ `the page's filtered product list at ${ key } is one filterable product collection holding its filters` ], problems: [] };
}
