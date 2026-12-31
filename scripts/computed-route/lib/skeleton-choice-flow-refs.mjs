// The draft elements a choice flow's nodes read (Spec 48 FR-48-6, rules.choiceFlow.slots; Spec 43). Fill reads each node's
// look from its draft element (`draftRef`) and the elements of the block's own parts (`draftSlots`, at the part's
// calibrated slot), so every node the flow makes from a rendered draft element carries that element, as the regular writer's
// nodes do (lib/skeleton-propose.mjs::base):
//   flow root   its container; its own pieces are its draftSlots: the header's logo and eyebrow, the Back button, the box
//               holding Continue and Add to bag, the summary panel (the draft's aside: its ground is the stage's colour), the
//               summary's stage note and its copy where the summary collapses, and the first question's help toggle.
//   step        the element the draft draws for the step itself: a panel's element, a result part's root. A question's step
//               has none of its own (the draft draws the step and its question as one element, which the question takes).
//   question    its container; its heading, intro, first option's description and badge are its draftSlots.
//   field       its control, which is also the field's input part (lib/skeleton-form-slots.mjs::fieldInputSlot).
// A piece's slot is the calibrated slot of the setting `rules.choiceFlow.slots` names for it (the drawsChildren childSlots
// precedent, lib/skeleton-child-slots.mjs): a piece whose setting the calibration does not hold gets no slot and a note.
// An element the inventory rendered in the opening state is read there. A step the opening state never showed (a later question
// behind its own condition, the Back button of the second step, the prescription fields of its last) is read where the inventory
// read it in a state (the inventory's `revealed`, lib/skeleton-reveal.mjs): the node carries that state (`draftReveal`, and
// `draftSlotReveals` for a piece of the flow root), which Fill sets before it reads the element. A step no state showed has no
// element to read, and its nodes stay without one.
const BOUND = /\{\{/;
const flat = ( s ) => String( s ?? '' ).replace( /\s+/g, '' );

// The record keys of the flow's own pieces. x: the model's reading context (lib/skeleton-choice-flow.mjs); o: { pieces (the
// controls by role: close, skip, add, next, back), head (the bar holding Close), aside, note (the stage note's element),
// copies (the model's copies: the note's words shown again), lines (the loop printing the summary's running lines) }. Returns { logo, eyebrow, back, actions, stage, note, noteCopy,
// answeredLine (`<row key>~later`, the loop's row as a later screen adds it with no price: laterUnpricedRow), noteIcon (the note's drawing, or the outermost box inside the note that holds it and no words: the icon's disc), lines (the
// box drawing the running lines: its rule is the summary's divider), line and mutedLine (the first drawn row with a price, and
// the first with none), footer (the bar holding the flow's buttons), totalLabel (the fixed word beside the total's value, below the lines), noteSub (the note's second
// line: words inside its worded element), skip (the skip button), add and next (the add-to-bag and Continue buttons) }.
export function flowPieces( x, { pieces = {}, head = null, aside = null, note = null, copies = [], lines = null, footer = null } ) {
	const { t, rec, real, literal, rootKey } = x;
	const within = ( k ) => ( k ? new Set( [ k, ...t.desc( k ) ] ) : new Set() );
	const close = within( pieces.close );
	const inHead = head ? [ head, ...t.desc( head ) ].filter( ( k ) => real( k ) && ! close.has( k ) ) : [];
	const logo = inHead.find( ( k ) => 'img' === rec( k ).realTag ) ?? null;
	const eyebrow = inHead.find( ( k ) => 'img' !== rec( k ).realTag && ( literal( k ) || BOUND.test( rec( k ).words || '' ) ) ) ?? null;
	// The box holding both Continue and Add to bag: their nearest common real ancestor below the root.
	const up = ( k ) => {
		const out = [];
		for ( let p = t.parent( k ); p && p !== rootKey; p = t.parent( p ) ) {
			real( p ) && out.push( p );
		}
		return out;
	};
	const actions = pieces.next && pieces.add ? up( pieces.next ).find( ( p ) => up( pieces.add ).includes( p ) ) ?? null : null;
	// The note's words shown again outside the summary: the highest element whose words are the copy's.
	const words = ( k ) => flat( [ k, ...t.desc( k ) ].map( literal ).join( '' ) );
	const inAside = within( aside );
	const copy = note ? copies.find( ( c ) => c.words ) : null;
	const matches = copy ? t.desc( rootKey ).filter( ( k ) => real( k ) && ! inAside.has( k ) && k !== note && words( k ) === copy.words ) : [];
	const noteCopy = matches.find( ( k ) => ! matches.some( ( o ) => o !== k && t.desc( o ).includes( k ) ) ) ?? null;
	const inNote = note ? t.desc( note ) : [];
	const drawing = inNote.find( ( k ) => real( k ) && [ 'img', 'svg' ].includes( rec( k ).realTag ) ) ?? null;
	const worded = ( k ) => [ k, ...t.desc( k ) ].some( ( d ) => flat( rec( d ).words ) );
	const noteIcon = drawing ? up( drawing ).filter( ( k ) => inNote.includes( k ) && ! worded( k ) ).pop() ?? drawing : null;
	const box = lines ? up( lines )[ 0 ] ?? null : null;
	// The loop's drawn rows, and the fixed word of the total below them.
	const rows = box ? t.desc( box ).filter( ( k ) => real( k ) && up( k )[ 0 ] === box ) : [];
	// One entry for each copy the loop prints of a row (`<key>~<copy>` past the first: lib/skeleton-choice-flow-tree.mjs reads
	// that copy), priced when its own words or bound values name a price.
	const printed = rows.flatMap( ( k ) => {
		const all = [ k, ...t.desc( k ) ];
		const bound = x.textHoles( all ).map( ( h ) => h.vals ).filter( Boolean );
		const count = Math.max( 1, ...bound.map( ( v ) => ( v.loop ? v.v.length : 0 ) ) );
		return Array.from( { length: count }, ( _, i ) => ( { key: i ? `${ k }~${ i }` : k, priced: [ ...all.map( literal ), ...bound.map( ( v ) => v.v[ v.loop ? i : 0 ] ?? '' ) ].some( ( w ) => x.price( w ) ) } ) );
	} );
	const looped = rows.find( ( k ) => x.textHoles( [ k, ...t.desc( k ) ] ).some( ( h ) => h.vals?.loop ) );
	const noteSet = within( note );
	const below = box ? t.desc( aside ?? rootKey ).filter( ( k ) => real( k ) && t.num( k ) > t.num( box ) && ! within( box ).has( k ) && ! noteSet.has( k ) ) : [];
	const valued = ( k ) => BOUND.test( rec( k ).words || '' ) || x.price( literal( k ) );
	const totalLabel = below.find( ( k ) => literal( k ) && ! x.price( literal( k ) ) && below.some( ( o ) => o !== k && up( o )[ 0 ] === up( k )[ 0 ] && valued( o ) ) ) ?? null;
	const noteSub = inNote.find( ( k ) => real( k ) && literal( k ) && up( k )[ 0 ] && inNote.includes( up( k )[ 0 ] ) && literal( up( k )[ 0 ] ) ) ?? null;
	// The words around the skip button, and the summary's line of two picks above its lines: each painted by no setting.
	const skipWords = pieces.skip && literal( t.parent( pieces.skip ) ) ? t.parent( pieces.skip ) : null;
	const summaryMeta = box ? t.desc( aside ?? rootKey ).find( ( k ) => real( k ) && t.num( k ) < t.num( box ) && String( rec( k ).words ?? '' ).split( '{{' ).length > 2 ) ?? null : null;
	return { logo, eyebrow, back: pieces.back ?? null, add: pieces.add ?? null, next: pieces.next ?? null, actions, stage: aside, note, noteCopy, noteIcon, lines: box, line: printed.find( ( p ) => p.priced )?.key ?? null, mutedLine: printed.find( ( p ) => ! p.priced )?.key ?? null, answeredLine: looped ? `${ looped }~later` : null, totalLabel, noteSub, skip: pieces.skip ?? null, skipWords, summaryMeta, footer };
}

// The first row of the summary's lines that only a later screen adds and that prints no price (a choice already answered, with
// nothing to charge): an element a state shows, drawn from the row's template, whose words no row of the opening state prints.
// key: the row's template key; price( words ): whether the words name a price.
export function laterUnpricedRow( m, view, key, price ) {
	const rowsOf = ( list ) => list.filter( ( e ) => view.entry( e )?.template.key === key );
	const parts = ( e ) => [ m.words( e ), ...m.kids( e ).flatMap( parts ) ].filter( Boolean );
	const opening = new Set( rowsOf( m.els ).map( ( e ) => parts( e ).join( ' ' ) ) );
	return rowsOf( m.revealed || [] ).find( ( e ) => {
		const words = parts( e );
		return words.length && ! opening.has( words.join( ' ' ) ) && ! words.some( price );
	} );
}

// The draftSlots of one node from its pieces. roles: { <role>: record key | null }; map: { <role>: <setting> } (rules.choiceFlow.slots
// for the node's block); settings: the block's calibration settings; at( key ): the inventory element of a record key (one only a
// state shows carries its `reveal`), or undefined; finder( e ): the element's finder. Returns { slots: { <calibrated slot>: finder },
// reveals: { <calibrated slot>: { component, keys } } (the slots whose element only a state shows), notes: [text] }.
export function pieceSlots( { roles, map = {}, settings = {}, at, finder, block } ) {
	const out = { slots: {}, reveals: {}, notes: [] };
	for ( const [ role, setting ] of Object.entries( map ) ) {
		const e = roles[ role ] ? at( roles[ role ] ) : undefined;
		if ( ! e ) {
			continue;
		}
		// A map entry that is a class is the slot itself (rules.choiceFlow.ink).
		const slot = setting.startsWith( '.' ) ? setting : settings[ setting ]?.slot;
		if ( 'string' !== typeof slot || ! slot ) {
			out.notes.push( `the calibration of ${ block } has no slot for ${ setting }, so the draft's ${ role } (${ e.key }) is not read` );
			continue;
		}
		if ( undefined === out.slots[ slot ] ) {
			out.slots[ slot ] = finder( e );
			e.reveal && ( out.reveals[ slot ] = { component: e.reveal.component, keys: e.reveal.keys } );
		}
	}
	return out;
}
