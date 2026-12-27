// The look of the form parts the draft draws and no field node stands for: a file field's drop area, a field's line of help
// and the review step's heading, cards and Edit buttons (Spec 48 FR-48-57). Each part is returned with its draft element: the words read at the
// innermost element holding them, the box and its spacing at the outermost element holding only that part. A part found
// without a draft element stops Fill. The looks are read at three widths and saved to the settings that paint them.
import { colourValue } from './apply-probe-items.mjs';
import { MIN_TARGET } from './fill-dimensions.mjs';
import { firstFamily } from './fill-confirm.mjs';
import { snapFontFamily } from './normalise.mjs';

export const PART_WIDTHS = [ 1440, 768, 375 ];
const TIER_OF = { 1440: 'desktop', 768: 'tablet', 375: 'mobile' };
// The parts of each group with a hover look of their own, each named in the page so it can be pointed at (`data-sgs-part`).
export const HOVERED_PARTS = { upload: [ 'zone' ], review: [ 'card', 'edit', 'intro' ], hint: [ 'line' ] };
const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const CORNERS = { topLeft: 'top-left', topRight: 'top-right', bottomRight: 'bottom-right', bottomLeft: 'bottom-left' };

// In-page: the parts of one step as it is shown. `want`: { upload: a file field's label } and or { review: the questions' own
// words, hint: a step's lines of help }. Returns { upload?: { zone, prompt, icon, glyph }, hint?: { line }, review?: { heading, cards, card, title, edit, list, term, value },
// bare: [ parts found with no draft element ] }, each part { key, words, height, box: {...}, text: {...} }; `plain` is the page's own font and
// `stacked` whether an answer sits under its question. linesSrc: { line, styles }, the source of lib/fill-declared.mjs's `declaredLine` and
// `lineStylesInPage` (a 1.5px border computes to 1px).
export function formPartStyles( [ paintSrc, want, linesSrc ] ) {
	// eslint-disable-next-line no-new-func
	const { tplKeyOf } = new Function( `${ paintSrc }; return { tplKeyOf };` )();
	// eslint-disable-next-line no-new-func
	const withLines = new Function( `return (${ linesSrc.styles });` )();
	const words = ( el ) => ( el.textContent || '' ).replace( /\s+/g, ' ' ).trim();
	const stamped = ( el ) => el?.hasAttribute?.( 'data-dc-tpl' ) && !! el.closest( '.sc-host' );
	const shown = ( el ) => el.getBoundingClientRect().width > 1;
	const BOX = [ 'background-color', 'background-image', 'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width', 'border-top-style', 'border-top-color', 'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'margin-top', 'row-gap', 'column-gap', 'display', 'grid-template-columns', 'width' ];
	const TEXT = [ 'color', 'font-family', 'font-style', 'text-transform', 'font-size', 'font-weight', 'line-height', 'letter-spacing' ];
	const pick = ( el, props ) => Object.fromEntries( props.map( ( p ) => [ p, window.getComputedStyle( el ).getPropertyValue( p ) ] ) );
	const ownWords = ( el ) => [ ...el.childNodes ].some( ( c ) => 3 === c.nodeType && c.textContent.trim() );
	// The innermost element holding words of its own, at or under `el`.
	const inner = ( el ) => ( ownWords( el ) ? el : [ ...el.querySelectorAll( '*' ) ].find( ownWords ) || el );
	const bare = [];
	// The draft runtime wraps a bound value in an element of its own with no name: the part's element is the one round it.
	const named = ( el ) => {
		let at = el;
		while ( at?.parentElement && ! stamped( at ) && words( at.parentElement ) === words( at ) ) {
			at = at.parentElement;
		}
		return at;
	};
	const part = ( name, box, textAt = null ) => {
		const outer = textAt === box ? named( box ) : box;
		if ( ! outer ) {
			return undefined;
		}
		if ( ! stamped( outer ) ) {
			bare.push( name );
			return undefined;
		}
		const at = textAt || inner( outer );
		return { key: tplKeyOf( outer ), words: words( at ), height: outer.getBoundingClientRect().height, box: withLines( outer, pick( outer, BOX ), linesSrc.line ), text: pick( at, TEXT ) };
	};
	const drawsBox = ( el ) => {
		const s = window.getComputedStyle( el );
		return ( parseFloat( s.borderTopWidth ) > 0 && 'none' !== s.borderTopStyle ) || ! /^transparent$|^rgba\([^)]*,\s*0\)$/.test( s.backgroundColor );
	};
	const out = {};
	if ( want.upload ) {
		const input = [ ...document.querySelectorAll( 'input[type="file"]' ) ].find( ( el ) => [ ...( el.labels ?? [] ) ].some( ( l ) => words( l ).startsWith( want.upload ) ) || words( el.closest( 'label' )?.parentElement ?? el ).includes( want.upload ) );
		const zone = input && ( input.closest( 'label' ) || [ ...( input.labels ?? [] ) ].find( ( l ) => ! words( l ).startsWith( want.upload ) ) );
		// A plain file control is the browser's own: only a drawn drop area is a part.
		if ( zone && shown( zone ) && drawsBox( zone ) ) {
			const svg = zone.querySelector( 'svg' );
			let icon = svg?.parentElement;
			while ( icon && icon !== zone && icon.parentElement !== zone && ! words( icon.parentElement ) ) {
				icon = icon.parentElement;
			}
			icon = icon === zone ? null : icon;
			const prompt = [ zone, ...zone.querySelectorAll( '*' ) ].find( ownWords );
			// The text is read at the words; the part's element may be the one round them.
			zone.setAttribute( 'data-sgs-part', 'upload-zone' );
			out.upload = { zone: part( 'upload box', zone ), prompt: prompt && part( 'upload prompt', prompt, prompt ), icon: icon && part( 'upload icon', icon, icon ), glyph: svg && icon ? { box: pick( svg, BOX ), text: pick( svg, TEXT ), size: window.getComputedStyle( svg ).width } : undefined };
		}
	}
	if ( want.hint ) {
		const line = [ ...document.querySelectorAll( '.sc-host *' ) ].find( ( el ) => shown( el ) && ownWords( el ) && want.hint.includes( words( el ) ) && ! el.closest( 'button' ) );
		line?.setAttribute( 'data-sgs-part', 'hint-line' );
		out.hint = { line: line && part( 'field hint', line, line ) };
	}
	if ( want.review ) {
		// A question's own words with its answer beside them.
		const terms = [ ...document.querySelectorAll( '.sc-host *' ) ].filter( ( el ) => shown( el ) && want.review.includes( words( el ) ) && el.nextElementSibling && ! el.nextElementSibling.matches( 'input, select, textarea, button' ) && ! el.closest( 'label, button' ) );
		if ( terms.length ) {
			// A card is the nearest box drawn round a question and a button of its own.
			const cardOf = ( el ) => {
				let at = el.parentElement;
				while ( at && ! ( drawsBox( at ) && at.querySelector( 'button' ) ) ) {
					at = at.parentElement;
				}
				return at;
			};
			const card = cardOf( terms[ 0 ] );
			const edit = card?.querySelector( 'button' );
			const mine = terms.filter( ( t ) => card?.contains( t ) );
			let list = mine[ 0 ]?.parentElement;
			while ( list && list !== card && ! mine.every( ( t ) => list.contains( t ) ) ) {
				list = list.parentElement;
			}
			// One question's own row is not the list: the list is what holds the rows.
			list = list && 2 === list.children.length && mine[ 0 ].parentElement === list ? list.parentElement : list;
			const title = card && [ ...card.querySelectorAll( '*' ) ].find( ( el ) => ownWords( el ) && ! el.closest( 'button' ) && ! list?.contains( el ) );
			const headings = [ ...document.querySelectorAll( '.sc-host h1, .sc-host h2, .sc-host h3, .sc-host h4' ) ].filter( ( el ) => shown( el ) && ! card?.parentElement?.contains( el ) && el.compareDocumentPosition( terms[ 0 ] ) & Node.DOCUMENT_POSITION_FOLLOWING );
			const heading = headings.pop();
			const value = mine[ 0 ]?.nextElementSibling;
			// The words between the heading and the first card introduce the review.
			const cards = card?.parentElement;
			const intro = heading && cards && [ ...document.querySelectorAll( '.sc-host *' ) ].find( ( el ) => shown( el ) && ownWords( el ) && ! el.closest( 'button' ) && ! heading.contains( el ) && ! cards.contains( el ) && heading.compareDocumentPosition( el ) & Node.DOCUMENT_POSITION_FOLLOWING && el.compareDocumentPosition( card ) & Node.DOCUMENT_POSITION_FOLLOWING );
			intro?.setAttribute( 'data-sgs-part', 'review-intro' );
			edit?.setAttribute( 'data-sgs-part', 'review-edit' );
			card?.setAttribute( 'data-sgs-part', 'review-card' );
			out.review = {
				heading: part( 'review heading', heading ),
				intro: intro ? part( 'review introduction', intro, intro ) : undefined,
				cards: part( 'review cards', card?.parentElement ),
				card: part( 'review card', card ),
				title: title && part( 'review card title', title, title ),
				edit: part( 'review edit button', edit ),
				list: list !== card ? part( 'review list', list ) : undefined,
				term: part( 'review question', mine[ 0 ], mine[ 0 ] ),
				value: part( 'review answer', value, value ),
				stacked: !! value && value.getBoundingClientRect().top >= mine[ 0 ].getBoundingClientRect().bottom - 1,
			};
		}
	}
	for ( const group of Object.values( out ) ) {
		group.plain = window.getComputedStyle( document.body ).fontFamily;
	}
	out.bare = bare;
	return out;
}

const px = ( v ) => parseFloat( v ) || 0;
const clear = ( colour ) => ! colour || 'transparent' === colour || /^rgba\([^)]*,\s*0\)$/.test( colour );
const sides = ( box, of ) => Object.fromEntries( SIDES.map( ( s ) => [ s, box[ of( s ) ] ] ) );
const corners = ( box ) => Object.fromEntries( Object.entries( CORNERS ).map( ( [ k, c ] ) => [ k, box[ `border-${ c }-radius` ] ] ) );
const shorthand = ( box ) => {
	const [ t, r, b, l ] = SIDES.map( ( s ) => box[ `padding-${ s }` ] );
	return r !== l ? `${ t } ${ r } ${ b } ${ l }` : t !== b ? `${ t } ${ r } ${ b }` : t !== r ? `${ t } ${ r }` : t;
};

// The writes of one block for the parts read at each width (`parts`: { upload: { 1440: {...} }, review: { 1440: {...} } }).
export function formPartWrites( { block, parts, snapshot = null, has } ) {
	const out = { writes: [], unmapped: [], notes: [] };
	const put = ( attr, value ) => has( block, attr ) && undefined !== value && '' !== value && out.writes.push( { attr, value, merge: 'replace' } );
	const colour = ( attr, value ) => clear( value ) || put( attr, colourValue( value, snapshot ) );
	const widths = ( group, name ) => PART_WIDTHS.filter( ( w ) => parts?.[ group ]?.[ w ]?.[ name ] );
	const first = ( group, name ) => parts?.[ group ]?.[ widths( group, name )[ 0 ] ]?.[ name ];
	// A per-device value, a tier written only where it differs from the tier above it.
	const perDevice = ( group, name, of ) => {
		const made = {};
		let above = null;
		for ( const w of widths( group, name ) ) {
			const value = of( parts[ group ][ w ][ name ] );
			if ( undefined !== value && JSON.stringify( value ) !== above ) {
				made[ TIER_OF[ w ] ] = value;
				above = JSON.stringify( value );
			}
		}
		return made;
	};
	const tiered = ( attr, group, name, of ) => {
		const made = perDevice( group, name, of );
		Object.keys( made ).length && put( attr, made );
	};
	const type = ( prefix, group, name ) => {
		const look = first( group, name )?.text;
		if ( ! look ) {
			return;
		}
		tiered( `${ prefix }FontSize`, group, name, ( p ) => px( p.text[ 'font-size' ] ) || undefined );
		put( `${ prefix }FontWeight`, look[ 'font-weight' ] );
		'italic' === look[ 'font-style' ] && put( `${ prefix }FontStyle`, 'italic' );
		look[ 'text-transform' ] && 'none' !== look[ 'text-transform' ] && put( `${ prefix }TextTransform`, look[ 'text-transform' ] );
		// The page's own font reaches a part by itself; a heading's comes from the theme's heading style.
		const family = look[ 'font-family' ];
		if ( family && ( 'reviewHeading' === prefix || firstFamily( family ) !== firstFamily( parts[ group ][ widths( group, name )[ 0 ] ].plain ) ) ) {
			put( `${ prefix }FontFamily`, ( snapshot && snapFontFamily( family, snapshot ) ) || family );
		}
		const ratio = ( v, of ) => Math.round( ( px( v ) / px( of ) ) * 1000 ) / 1000;
		for ( const [ css, attr ] of [ [ 'line-height', 'LineHeight' ], [ 'letter-spacing', 'LetterSpacing' ] ] ) {
			if ( has( block, `${ prefix }${ attr }` ) && /px$/.test( look[ css ] ) && px( look[ 'font-size' ] ) ) {
				put( `${ prefix }${ attr }`, { desktop: ratio( look[ css ], look[ 'font-size' ] ) } );
				put( `${ prefix }${ attr }Unit`, 'em' );
			}
		}
	};
	const bordered = ( box ) => px( box[ 'border-top-width' ] ) > 0 && 'none' !== box[ 'border-top-style' ];
	// A box's fill, border and corners at the settings named by `prefix`.
	const frame = ( prefix, group, name, fill = `${ prefix }BackgroundColour` ) => {
		const box = first( group, name )?.box;
		if ( ! box ) {
			return;
		}
		colour( fill, box[ 'background-color' ] );
		/gradient\(/.test( box[ 'background-image' ] ) && put( `${ fill }Gradient`, box[ 'background-image' ] );
		if ( bordered( box ) ) {
			put( `${ prefix }BorderWidth`, sides( box, ( s ) => `border-${ s }-width` ) );
			put( `${ prefix }BorderStyle`, box[ 'border-top-style' ] );
			colour( `${ prefix }BorderColour`, box[ 'border-top-color' ] );
		}
		const radius = perDevice( group, name, ( p ) => corners( p.box ) );
		Object.values( radius ).some( ( r ) => Object.values( r ).some( px ) ) && put( `${ prefix }BorderRadius`, radius );
	};
	const padding = ( p ) => sides( p.box, ( s ) => `padding-${ s }` );
	const gap = ( prop ) => ( p ) => ( px( p.box[ prop ] ) ? p.box[ prop ] : undefined );

	// A hover colour is written only where pointing at the part changes it.
	const hovered = ( attr, group, name, prop ) => {
		const read = first( group, name );
		read?.hover && read.hover[ prop ] !== ( read.box[ prop ] ?? read.text[ prop ] ) && colour( attr, read.hover[ prop ] );
	};
	// A part's text colour at rest and on hover.
	const inked = ( attr, group, name ) => {
		colour( attr, first( group, name )?.text.color );
		hovered( `${ attr }Hover`, group, name, 'color' );
	};

	if ( 'sgs/form' === block ) {
		frame( 'fileLabel', 'upload', 'zone' );
		hovered( 'fileLabelBorderColourHover', 'upload', 'zone', 'border-top-color' );
		hovered( 'fileLabelBackgroundColourHover', 'upload', 'zone', 'background-color' );
		if ( first( 'upload', 'zone' ) ) {
			tiered( 'fileLabelPadding', 'upload', 'zone', padding );
			tiered( 'fileLabelGap', 'upload', 'zone', gap( 'column-gap' ) );
		}
		type( 'filePrompt', 'upload', 'prompt' );
		type( 'helpText', 'hint', 'line' );
		inked( 'helpTextColour', 'hint', 'line' );
		const icon = first( 'upload', 'icon' );
		if ( icon ) {
			colour( 'fileIconBackground', icon.box[ 'background-color' ] );
			tiered( 'fileIconBoxSize', 'upload', 'icon', gap( 'width' ) );
			const radius = perDevice( 'upload', 'icon', ( p ) => corners( p.box ) );
			Object.values( radius ).some( ( r ) => Object.values( r ).some( px ) ) && put( 'fileIconRadius', radius );
		}
		const glyph = first( 'upload', 'glyph' );
		if ( glyph ) {
			colour( 'fileIconColour', glyph.text.color );
			tiered( 'fileIconSize', 'upload', 'glyph', ( p ) => ( px( p.size ) ? p.size : undefined ) );
		}
		type( 'reviewHeading', 'review', 'heading' );
		type( 'reviewTerm', 'review', 'term' );
		type( 'reviewDetail', 'review', 'value' );
	}
	if ( 'sgs/form-review' === block && first( 'review', 'card' ) ) {
		put( 'heading', first( 'review', 'heading' )?.words );
		inked( 'introColour', 'review', 'intro' );
		frame( 'card', 'review', 'card' );
		hovered( 'cardBorderColourHover', 'review', 'card', 'border-top-color' );
		put( 'cardPadding', shorthand( first( 'review', 'card' ).box ) );
		type( 'cardTitle', 'review', 'title' );
		put( 'rowLayout', first( 'review', 'stacked' ) ? 'stacked' : undefined );
		colour( 'termColour', first( 'review', 'term' )?.text.color );
		colour( 'valueColour', first( 'review', 'value' )?.text.color );
		tiered( 'cardsGap', 'review', 'cards', gap( 'row-gap' ) );
		tiered( 'cardsMarginTop', 'review', 'cards', gap( 'margin-top' ) );
		if ( first( 'review', 'list' ) ) {
			tiered( 'listColumns', 'review', 'list', ( p ) => ( 'grid' === p.box.display ? p.box[ 'grid-template-columns' ].split( ' ' ).length : 1 ) );
			tiered( 'listRowGap', 'review', 'list', gap( 'row-gap' ) );
			tiered( 'listColumnGap', 'review', 'list', gap( 'column-gap' ) );
		}
		const edit = first( 'review', 'edit' );
		if ( edit ) {
			frame( 'editButton', 'review', 'edit' );
			hovered( 'editButtonBorderColourHover', 'review', 'edit', 'border-top-color' );
			hovered( 'editButtonBackgroundColourHover', 'review', 'edit', 'background-color' );
			inked( 'editButtonColour', 'review', 'edit' );
			tiered( 'editButtonPadding', 'review', 'edit', padding );
			type( 'editButton', 'review', 'edit' );
			// The block gives its button the 44px tap floor; a draft that draws it lower is followed down to the 24px minimum.
			edit.height < 44 && tiered( 'editButtonMinHeight', 'review', 'edit', ( p ) => `${ Math.max( MIN_TARGET, Math.round( p.height ) ) }px` );
		}
	}
	// A field's own drop area (`parts.edge`, read with its control, lib/fill-read-collect.mjs): its border colour where the
	// form's shared upload zone does not give it, as for a choice flow's upload, which has no form.
	if ( 'sgs/form-field-file' === block && parts?.edge ) {
		const { base, hover } = parts.edge;
		const shared = first( 'upload', 'zone' );
		shared?.box[ 'border-top-color' ] !== base && colour( 'fileLabelBorderColour', base );
		hover && hover !== base && hover !== shared?.hover?.[ 'border-top-color' ] && colour( 'fileLabelBorderColourHover', hover );
	}
	return out;
}
