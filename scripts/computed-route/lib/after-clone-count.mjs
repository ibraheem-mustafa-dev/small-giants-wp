// A second count of what one side shows, by code that shares nothing with the reader (`readVisitor`): the page's own text and elements are
// walked here, kind by kind, and the reading is held against that count (`shortBy`). A reader that has gone blind to a kind of thing is then
// told by the page itself, also when it is as blind on the other side, where nothing would differ.

// In-page: { words: every different word drawn (letters and digits, in small letters), boxes, pictures, icons, fields: how many are drawn within the window's own
// width (`wide`) }.
export const countPage = () => {
	const root = window.__visitorRoot?.isConnected ? window.__visitorRoot : document.body;
	const style = new Map();
	const css = ( e ) => style.get( e ) ?? style.set( e, getComputedStyle( e ) ).get( e );
	const sight = new Map( [ [ null, true ], ...( window.__visitorNot ?? [] ).filter( ( e ) => ! e.contains( root ) ).map( ( e ) => [ e, false ] ) ] );
	// A shape cut to a point, or from one edge to the other, leaves nothing to count.
	const cutAway = ( shape = '' ) => /^(circle|ellipse)\(0(px|%)?[ )]|^inset\((50|100)%|^inset\(0\w* 100%|^inset\(0\w* 0\w* (0\w* )?100%/.test( shape );
	const shut = ( e ) => cutAway( css( e ).clipPath ) || /hidden|clip/.test( css( e ).overflow ) && ( e.clientHeight < 2 || e.clientWidth < 2 ) && 'inline' !== css( e ).display;
	// Whether nothing above it takes it out of sight: not drawn, see-through, folded shut, another part of the page, or held back from every reader.
	const inSight = ( e ) => {
		if ( ! sight.has( e ) ) {
			sight.set( e, ( 'contents' === css( e ).display || e.checkVisibility() ) && +css( e ).opacity >= 0.02 && ! e.matches( '[class*="honeypot"],[class*="skeleton"],[class*="screen-reader-text"],noscript,script,style,template,option' ) && ! shut( e ) && inSight( e.parentElement ) );
		}
		return sight.get( e );
	};
	const solid = ( c ) => ! /^(transparent|rgba\(.*, 0\))$/.test( c );
	const boxes = new Set();
	const out = { words: new Set(), pictures: 0, icons: 0, fields: 0 };
	const text = document.createTreeWalker( root, NodeFilter.SHOW_TEXT );
	const line = document.createRange();
	// A long text is kept by its opening only, so only what stands in the first 90 letters of its paragraph is counted.
	const said = new Map();
	const opening = ( on, words ) => {
		let block = on;
		while ( 'inline' === css( block ).display ) {
			block = block.parentElement;
		}
		const before = said.get( block ) ?? 0;
		const own = words.trim().replace( /\s+/g, ' ' );
		said.set( block, before + own.length + 1 );
		return before + own.length > 90 ? own.slice( 0, Math.max( 0, 90 - before ) ).replace( /\S*$/, '' ) : own;
	};
	while ( text.nextNode() ) {
		const on = text.currentNode.parentElement;
		if ( /[\p{L}\p{N}]/u.test( text.currentNode.data ) && ! on.closest( 'svg' ) && 'visible' === css( on ).visibility && solid( css( on ).color ) && inSight( on ) ) {
			line.selectNodeContents( text.currentNode );
			const r = line.getBoundingClientRect();
			r.width > 1 && r.height > 1 && r.right > 0 && r.left < innerWidth && ( opening( on, text.currentNode.data ).toLowerCase().match( /[\p{L}\p{N}]+/gu ) ?? [] ).forEach( ( w ) => out.words.add( w ) );
		}
	}
	for ( const e of root.querySelectorAll( '*' ) ) {
		const svg = 'svg' === e.localName;
		if ( ( e.closest( 'svg' ) && ! svg ) || ( svg && e.parentElement.closest( 'svg' ) ) ) {
			continue;
		}
		const r = e.getBoundingClientRect();
		const c = css( e );
		if ( r.width < 8 || r.height < 8 || r.right <= 0 || r.left >= innerWidth || 'visible' !== c.visibility || ! ( svg ? inSight( e.parentElement ) && 'none' !== c.display : inSight( e ) ) ) {
			continue;
		}
		if ( svg ) {
			out.icons++;
			continue;
		}
		const edge = [ 'Top', 'Right', 'Bottom', 'Left' ].some( ( side ) => parseFloat( c[ `border${ side }Width` ] ) >= 1 && 'none' !== c[ `border${ side }Style` ] && solid( c[ `border${ side }Color` ] ) );
		const cast = 'none' !== c.boxShadow && c.boxShadow.split( /,(?![^(]*\))/ ).some( ( layer ) => ! /rgba\([^)]*, 0\)|(^|\) )0px 0px 0px 0px/.test( layer ) );
		if ( /^(img|video|canvas|iframe)$/.test( e.localName ) || /url\(/.test( c.backgroundImage ) ) {
			out.pictures++;
		} else if ( /^(input|select|textarea)$/.test( e.localName ) ) {
			/^(hidden|checkbox|radio|range|number|file|submit|button)$/.test( e.type ) || e.closest( '[aria-hidden="true"]' ) || out.fields++;
		} else {
			let up = e.parentElement;
			while ( up && ! solid( css( up ).backgroundColor ) ) {
				up = up.parentElement;
			}
			const ground = solid( c.backgroundColor ) && c.backgroundColor !== ( up ? css( up ).backgroundColor : 'rgb(255, 255, 255)' );
			( edge || cast || ground || ( /gradient/.test( c.backgroundImage ) && ! /(^| )0(px|%)?( |$)/.test( c.backgroundSize ) ) ) && boxes.add( [ r.x, r.y, r.width, r.height ].map( Math.round ).join( ' ' ) );
		}
	}
	return { ...out, words: [ ...out.words ], boxes: boxes.size, wide: innerWidth };
};

const KINDS = { boxes: 'box', pictures: 'picture', icons: 'icon', fields: 'field' };
const wordsIn = ( text ) => String( text ?? '' ).toLowerCase().match( /[\p{L}\p{N}]+/gu ) ?? [];
// What a saved side holds of each kind, counted the way the page counted itself: { words: [ read, of ], boxes: [ read, of ], … }; null where the
// side carries no such count.
export function besideCount( side ) {
	const of = side?.count;
	if ( ! of ) {
		return null;
	}
	const have = new Set( side.items.flatMap( ( i ) => [ i.name, i.value, i.hinted ].flatMap( wordsIn ) ) );
	const seen = side.items.filter( ( i ) => ! i.id?.pseudo && i.w >= 8 && i.h >= 8 && i.x + i.w > 0 && i.x < of.wide );
	return { words: [ of.words.filter( ( w ) => have.has( w ) ).length, of.words.length ], ...Object.fromEntries( Object.entries( KINDS ).map( ( [ k, kind ] ) => [ k, [ seen.filter( ( i ) => kind === i.kind ).length, of[ k ] ] ] ) ) };
}

// The least of each kind a reading may hold of what the page counted, and how many may be missing whatever the share: the two agree to within a few in a hundred on whole pages.
const SHARE = 0.9;
const SPARE = { words: 3, boxes: 3, pictures: 2, icons: 2, fields: 2 };
export const blindTo = ( kind, read, of ) => of > 0 && ( 0 === read || ( read < of * SHARE && of - read >= SPARE[ kind ] ) );
// Why a side was not read whole, by the page's own count: "only 12 of the 40 boxes the page itself counts", or null (also where it was never counted).
export function shortBy( side ) {
	const short = Object.entries( besideCount( side ) ?? {} ).filter( ( [ k, [ read, of ] ] ) => blindTo( k, read, of ) );
	return short.length ? short.map( ( [ k, [ read, of ] ] ) => `only ${ read } of the ${ of } ${ k } the page itself counts` ).join( ', ' ) : null;
}
