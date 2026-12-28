// One draft element is read by one block (Spec 48 §3.4): a skeleton in which two nodes of different block types name the same
// draft element as their own (`draftRef.tpl`) draws that element twice. Copies of one block are no fault: a loop's copies each
// have their own element key, and a width variant is the same block read at the same element. A body a rule gives its host on
// purpose (rules.wrappedWords: the host draws the box, its one text child holds the element's words) is `sanctioned`. Two nodes
// shown at no width in common (`widthShown`, their own or an ancestor's) are two drawings of the element, one per width.
//
// doubleClaims( skeleton, { sanctioned( host, child ) -> bool } ) -> [ problem text ], one per element, naming the element, both
// blocks and both node paths.

// Every node that names a draft element as its own, with its path in the tree (child indexes joined by "/") and its parent node.
function claims( tree ) {
	const out = new Map();
	const walk = ( list, path, parent, inherited ) => ( list || [] ).forEach( ( n, i ) => {
		const at = [ ...path, i ];
		const key = n?.draftRef?.tpl;
		const shown = n?.widthShown ?? inherited;
		const claim = { block: n.name, path: at.join( '/' ), node: n, parent, shown };
		'string' === typeof key && ( out.get( key )?.push( claim ) ?? out.set( key, [ claim ] ) );
		walk( n?.innerBlocks, at, n, shown );
	} );
	walk( Array.isArray( tree ) ? tree : [ tree ], [], null );
	return out;
}

export function doubleClaims( tree, { sanctioned = () => false } = {} ) {
	const problems = [];
	for ( const [ key, nodes ] of claims( tree ) ) {
		const first = nodes[ 0 ];
		// The nodes are in document order, so a host comes before its body.
		// A host flagged `draftSharedBox` shares its element with a node anywhere inside it (a filter sits under its wrapper).
		const share = ( a, b ) => ( b.parent === a.node || ( true === a.node.draftSharedBox && b.path.startsWith( `${ a.path }/` ) ) ) && sanctioned( a.node, b.node );
		const apart = ( a, b ) => !! a.shown && !! b.shown && ! a.shown.some( ( w ) => b.shown.includes( w ) );
		const other = nodes.find( ( n ) => n.block !== first.block && ! share( first, n ) && ! apart( first, n ) );
		other && problems.push( `${ key }: one draft element is read by two blocks, ${ first.block } (node ${ first.path }) and ${ other.block } (node ${ other.path }): one block must own it` );
	}
	return problems;
}
