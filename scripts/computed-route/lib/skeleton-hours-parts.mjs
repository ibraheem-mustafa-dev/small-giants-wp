// The opening-hours list read row by row (rules.hoursRows.parts). The draft prints one row per day, and one of them (today's) is
// styled apart from the rest, so the first row speaks for the loop only when it is the loop's usual look. The block draws every
// row alike and marks one (today's, from the clock) with a class of its own, so:
//   - the row part is the row most rows look like (the loop's majority look): its padding, border and text are the rows' settings;
//   - the today part is the one row that looks different (a loop with two or more such rows names no today row, and a loop split
//     evenly between two looks names no majority: nothing is guessed);
//   - the block's own element is the majority row, so the block root keeps only what the usual rows share, never today's look.
// A row's look is everything it paints at each width bar its size (a box's width and height follow its words) and the declarations
// its inline style writes (the colour and weight of the draft's `color:{{ hr.color }}`), with the same for each cell inside it.
const SIZE = new Set( [ 'width', 'height', 'min-width', 'min-height', 'inline-size', 'block-size' ] );

const declarations = ( style ) => String( style ?? '' ).split( ';' ).map( ( d ) => d.trim().replace( /\s+/g, ' ' ) ).filter( ( d ) => d && ! SIZE.has( d.split( ':' )[ 0 ].trim().toLowerCase() ) ).sort();

function oneLook( e ) {
	const widths = Object.fromEntries( Object.entries( e.resolved || {} ).map( ( [ w, v ] ) => [ w, Object.fromEntries( Object.entries( v || {} ).filter( ( [ p ] ) => ! SIZE.has( p ) ) ) ] ) );
	return JSON.stringify( [ widths, declarations( e.attrs?.style ) ] );
}

// The look of one row: its own and each of its cells'. kids( e ): the row's cell elements.
export const rowLook = ( e, kids ) => [ oneLook( e ), ...kids( e ).map( oneLook ) ].join( '|' );

// The day and time cells of the rows, where a slot names one inside today's row: that slot reads the same cell of a usual row, since a
// cell's settings (the day's colour and weight) paint every row and today's look is the today part's. `cells`: [ today's, the usual
// row's ], each in draft order. { <slot>: finder }, the slots that change.
export const usualCells = ( { slots = {}, cells: [ today, usual ], finder } ) => Object.fromEntries( Object.entries( slots )
	.map( ( [ slot, f ] ) => [ slot, usual[ today.findIndex( ( c ) => c.key === f?.tpl ) ] ] )
	.filter( ( [ , cell ] ) => cell ).map( ( [ slot, cell ] ) => [ slot, finder( cell ) ] ) );

// The reading of a run of hours rows: { slots, ref, today, usual, notes }, or null for fewer than two rows. `rows`: the run's row elements
// in draft order; `cfg`: rules.hoursRows.parts ({ row, today } slot paths); `calKeys`: the block's calibrated element paths (empty
// when no look is known: the row path is then taken on trust); `finder( e )`: the draft finder of a row. `ref` is the row the block
// reads as its own element when that is not the first row (the first row is not a usual one), else null.
export function hoursParts( { rows, kids, cfg, calKeys = [], finder } ) {
	if ( ! cfg?.row || rows.length < 2 ) {
		return null;
	}
	const groups = new Map();
	rows.forEach( ( e ) => {
		const look = rowLook( e, kids );
		groups.set( look, [ ...( groups.get( look ) || [] ), e ] );
	} );
	const ranked = [ ...groups.values() ].sort( ( a, b ) => b.length - a.length );
	const keys = rows.map( ( e ) => e.key ).join( ', ' );
	if ( ranked.length > 1 && ranked[ 0 ].length === ranked[ 1 ].length ) {
		return { slots: {}, ref: null, today: null, notes: [ `the hours rows (${ keys }) split evenly between ${ ranked.length } looks, so no row is the usual one and the block reads the first row` ] };
	}
	const notes = [];
	const [ usual ] = ranked[ 0 ];
	const odd = ranked.slice( 1 ).flat();
	const slots = {};
	if ( calKeys.length && ! calKeys.includes( cfg.row ) ) {
		notes.push( `the hours row part "${ cfg.row }" is not in the block's calibrated paths: the rows' own settings are not read` );
	} else {
		slots[ cfg.row ] = finder( usual );
	}
	let today = null;
	if ( 1 === odd.length && cfg.today ) {
		today = odd[ 0 ];
		slots[ cfg.today ] = finder( today );
		notes.push( `${ today.key } is the one hours row that looks different from the other ${ rows.length - 1 }: it is the today part (its colour and weight are the block's today settings: hoursTodayColour and hoursTodayWeight)` );
	} else if ( odd.length > 1 ) {
		notes.push( `${ odd.length } of the ${ rows.length } hours rows (${ odd.map( ( x ) => x.key ).join( ', ' ) }) differ from the usual look: no one of them is today's row` );
	}
	return { slots, ref: usual !== rows[ 0 ] ? usual : null, today, usual, notes };
}
