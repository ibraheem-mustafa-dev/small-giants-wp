// The draft elements of the shop parts (Spec 48 FR-48-60 to FR-48-62), found by their locators and given to Fill to read (a pass of the
// one deriver, lib/part-derive.mjs::deriveTargets).
// `build/shop-parts.json` carries, for each part, the template key (`<dc>/<data-dc-tpl>`, lib/fact-key.mjs::templateKey) of
// every draft element its units were found on. A part whose home settings paint one framework part (the settings' shared
// DB css_element: the basket line's thumbnail, the sticky bar) has a calibrated slot on the block (the exact slot, `:nth-of-type` steps kept, lib/fill-part-pairing.mjs::exactHome: each copy of a repeated part has its own);
// the part's located element (its one locator, else the deepest element ancestor all its locators share: a bar whose
// units are its price text and its button is the bar) becomes the measuring target of that slot on every node of the block, so the resting pass
// writes its style values to the settings of that part like any other target. A part the block draws twice is measured on the copy
// outside any other part's box (outsideCopy). A part whose settings paint no part, or
// several, or whose element the fact record has no instance for, is a note naming why it is not measured.
import { attrsFor } from './db.mjs';
import { exactHome } from './fill-part-pairing.mjs';
import { servedKey } from './key-space.mjs';
import { parseInstanceKey } from './fact-key.mjs';
import { readLocators } from './fill-part-look-modes.mjs';

// Whether a locator (or any alternative or sub-locator inside it) matches the elements a shop part's record locates.
const namesShopPart = ( loc, id ) => !! loc && 'object' === typeof loc && ( id === loc.shopPart || Object.values( loc ).some( ( v ) => namesShopPart( v, id ) ) );

// The framework part a record part's home settings paint: { element } when exactly one DB css_element (not the wrapper, not
// a state) is shared by them, else { why }. A part whose settings (its words, its style choice, a price switch) paint no part of
// their own is the part the block's part-look locators (data/part-locators.json, the group of the block's surface) say the shop part
// is: the one part whose locator is the shop part's elements, when the block's database has settings for it.
export function partElement( db, part, locators = readLocators() ) {
	const names = new Set( part.home?.settings || [] );
	const blockRows = attrsFor( db, part.home?.block );
	const rows = blockRows.filter( ( r ) => names.has( r.attr_name ) && r.css_element && 'wrapper' !== r.css_element && ! r.css_state );
	const elements = [ ...new Set( rows.map( ( r ) => r.css_element ) ) ].sort();
	if ( 1 === elements.length ) {
		return { element: elements[ 0 ] };
	}
	// A part whose settings paint no part of their own (its words, a switch) names the block part it is, `home.part` (data/shop-part-vocab.json),
	// where the block's database has settings for that part.
	if ( ! elements.length && part.home?.part ) {
		const named = 'wrapper' !== part.home.part && blockRows.some( ( r ) => part.home.part === r.css_element && ! r.css_state );
		return named ? { element: part.home.part } : { why: `its home part ${ part.home.part } is not a part ${ part.home.block } paints` };
	}
	if ( ! elements.length ) {
		const groups = new Set( Object.values( locators?.surfaces || {} ).filter( ( surface ) => surface.block === part.home?.block ).map( ( surface ) => surface.group ) );
		const painted = new Set( blockRows.filter( ( r ) => r.css_element && 'wrapper' !== r.css_element && ! r.css_state ).map( ( r ) => r.css_element ) );
		const located = [ ...groups ].flatMap( ( g ) => Object.entries( locators.groups?.[ g ]?.parts || {} ) ).filter( ( [ name, loc ] ) => painted.has( name ) && namesShopPart( loc, part.id ) ).map( ( [ name ] ) => name );
		if ( 1 === new Set( located ).size ) {
			return { element: located[ 0 ] };
		}
	}
	return { why: elements.length ? `its settings paint several parts (${ elements.join( ', ' ) })` : 'none of its settings paints a part of the block' };
}

// The template key of the draft element a part's locators locate: the one locator, else the deepest ancestor in the fact
// record's template ancestry (the element itself, then its parentChain) that every locator shares and that is an element,
// not an sc-if or sc-for wrapper. `others`: the template keys of other parts of the surface, which a shared ancestor must not
// hold: an element that also holds another part (the option pickers' ancestor that also holds the add-to-basket button) is not
// this part's own, and measuring it would write the other part's look to this part's settings. Returns { key } or { why }.
const WRAPPERS = new Set( [ 'sc-if', 'sc-for' ] );
export function locatedElement( facts, locators, others = [] ) {
	if ( 1 === locators.length ) {
		return { key: locators[ 0 ] };
	}
	const chainOf = ( k ) => {
		const t = facts?.elements?.[ k ]?.template;
		return t ? [ k, ...( t.parentChain || [] ) ] : null;
	};
	const missing = locators.filter( ( k ) => ! chainOf( k ) );
	if ( missing.length ) {
		return { why: `the fact record has no template ancestry for ${ missing.join( ', ' ) }, so the element its ${ locators.length } locators share is unknown` };
	}
	const chains = locators.map( chainOf );
	const holdsOther = ( k ) => others.find( ( o ) => o === k || ( facts?.elements?.[ o ]?.template?.parentChain || [] ).includes( k ) );
	const shared = chains[ 0 ].filter( ( k ) => chains.every( ( c ) => c.includes( k ) ) && ! WRAPPERS.has( facts.elements[ k ]?.template?.tag ) );
	const own = shared.find( ( k ) => ! holdsOther( k ) );
	if ( own ) {
		return { key: own };
	}
	return shared.length ? { why: `the only element its locators ${ locators.join( ', ' ) } share (${ shared[ 0 ] }) also holds ${ holdsOther( shared[ 0 ] ) }, another part of the surface` } : { why: `its locators ${ locators.join( ', ' ) } share no ancestor element` };
}

// The served-space instance key of a template key: the fact record's first instance (lowest copy) of that element, in the
// served draft's key space. Null when the record has none.
export function instanceOf( facts, key, rootComponent ) {
	const list = ( facts?.elements?.[ key ]?.instances || [] ).map( ( i ) => i.key ).filter( ( k ) => parseInstanceKey( k ) );
	list.sort( ( a, b ) => parseInstanceKey( a ).copy - parseInstanceKey( b ).copy );
	return list.length ? servedKey( list[ 0 ], rootComponent ) : null;
}

// A block can draw one part twice (the add-to-basket button in the column and again in the phone basket bar). A slot inside
// another part's box is that box's copy of the part: the draft element is then measured on the copy outside the box, an
// element the calibration drew with the same tag and all the slot's classes. The slot stays when there is no such copy, or
// when `within( box part )` says the draft element lies inside that other part too.
export function outsideCopy( db, block, cal, element, slot, within = () => false ) {
	const others = [ ...new Set( attrsFor( db, block ).map( ( r ) => r.css_element ).filter( ( e ) => e && 'wrapper' !== e && element !== e ) ) ];
	const holders = others.map( ( e ) => ( { element: e, box: exactHome( db, block, cal, e ) } ) ).filter( ( h ) => h.box && slot.startsWith( `${ h.box } > ` ) && ! within( h.element ) );
	const classes = cal?.pathClasses?.[ slot ] || [];
	if ( ! holders.length || ! classes.length ) {
		return slot;
	}
	const tagOf = ( path ) => path.split( ' > ' ).pop().split( /[.:#]/ )[ 0 ];
	const copy = Object.entries( cal.pathClasses ).find( ( [ path, own ] ) => ! holders.some( ( h ) => path === h.box || path.startsWith( `${ h.box } > ` ) ) && tagOf( path ) === tagOf( slot ) && classes.every( ( c ) => own.includes( c ) ) );
	return copy ? copy[ 0 ] : slot;
}

// Adds the located parts' targets to the surface's nodes, in place. record: the shop parts record; nodes: skeletonNodes;
// calFor( block ): the block's calibration. Returns { added: [ { part, node, slot, finder } ], notes }.
export function shopPartTargets( { record, nodes, facts, rootComponent, db, calFor } ) {
	const out = { added: [], notes: [] };
	for ( const s of record?.surfaces || [] ) {
		for ( const part of s.parts || [] ) {
			const block = part.home?.block;
			if ( 'setting' !== part.home?.type || ! block || ! ( part.locators || [] ).length ) {
				continue;
			}
			const homes = nodes.filter( ( n ) => n.name === block );
			if ( ! homes.length ) {
				continue;
			}
			const named = partElement( db, part );
			if ( ! named.element ) {
				out.notes.push( `shop part ${ part.id } (${ s.kind }): ${ named.why }, so its draft elements are not measured` );
				continue;
			}
			const mine = new Set( part.locators );
			const located = locatedElement( facts, part.locators, ( s.parts || [] ).filter( ( p ) => p !== part ).flatMap( ( p ) => p.locators || [] ).filter( ( k ) => ! mine.has( k ) ) );
			if ( ! located.key ) {
				out.notes.push( `shop part ${ part.id } (${ s.kind }): ${ located.why }, so the ${ named.element } part of ${ block } is not measured` );
				continue;
			}
			const key = located.key;
			const instance = instanceOf( facts, key, rootComponent );
			if ( ! instance ) {
				out.notes.push( `shop part ${ part.id } (${ s.kind }): the fact record has no instance of ${ key }, so the ${ named.element } part of ${ block } is not measured` );
				continue;
			}
			const cal = calFor( block );
			const home = exactHome( db, block, cal, named.element );
			if ( ! home ) {
				out.notes.push( `shop part ${ part.id } (${ s.kind }): the calibration of ${ block } has no slot for its ${ named.element } part` );
				continue;
			}
			const chain = [ key, ...( facts?.elements?.[ key ]?.template?.parentChain || [] ) ];
			const within = ( element ) => ( record.surfaces || [] ).flatMap( ( x ) => x.parts || [] ).some( ( p ) => p !== part && block === p.home?.block && element === partElement( db, p ).element && ( p.locators || [] ).some( ( k ) => k !== key && chain.includes( k ) ) );
			const slot = outsideCopy( db, block, cal, named.element, home, within );
			for ( const n of homes ) {
				if ( n.targets.some( ( t ) => t.slot === slot ) ) {
					continue;
				}
				const finder = { tpl: instance };
				n.targets.push( { id: `${ n.index }:${ slot }`, index: n.index, slot, finder, scoped: true, shopPart: part.id } );
				out.added.push( { part: part.id, node: n.index, slot, finder } );
			}
		}
	}
	return out;
}
