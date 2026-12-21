// The one target that holds a draft element's motion (Spec 48 FR-48-78). Several of a block's targets can resolve to one
// draft element: the drawer panel is the block's root and its body part at once, a looped list's first <a> is the root, the
// item and the item link at once. The draft animates that one element, so its records, hover and sample belong to one target
// and the others hold none (a second copy makes the part, a child of the root, travel twice, or moves a whole list).
//
// The owner is the block's root when no target of the group is a repeated copy (a slot that names its element by position,
// `:nth-of-type` or `:nth-child`): the root is the box that holds the parts, so the element is the root's. When the slot
// names a repeated copy, the root holds every copy and cannot be that one element; the copy that is the element is the
// innermost of them (the link inside the row), and the outer rows take none.

const POSITIONAL = /:nth-(?:of-type|child)\(/;
const depth = ( slot ) => String( slot ).split( /\s*[>+~]\s*|\s+/ ).filter( Boolean ).length;

// The target id that owns each draft element key shared by two or more of a node's targets: Map( key -> id ).
// keyOf( target ): the target's draft element key, or null.
export function homeTargets( targets, keyOf ) {
	const groups = new Map();
	for ( const t of targets ) {
		const key = keyOf( t );
		key && groups.set( key, [ ...( groups.get( key ) ?? [] ), t ] );
	}
	const owners = new Map();
	for ( const [ key, group ] of groups ) {
		if ( group.length < 2 ) {
			continue;
		}
		const copies = group.filter( ( t ) => t.slot && POSITIONAL.test( t.slot ) );
		const root = group.find( ( t ) => ! t.slot );
		// A part read at the element of another part for the layout of the parts inside it alone (`sharedWith`, the menu button's bar
		// stack, lib/part-derive.mjs::deriveSlotTargets) holds none of the element's motion: the part it is shared with does.
		const sharer = group.find( ( t ) => group.some( ( o ) => o.sharedWith && o.sharedWith === t.slot ) );
		const owner = copies.length ? copies.sort( ( a, b ) => depth( b.slot ) - depth( a.slot ) )[ 0 ] : root ?? sharer;
		owner && owners.set( key, owner.id );
	}
	return owners;
}
