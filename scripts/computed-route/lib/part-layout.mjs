// The arrangement of the parts a block prints itself (an order row, the order page, a step), read from where the draft draws them. Pure:
// boxes in, an arrangement tree and CSS declarations out. lib/fill-part-layout.mjs feeds it the located parts and writes the result.
//
// A tree is a part name, or { dir: 'row' | 'col', kids: [ tree ], box } (a kid is { name, box } for a part). arrange() reads one from boxes by cutting
// the space between them, the widest cut first; signature() is its shape without sizes, so a draft arrangement equal to the block's own writes nothing.
const TOL = 2;
// A located box's place is read to the whole pixel, so a space between two of them is stated as one.
const px = ( n ) => ( Math.round( n ) ? `${ Math.round( n ) }px` : '0' );
export const marginOf = ( top, left ) => ( '0' === px( top ) && '0' === px( left ) ? '0' : `${ px( top ) } 0 0 ${ px( left ) }` );
// The space between two parts of one row past which they are pushed apart, not set a distance apart.
const PUSHED = 40;
const near = ( a, b ) => Math.abs( a - b ) <= TOL;
export const around = ( boxes ) => {
	const x = Math.min( ...boxes.map( ( b ) => b.x ) );
	const y = Math.min( ...boxes.map( ( b ) => b.y ) );
	return { x, y, w: Math.max( ...boxes.map( ( b ) => b.x + b.w ) ) - x, h: Math.max( ...boxes.map( ( b ) => b.y + b.h ) ) - y };
};

// The groups the items fall into along an axis where clear space (or a shared edge) parts them, with the widest of those spaces.
function cutsAlong( items, at, size ) {
	const sorted = [ ...items ].sort( ( a, b ) => a.box[ at ] - b.box[ at ] );
	const groups = [ [ sorted[ 0 ] ] ];
	let end = sorted[ 0 ].box[ at ] + sorted[ 0 ].box[ size ];
	let widest = -Infinity;
	for ( const item of sorted.slice( 1 ) ) {
		const space = item.box[ at ] - end;
		if ( space >= -TOL ) {
			groups.push( [] );
			widest = Math.max( widest, space );
		}
		groups.at( -1 ).push( item );
		end = Math.max( end, item.box[ at ] + item.box[ size ] );
	}
	return { groups, widest };
}

// The element holding every one of these items in the draft, as the path they share (an item's `keys` are its elements' paths), or null.
function holderOf( items ) {
	const paths = items.flatMap( ( i ) => i.keys || [] ).map( ( k ) => String( k ).split( '>' ) );
	const short = Math.min( ...paths.map( ( p ) => p.length - 1 ) );
	let n = 0;
	while ( n < short && paths.every( ( p ) => p[ n ] === paths[ 0 ][ n ] ) ) {
		n++;
	}
	return paths.length && n ? `${ paths[ 0 ].slice( 0, n ).join( '>' ) }>` : null;
}

// Lines cut one under the other, less a cut through a column: where the part under a line stands in the same element of the draft as some of that
// line's parts and not as the others, it goes on from its own column (a link under the taller of two columns) and is no line of its own.
function wholeColumns( groups ) {
	return groups.reduce( ( out, group ) => {
		const line = out.at( -1 );
		const held = ( line || [] ).filter( ( i ) => ( i.keys || [] ).length && holderOf( [ i, ...group ] ) );
		const deep = ( i ) => holderOf( [ i, ...group ] ).length;
		const own = held.filter( ( i ) => deep( i ) === Math.max( ...held.map( deep ) ) );
		const whole = line && own.length && own.length < line.length && group.every( ( i ) => ( i.keys || [] ).length );
		whole && cutsAlong( [ ...line, ...group ], 'x', 'w' ).groups.length > 1 ? line.push( ...group ) : out.push( [ ...group ] );
		return out;
	}, [] );
}

// The arrangement of [ { name, box, keys? } ], or null where two of them overlap (one drawn on the other), which no row or column states.
export function arrange( items ) {
	if ( items.length < 2 ) {
		return items[ 0 ] ?? null;
	}
	const across = cutsAlong( items, 'x', 'w' );
	const cuts = cutsAlong( items, 'y', 'h' );
	const down = { ...cuts, groups: wholeColumns( cuts.groups ) };
	const pick = across.groups.length > 1 && ( across.widest > down.widest || 1 === down.groups.length ) ? [ 'row', across ] : ( down.groups.length > 1 ? [ 'col', down ] : ( across.groups.length > 1 ? [ 'row', across ] : null ) );
	const kids = pick?.[ 1 ].groups.map( arrange );
	return ! kids || kids.includes( null ) ? null : { dir: pick[ 0 ], kids, box: around( items.map( ( i ) => i.box ) ) };
}

// A stated tree ([ 'row' | 'col', ...kids ], a kid being a part name or a tree) less the parts not drawn, in the form arrange() gives.
export function statedTree( tree, has ) {
	if ( 'string' === typeof tree ) {
		return has( tree ) ? { name: tree } : null;
	}
	const [ dir, ...rest ] = tree;
	const kids = rest.map( ( k ) => statedTree( k, has ) ).filter( Boolean ).flatMap( ( k ) => ( k.dir === dir ? k.kids : [ k ] ) );
	return kids.length > 1 ? { dir, kids } : kids[ 0 ] ?? null;
}
export const signature = ( t ) => ( ! t ? '' : ( t.name ?? `${ t.dir }(${ t.kids.map( signature ).join( ' ' ) })` ) );
export const leaves = ( t ) => ( ! t ? [] : ( t.name ? [ t ] : t.kids.flatMap( leaves ) ) );

const startOf = { row: 'x', col: 'y' };
const sizeOf = { row: 'w', col: 'h' };
// The space before each kid of a node, along its own direction: from the kid before it, or from what the draft draws between the two that the
// block has no part for (`between`, set by settle()).
const spaces = ( n ) => n.kids.slice( 1 ).map( ( k, i ) => Math.max( 0, k.box[ startOf[ n.dir ] ] - Math.max( k.after?.[ n.dir ] ?? -Infinity, n.kids[ i ].box[ startOf[ n.dir ] ] + n.kids[ i ].box[ sizeOf[ n.dir ] ] ) ) );

// Marks on each kid of a column where the last thing drawn above it ends, for the boxes the draft draws that are no part of the block (a line of
// words the block has no setting for), so the space they took is not left as a hole.
export function settle( tree, drawn = [] ) {
	( tree?.kids || [] ).forEach( ( k, i ) => {
		const above = tree.kids[ i - 1 ];
		const from = above && above.box.y + above.box.h;
		const ends = 'col' === tree.dir && above ? drawn.filter( ( d ) => d.y >= from - TOL && d.y + d.h <= k.box.y + TOL && d.x < k.box.x + k.box.w && d.x + d.w > k.box.x ).map( ( d ) => d.y + d.h ) : [];
		ends.length && ( k.after = { col: Math.max( ...ends ) } );
		settle( k, drawn );
	} );
	return tree;
}

// How a box sits across the direction of the box that holds it: against its start, its end, its middle, or filling it.
export function sits( box, hold, at, size ) {
	const before = box[ at ] - hold[ at ];
	const after = hold[ at ] + hold[ size ] - box[ at ] - box[ size ];
	if ( before <= TOL && after <= TOL ) {
		return 'stretch';
	}
	return before <= TOL ? 'start' : ( after <= TOL ? 'end' : ( near( before, after ) ? 'center' : 'start' ) );
}

// A holder of its own inside the arrangement (an element of the block that holds exactly these parts) laid out as a flex line: its
// declarations, and each kid's. `inOrder` is the order the block prints the parts in. `fills`: the line fills what holds it, so a row drawn with
// wide space between its kids is kids pushed to its two ends, not a fixed space.
export function lineCss( node, inOrder, fills = false ) {
	const gaps = spaces( node );
	const apart = fills && 'row' === node.dir && Math.min( ...gaps ) > PUSHED;
	const gap = apart || ! gaps.length ? 0 : Math.min( ...gaps );
	const cross = 'row' === node.dir ? [ 'y', 'h' ] : [ 'x', 'w' ];
	const seats = new Set( node.kids.map( ( k ) => sits( k.box, node.box, ...cross ) ).filter( ( s ) => 'stretch' !== s ) );
	const all = node.kids.map( ( k ) => k.name );
	const moved = JSON.stringify( all ) !== JSON.stringify( inOrder.filter( ( p ) => all.includes( p ) ) );
	const margin = ( extra ) => ( apart || extra <= TOL ? '0' : marginOf( 'row' === node.dir ? 0 : extra, 'row' === node.dir ? extra : 0 ) );
	return {
		own: { display: 'flex', 'flex-direction': 'row' === node.dir ? 'row' : 'column', gap: px( gap ), 'align-items': 1 === seats.size ? { start: 'flex-start', end: 'flex-end', center: 'center' }[ [ ...seats ][ 0 ] ] : ( seats.size ? 'flex-start' : 'stretch' ), 'justify-content': apart ? 'space-between' : 'flex-start' },
		kids: Object.fromEntries( node.kids.map( ( k, i ) => [ k.name, { ...( moved ? { order: String( i + 1 ) } : {} ), margin: margin( i ? gaps[ i - 1 ] - gap : 0 ) } ] ) ),
	};
}

const colsOf = ( n ) => ( n.name ? 1 : ( 'row' === n.dir ? n.kids.reduce( ( t, k ) => t + colsOf( k ), 0 ) : Math.max( ...n.kids.map( colsOf ) ) ) );
const rowsOf = ( n ) => ( n.name ? 1 : ( 'col' === n.dir ? n.kids.reduce( ( t, k ) => t + rowsOf( k ), 0 ) : Math.max( ...n.kids.map( rowsOf ) ) ) );

// Which kids of a row take the room left over in what holds it: every one where they are drawn equally wide and fill it, else the last where the
// row ends short (a name and its badge), else the one before the widest space (words, then a total pushed to the far side), or the widest where
// the spaces are alike (a photo, the words, a price).
export function roomy( node, hold = node.box ) {
	const w = node.kids.map( ( k ) => k.box.w );
	const gaps = spaces( node );
	const after = hold.x + hold.w - node.box.x - node.box.w;
	if ( after > TOL && after > Math.max( ...gaps ) ) {
		return new Set( [ w.length - 1 ] );
	}
	if ( w.every( ( x ) => near( x, w[ 0 ] ) ) ) {
		return new Set( node.kids.keys() );
	}
	const widest = Math.max( ...gaps );
	const others = gaps.filter( ( g ) => g !== widest );
	const pushed = others.length ? widest > 2 * Math.max( ...others ) + TOL : widest > PUSHED;
	return new Set( [ pushed ? gaps.indexOf( widest ) : w.indexOf( Math.max( ...w ) ) ] );
}
const tracksOf = ( n, open, hold ) => {
	if ( n.name ) {
		return [ open ];
	}
	if ( 'col' === n.dir ) {
		const widest = n.kids.reduce( ( a, k ) => ( colsOf( k ) > colsOf( a ) ? k : a ) );
		return tracksOf( widest, open, hold );
	}
	const room = roomy( n, hold );
	return n.kids.flatMap( ( k, i ) => {
		const t = tracksOf( k, false, k.box );
		// Inside the kid that takes the room, its last column is the one that gives way.
		return open && room.has( i ) ? [ ...t.slice( 0, -1 ), true ] : t;
	} );
};
// The line each row of a node starts at, down the page.
const linesOf = ( n ) => ( n.name ? [ n.box.y ] : ( 'col' === n.dir ? n.kids.flatMap( linesOf ) : linesOf( n.kids.reduce( ( a, k ) => ( rowsOf( k ) > rowsOf( a ) ? k : a ) ) ) ) );

// The whole arrangement as one grid on the element that holds it. `content` is that element's own content box. Returns { own, kids }: the
// element's declarations and each part's, where a part spans the cells its place in the tree gives it.
export function gridCss( tree, content = null ) {
	const total = colsOf( tree );
	const held = content ?? tree.box;
	const tracks = tracksOf( tree, true, held );
	const gaps = [];
	const walkGaps = ( n ) => {
		if ( n.kids ) {
			'row' === n.dir && gaps.push( ...spaces( n ) );
			n.kids.forEach( walkGaps );
		}
	};
	walkGaps( tree );
	const gap = gaps.length ? Math.min( ...gaps ) : 0;
	const lines = linesOf( tree );
	const kids = {};
	const put = ( n, at, hold, seat, push ) => {
		if ( n.name ) {
			kids[ n.name ] = {
				'grid-area': `${ at.r } / ${ at.c } / span ${ at.rows } / span ${ at.cols }`,
				'justify-self': sits( n.box, hold, 'x', 'w' ),
				'align-self': seat,
				margin: marginOf( push.y, push.x ),
			};
			return;
		}
		const between = spaces( n );
		if ( 'row' === n.dir ) {
			const room = roomy( n, hold );
			let c = at.c;
			let spare = at.cols - colsOf( n );
			n.kids.forEach( ( k, i ) => {
				const extra = room.has( i ) ? spare : 0;
				spare -= extra;
				const cols = colsOf( k ) + extra;
				const next = n.kids[ i + 1 ];
				// The room a kid has runs to the next one, or to the end of what holds the row.
				const until = next ? next.box.x - ( room.has( i ) ? Math.min( gap, between[ i ] ) : between[ i ] ) : hold.x + hold.w;
				const own = { x: i ? k.box.x : hold.x, y: n.box.y, w: until - ( i ? k.box.x : hold.x ), h: n.box.h };
				const wide = i && ! room.has( i - 1 ) ? Math.max( 0, between[ i - 1 ] - gap ) : 0;
				const tall = k.name ? sits( k.box, n.box, 'y', 'h' ) : 'start';
				put( k, { r: at.r, c, rows: at.rows, cols, shared: 1 < n.kids.filter( ( x ) => rowsOf( x ) > 1 ).length }, own, tall, { x: push.x * ( i ? 0 : 1 ) + wide, y: push.y + ( k.name ? 0 : k.box.y - n.box.y ) } );
				c += cols;
			} );
			return;
		}
		// A column beside a longer one starts each of its parts on the line nearest to where the draft draws it.
		const beside = rowsOf( n ) < at.rows;
		// Columns side by side share their lines, so a part keeps its own height whatever stands on its line in the other column.
		const tall = beside || at.shared ? 'start' : 'stretch';
		let r = at.r;
		n.kids.forEach( ( k, i ) => {
			const next = n.kids[ i + 1 ];
			const left = n.kids.slice( i + 1 ).reduce( ( t, x ) => t + rowsOf( x ), 0 );
			let rows = rowsOf( k );
			if ( beside ) {
				const line = next ? 1 + lines.reduce( ( best, y, j ) => ( Math.abs( y - next.box.y ) < Math.abs( lines[ best ] - next.box.y ) ? j : best ), 0 ) : at.r + at.rows;
				rows = Math.min( at.r + at.rows - left, Math.max( r + rows, line ) ) - r;
			}
			put( k, { r, c: at.c, rows, cols: at.cols }, { ...hold, y: k.box.y, h: k.box.h }, tall, { x: push.x, y: i ? between[ i - 1 ] : push.y } );
			r += rows;
		} );
	};
	put( tree, { r: 1, c: 1, rows: rowsOf( tree ), cols: total }, held, 'stretch', { x: 0, y: 0 } );
	return {
		own: { display: 'grid', 'grid-template-columns': tracks.every( Boolean ) ? ( 1 === total ? 'minmax(0, 1fr)' : `repeat(${ total }, minmax(0, 1fr))` ) : tracks.map( ( t ) => ( t ? 'minmax(0, 1fr)' : 'auto' ) ).join( ' ' ), gap: '0' === px( gap ) ? '0' : `0 ${ px( gap ) }`, 'align-items': 'start', 'align-content': 'start' },
		kids,
	};
}

// Equal boxes repeated in rows (an order's steps): how many stand side by side and the spaces between, or null where they do not line up.
export function repeated( boxes ) {
	if ( boxes.length < 2 ) {
		return null;
	}
	const top = boxes.filter( ( b ) => near( b.y, boxes[ 0 ].y ) );
	const below = boxes.find( ( b ) => b.y > boxes[ 0 ].y + TOL );
	const across = top.length > 1 ? top[ 1 ].x - top[ 0 ].x - top[ 0 ].w : null;
	const down = below ? below.y - boxes[ 0 ].y - boxes[ 0 ].h : null;
	return boxes.some( ( b ) => ! near( b.w, boxes[ 0 ].w ) ) ? null : { columns: top.length, gap: Math.round( across ?? down ), rowGap: Math.round( down ?? across ) };
}

// Parts the draft draws in and around a wrapping flex row, as that row: the parts in the order they read, those inside it (`inRow`)
// sharing its lines and every other taking a line of its own, with one space between lines (the row's to what follows it) and the row's
// own space between words and cross alignment. `items` [ { name, box } ], `row` { box, styles }. Returns { own, kids }.
export function wrapCss( { items, row, inRow } ) {
	const lines = [];
	for ( const item of [ ...items ].sort( ( a, b ) => a.box.y - b.box.y ) ) {
		const line = lines.at( -1 );
		line && item.box.y < Math.max( ...line.map( ( i ) => i.box.y + i.box.h ) ) - TOL ? line.push( item ) : lines.push( [ item ] );
	}
	const ordered = lines.flatMap( ( l ) => l.sort( ( a, b ) => a.box.x - b.box.x ) );
	const after = items.filter( ( i ) => ! inRow.has( i.name ) && i.box.y >= row.box.y + row.box.h - TOL ).map( ( i ) => i.box.y - row.box.y - row.box.h );
	const gapOf = ( prop ) => ( /px$/.test( row.styles[ prop ] ?? '' ) ? px( parseFloat( row.styles[ prop ] ) ) : '0' );
	return {
		own: { display: 'flex', 'flex-direction': 'row', 'flex-wrap': 'wrap', 'justify-content': 'flex-start', 'align-items': row.styles[ 'align-items' ], gap: `${ after.length ? px( Math.max( 0, Math.min( ...after ) ) ) : gapOf( 'row-gap' ) } ${ gapOf( 'column-gap' ) }` },
		kids: Object.fromEntries( ordered.map( ( i, n ) => [ i.name, { order: String( n + 1 ), margin: '0', 'flex-basis': inRow.has( i.name ) ? 'auto' : '100%' } ] ) ),
	};
}
