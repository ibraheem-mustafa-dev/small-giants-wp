import { PX_TOL } from './css-equivalence/tolerance.mjs';
// The applier's element probes: parts of a block the pairing does not reach, read on both sides at 1440 into facts[ key ].probes.
//   sgs/form: every field of every step (the draft's steps are reached through its component's setState, READING-DC-FILES section 1;
//     the live form holds every step in its markup) with its label, and the first field under keyboard focus.
//   sgs/form: also the consent sentence's text (`consent`: the checkbox's label text) and the first floating label under focus (`focusLabel`), where the draft's moves up and shrinks.
//   sgs/form-field-tiles: the resting tile (the first tile in no ARIA state at load, lib/resting-copy.mjs::restingCopyIndex) at rest and
//     hovered, and the selected look (a tile the page draws picked is read as it stands; otherwise the resting tile is clicked and the
//     pointer moved away) with its check mark and label; `multi` says whether choosing another tile leaves the chosen one chosen,
//     `tplId` and `dc` name the draft's tile element.
import { normalLineBox } from './fill-normal-keywords.mjs';
import { restingCopyIndex } from './resting-copy.mjs';
import { ariaStates } from './skeleton-state-copies.mjs';
import { openDb, statesVocabulary } from './db.mjs';
import { settleAfter } from '../../parity/lib/devtools.mjs';

export const FIELD_REST_PROPS = [ 'background-color', 'color', 'border-top-color', 'border-top-width', 'border-top-style', 'font-size', 'font-weight' ];
export const FIELD_FOCUS_PROPS = [ 'background-color', 'border-top-color', 'border-top-width', 'box-shadow', 'outline-color', 'outline-style', 'outline-width' ];
export const LABEL_PROPS = [ 'color', 'font-size', 'font-weight', 'font-family', 'letter-spacing', 'text-transform', 'line-height' ];
export const TILE_PROPS = [ 'background-color', 'color', 'border-top-color', 'border-top-width', 'border-right-color', 'border-right-width', 'border-bottom-color', 'border-bottom-width', 'border-left-color', 'border-left-width', 'box-shadow', 'transform', 'translate', 'scale', 'rotate' ];
export const CONSENT_PROPS = [ 'font-size', 'font-weight', 'font-family', 'line-height', 'color' ];
export const CHECK_PROPS = [ 'position', 'display', 'top', 'width', 'height', 'color', 'background-color' ];

const FIELD_SELECTOR = 'input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=submit]):not([type=file]):not([type=button]), textarea, select';

// In page: the element that paints a field's label text. A label's own words win when they are words; a required marker or an
// icon (text of only '*', a bullet, '(required)', or no letters or digits) is skipped, so a label that wraps its field
// (`<label><span>Name</span><input></label>`, `<label><span>*</span><span>Name</span>...`) reads at the descendant whose own text
// holds the most letters and digits (the first on a tie), never inside a select, datalist, textarea or button.
export function labelTextHolder( label, field ) {
	if ( ! label || ! label.contains( field ) ) {
		return label;
	}
	const own = ( el ) => [ ...el.childNodes ].filter( ( n ) => 3 === n.nodeType ).map( ( n ) => n.textContent ).join( ' ' ).trim();
	const weight = ( el ) => {
		const t = own( el ).replace( /\(\s*required\s*\)/gi, '' );
		return ( t.match( /[\p{L}\p{N}]/gu ) || [] ).length;
	};
	if ( weight( label ) ) {
		return label;
	}
	let best = null;
	for ( const el of label.querySelectorAll( '*' ) ) {
		// The words of a control's own parts (a <select>'s options, a <textarea>'s default text, a button) are never the label's.
		if ( ! el.contains( field ) && ! el.closest( 'select, datalist, textarea, button' ) && weight( el ) > ( best ? weight( best ) : 0 ) ) {
			best = el;
		}
	}
	return best || label;
}
const textHolderSrc = labelTextHolder.toString();
const normalSrc = normalLineBox.toString();

// In page: every field under `root` with its label's styles.
function fieldsOf( [ finder, resolveSrc, restProps, labelProps, selector, textHolderSrc, normalSrc ] ) {
	// eslint-disable-next-line no-new-func
	const root = new Function( `return (${ resolveSrc });` )()( finder );
	if ( ! root ) {
		return [];
	}
	const read = ( el, props ) => Object.fromEntries( props.map( ( p ) => [ p, getComputedStyle( el ).getPropertyValue( p ).trim() ] ) );
	// eslint-disable-next-line no-new-func
	const textHolder = new Function( `return (${ textHolderSrc });` )();
	// eslint-disable-next-line no-new-func
	const normalBox = new Function( `return (${ normalSrc });` )();
	// A label's line height that computes to `normal` also reads as the px of its one line box (`normalLineHeight`), as Fill's read does.
	const readLabel = ( el, props ) => {
		const box = normalBox( el );
		return { ...read( el, props ), ...( box ? { normalLineHeight: box } : {} ) };
	};
	// The field's grid cell (its nearest ancestor that is a grid item) and the grid that places it: the cell's width against the grid's
	// content width and track count say whether the field sits in a column or spans the row. `form` is the form's own grid: a
	// wizard step hidden at rest is still the grid of its fields, though it lays none out while hidden.
	const FORM_GRID = '.sgs-form__inner, .sgs-form-step';
	const gridOf = ( el ) => el && ( 'grid' === getComputedStyle( el ).display || el.matches( FORM_GRID ) );
	const layoutOf = ( field ) => {
		let cell = field;
		while ( cell.parentElement && root.contains( cell.parentElement ) && ! gridOf( cell.parentElement ) ) {
			cell = cell.parentElement;
		}
		const grid = cell.parentElement;
		if ( ! gridOf( grid ) ) {
			return null;
		}
		const g = getComputedStyle( grid );
		return {
			ref: ( /cr-ref-[\w-]+/.exec( cell.className ) || [ null ] )[ 0 ],
			cellW: cell.getBoundingClientRect().width,
			gridW: grid.clientWidth - parseFloat( g.paddingLeft ) - parseFloat( g.paddingRight ),
			cols: g.gridTemplateColumns.split( /\s+/ ).filter( ( t ) => /^[\d.]+px$/.test( t ) ).length,
			form: grid.matches( FORM_GRID ),
		};
	};
	return [ ...root.querySelectorAll( selector ) ].map( ( field ) => {
		const label = textHolder( ( field.id && root.querySelector( `label[for="${ CSS.escape( field.id ) }"]` ) ) || field.closest( 'label' ) || field.parentElement?.querySelector( 'label' ), field );
		// The label's words as a visitor reads them, spaces collapsed and case folded: what pairs a draft field with its live field
		// where their names differ. They are the label's own text, else (a label whose words sit in a child, `<label><span>Name</span>
		// <span>*</span></label>`) the own text of its child with the most letters and digits, a required marker never.
		const ownText = ( el ) => [ ...el.childNodes ].filter( ( n ) => 3 === n.nodeType ).map( ( n ) => n.textContent ).join( ' ' ).replace( /\(\s*required\s*\)/gi, '' );
		const letters = ( el ) => ( ownText( el ).match( /[\p{L}\p{N}]/gu ) || [] ).length;
		let wordsAt = label && letters( label ) ? label : null;
		for ( const el of label && ! wordsAt ? label.querySelectorAll( '*' ) : [] ) {
			if ( ! el.contains( field ) && ! el.closest( 'button, select, datalist, textarea' ) && letters( el ) > ( wordsAt ? letters( wordsAt ) : 0 ) ) {
				wordsAt = el;
			}
		}
		const words = wordsAt ? ownText( wordsAt ).replace( /\s+/g, ' ' ).trim().toLowerCase() : '';
		return { field: read( field, restProps ), label: label ? readLabel( label, labelProps ) : null, labelText: words, type: field.type || field.tagName.toLowerCase(), layout: layoutOf( field ), honeypot: Boolean( field.closest( '.sgs-form__honeypot' ) ), name: field.name || field.id || '', shown: field.getClientRects().length > 0, laterStep: Boolean( field.closest( '.sgs-form-step--hidden' ) ) && ! field.closest( '.sgs-form-field--hidden' ) };
	} );
}

// In page: the text of the first consent checkbox's label, as the visitor reads it.
function consentFacts( [ finder, resolveSrc, props, normalSrc ] ) {
	// eslint-disable-next-line no-new-func
	const root = new Function( `return (${ resolveSrc });` )()( finder );
	const box = root?.querySelector( 'input[type=checkbox]' );
	const label = box && ( box.closest( 'label' ) || box.parentElement );
	const text = label && ( label.querySelector( '.sgs-form-field__consent-text' ) || label );
	// eslint-disable-next-line no-new-func
	const normalBox = new Function( `return (${ normalSrc });` )();
	const normal = text ? normalBox( text ) : null;
	return text ? { ...Object.fromEntries( props.map( ( p ) => [ p, getComputedStyle( text ).getPropertyValue( p ).trim() ] ) ), ...( normal ? { normalLineHeight: normal } : {} ) } : null;
}

// The vertical offset a CSS transform and the translate property add to a box, in px (the matrix's f, or a matrix3d's 14th value).
export function translateY( { translate, transform } ) {
	const ty = 'string' === typeof translate && 'none' !== translate ? parseFloat( translate.trim().split( /\s+/ )[ 1 ] ) || 0 : 0;
	const m = /^matrix(3d)?\(([^)]*)\)$/.exec( String( transform ?? '' ).trim() );
	const v = m ? m[ 2 ].split( ',' ).map( parseFloat ) : [];
	return ty + ( m ? ( m[ 1 ] ? v[ 13 ] : v[ 5 ] ) || 0 : 0 );
}

// The CSS `top` a floated label holds, as a visitor sees it: its layout top plus the transform's vertical shift, to two decimals.
export function floatedTop( label ) {
	return null === label?.layoutTop || undefined === label?.layoutTop ? null : `${ Math.round( ( label.layoutTop + translateY( label ) ) * 100 ) / 100 }px`;
}

async function focusRead( page, { finder, resolveSrc } ) {
	const read = await focusProbe( page, { finder, resolveSrc } );
	return read?.label ? { ...read, label: { 'font-size': read.label[ 'font-size' ], color: read.label.color, top: floatedTop( read.label ) } } : read;
}

async function focusProbe( page, { finder, resolveSrc } ) {
	return page.evaluate( ( [ f, src, props, selector, holderSrc ] ) => {
		// eslint-disable-next-line no-new-func
		const root = new Function( `return (${ src });` )()( f );
		// eslint-disable-next-line no-new-func
		const textHolder = new Function( `return (${ holderSrc });` )();
		// A visitor never reaches the honeypot, so the focus look is read on the first real field.
		const field = [ ...( root?.querySelectorAll( selector ) ?? [] ) ].find( ( el ) => ! el.closest( '.sgs-form__honeypot' ) );
		if ( ! field ) {
			return null;
		}
		field.scrollIntoView( { block: 'center' } );
		field.focus( { focusVisible: true } );
		const label = textHolder( ( field.id && root.querySelector( `label[for="${ CSS.escape( field.id ) }"]` ) ) || field.closest( 'label' ) || field.parentElement?.querySelector( 'label' ), field );
		return new Promise( ( done ) => setTimeout( () => {
			const cs = getComputedStyle( field );
			const read = Object.fromEntries( props.map( ( p ) => [ p, cs.getPropertyValue( p ).trim() ] ) );
			const ls = label ? getComputedStyle( label ) : null;
			// The label's layout top from its containing block (the field's box), read with the transform properties off, and the
			// translation those properties add: a draft floats its label by `top` or by a translate, and `floatedTop` sums the two.
			const box = label?.offsetParent ?? field.parentElement;
			const seen = ls ? { 'font-size': ls.fontSize, color: ls.color, translate: ls.translate, transform: ls.transform } : null;
			let layoutTop = null;
			if ( label && box ) {
				const held = [ 'transform', 'translate', 'scale', 'rotate', 'transition' ].map( ( p ) => [ p, label.style.getPropertyValue( p ), label.style.getPropertyPriority( p ) ] );
				[ 'transform', 'translate', 'scale', 'rotate' ].forEach( ( p ) => label.style.setProperty( p, 'none', 'important' ) );
				label.style.setProperty( 'transition', 'none', 'important' );
				layoutTop = label.getBoundingClientRect().top - box.getBoundingClientRect().top;
				held.forEach( ( [ p, v, pr ] ) => ( v ? label.style.setProperty( p, v, pr ) : label.style.removeProperty( p ) ) );
			}
			done( { read, label: seen ? { ...seen, layoutTop } : null } );
			field.blur();
		}, 500 ) );
	}, [ finder, resolveSrc, FIELD_FOCUS_PROPS, FIELD_SELECTOR, textHolderSrc ] );
}

// Draft only: the component's step key and the steps its form shows, read by setting each step.
async function stepsRead( page, { finder, resolveSrc, tpl } ) {
	const name = /^(?:Root>)?(\w+)@/.exec( String( tpl ?? '' ) )?.[ 1 ];
	if ( ! name ) {
		return null;
	}
	const reach = ( n ) => page.evaluate( ( [ comp, step ] ) => {
		const host = document.querySelector( `[data-sc-name="${ CSS.escape( comp ) }"]` );
		const k = host && Object.keys( host ).find( ( x ) => x.startsWith( '__reactFiber$' ) );
		let f = k ? host[ k ] : null;
		while ( f && ! ( f.stateNode && f.stateNode.logic ) ) {
			f = f.return;
		}
		const logic = f?.stateNode?.logic;
		const key = logic && Object.keys( logic.state ).find( ( x ) => /^step$/i.test( x ) && 'number' === typeof logic.state[ x ] );
		if ( ! key ) {
			return null;
		}
		logic.setState( { [ key ]: step } );
		return new Promise( ( done ) => setTimeout( () => done( key ), 400 ) );
	}, [ name, n ] );
	const steps = [];
	let key = null;
	for ( let n = 0; n < 8; n++ ) {
		key = await reach( n );
		if ( ! key ) {
			break;
		}
		steps.push( await page.evaluate( fieldsOf, [ finder, resolveSrc, FIELD_REST_PROPS, LABEL_PROPS, FIELD_SELECTOR, textHolderSrc, normalSrc ] ) );
	}
	key && ( await reach( 0 ) );
	return key ? steps : null;
}

async function formProbe( page, args ) {
	const { finder, resolveSrc, side } = args;
	const first = await page.evaluate( fieldsOf, [ finder, resolveSrc, FIELD_REST_PROPS, LABEL_PROPS, FIELD_SELECTOR, textHolderSrc, normalSrc ] );
	let fields = first;
	let steps = 1;
	if ( 'draft' === side ) {
		const reached = await stepsRead( page, args );
		if ( reached ) {
			steps = reached.length;
			fields = reached.flat();
		}
	}
	if ( ! fields.length ) {
		return null;
	}
	const focused = await focusRead( page, args );
	return { fields, steps, focus: focused?.read ?? null, focusLabel: focused?.label ?? null, consent: await page.evaluate( consentFacts, [ finder, resolveSrc, CONSENT_PROPS, normalSrc ] ) };
}

// In page: the tiles of a field ({ group }) and the indices of the two a read names: `rest`, the resting tile (the first in no state at
// load: `resting`, the source of lib/resting-copy.mjs::restingCopyIndex), and `picked`, the first chosen tile. A tile is chosen when a
// state matcher ({ attr, value }; a null value is any value but "false") puts it in a state or it holds a checked input; where none of
// the tiles is, the one alone in its paint among two or more that share another is it. `picked` is null where no tile is chosen or
// every tile is (then no tile rests and the first stands).
export function tilesOf( root, matchers, resting ) {
	const first = root && ( root.matches( 'button, [role=radio], label' ) ? root : root.querySelector( '.sgs-form-tile, button' ) );
	if ( ! first ) {
		return null;
	}
	const group = [ ...( first.parentElement?.children ?? [] ) ].filter( ( e ) => e.tagName === first.tagName );
	const on = ( e ) => matchers.some( ( m ) => e.hasAttribute( m.attr ) && ( null === m.value ? 'false' !== e.getAttribute( m.attr ) : e.getAttribute( m.attr ) === m.value ) ) || !! e.querySelector( 'input:checked' );
	let states = group.map( on );
	const says = ( e ) => matchers.some( ( m ) => e.hasAttribute( m.attr ) ) || !! e.querySelector( 'input[type=radio], input[type=checkbox]' );
	// Plain buttons say nothing: the tile alone in its paint, among two or more that share another, is the one chosen. Where any
	// tile states whether it is chosen, the paint says nothing about it.
	if ( ! group.some( says ) && group.length > 2 ) {
		const looks = group.map( ( e ) => {
			const s = getComputedStyle( e );
			return [ s.backgroundColor, s.color, s.borderTopColor ].join( '|' );
		} );
		const times = looks.map( ( l ) => looks.filter( ( x ) => x === l ).length );
		if ( 2 === new Set( looks ).size && 1 === times.filter( ( n ) => 1 === n ).length ) {
			states = times.map( ( n ) => 1 === n );
		}
	}
	const at = resting( states );
	return { group, rest: at < 0 ? Math.max( group.indexOf( first ), 0 ) : at, picked: at < 0 || ! states.includes( true ) ? null : states.indexOf( true ) };
}
const restingSrc = restingCopyIndex.toString();
const tilesSrc = tilesOf.toString();

// The plan a probe follows ({ rest, picked, count }: tile indices), read in the page as it stands.
async function tilePlan( page, { finder, resolveSrc, matchers } ) {
	return page.evaluate( ( [ f, src, m, tSrc, rSrc ] ) => {
		// eslint-disable-next-line no-new-func
		const root = new Function( `return (${ src });` )()( f );
		// eslint-disable-next-line no-new-func
		const tiles = new Function( `return (${ tSrc });` )()( root, m, new Function( `return (${ rSrc });` )() );
		return tiles ? { rest: tiles.rest, picked: tiles.picked, count: tiles.group.length } : null;
	}, [ finder, resolveSrc, matchers, tilesSrc, restingSrc ] );
}

function tileFacts( [ finder, resolveSrc, props, checkProps, labelProps, index ] ) {
	// eslint-disable-next-line no-new-func
	const root = new Function( `return (${ resolveSrc });` )()( finder );
	const first = root && ( root.matches( 'button, [role=radio], label' ) ? root : root.querySelector( '.sgs-form-tile, button' ) );
	const group = [ ...( first?.parentElement?.children ?? [] ) ].filter( ( e ) => e.tagName === first.tagName );
	const tile = group[ index ];
	if ( ! tile ) {
		return null;
	}
	const read = ( el, p ) => Object.fromEntries( p.map( ( x ) => [ x, getComputedStyle( el ).getPropertyValue( x ).trim() ] ) );
	// Where a visitor sees the tick: a corner badge (absolute) or in line with the text. A block's inline tick is positioned (relative, to
	// hold its drawn mark) where a draft's is static, so `position` itself says nothing about the placement.
	const placementOf = ( el ) => ( 'none' === getComputedStyle( el ).display ? null : 'absolute' === getComputedStyle( el ).position ? 'corner' : 'inline-start' );
	// How the element stands as a visitor sees it: the translate, rotate and scale properties and the transform composed into one
	// matrix (CSS applies them in that order), to two decimals. The framework's hover motion moves an element through translate and
	// scale where a draft's rule uses transform, so the transform property alone says nothing about whether the element moved.
	const poseOf = ( el ) => {
		const cs = getComputedStyle( el );
		const m = new DOMMatrix();
		const nums = ( v ) => String( v ).split( /\s+/ ).map( parseFloat );
		if ( 'none' !== cs.translate ) {
			const [ x, y = 0 ] = nums( cs.translate );
			m.translateSelf( x, y );
		}
		if ( 'none' !== cs.rotate ) {
			m.rotateSelf( 0, 0, nums( cs.rotate ).pop() );
		}
		if ( 'none' !== cs.scale ) {
			const [ x, y = x ] = nums( cs.scale );
			m.scaleSelf( x, y );
		}
		'none' !== cs.transform && m.multiplySelf( new DOMMatrix( cs.transform ) );
		const r = ( n ) => ( Math.round( n * 100 ) / 100 ) + 0;
		return `matrix(${ [ m.a, m.b, m.c, m.d, m.e, m.f ].map( r ).join( ', ' ) })`;
	};
	// The tick: the block's own badge, else a small absolute badge, else an inline svg (a draft's tick before the label).
	const check = tile.querySelector( '.sgs-form-tile__check' ) || [ ...tile.querySelectorAll( '*' ) ].find( ( e ) => 'absolute' === getComputedStyle( e ).position && parseFloat( getComputedStyle( e ).width ) <= 48 ) || tile.querySelector( 'svg' );
	const label = tile.querySelector( '.sgs-form-tile__label' ) || tile.firstElementChild;
	const r = tile.getBoundingClientRect();
	const host = tile.closest( '[data-sc-name]' );
	return { tile: { ...read( tile, props ), pose: poseOf( tile ) }, check: check ? { ...read( check, checkProps ), placement: placementOf( check ) } : null, label: label ? read( label, labelProps ) : null, at: { x: r.left + r.width / 2, y: r.top + r.height / 2 }, hovered: tile.matches( ':hover' ), tplId: tile.getAttribute( 'data-dc-tpl' ), dc: host?.getAttribute( 'data-sc-name' ) ?? null };
}

// Puts the pointer on tile number `index` of the field. Smooth scrolling can carry the page on after it lands, so the box is re-read
// until it holds still and the landing confirmed by :hover. Returns where it stands, or null where there is no such tile.
async function aimAt( page, { finder, resolveSrc, index } ) {
	const where = () => page.evaluate( ( [ f, src, n ] ) => {
		// eslint-disable-next-line no-new-func
		const root = new Function( `return (${ src });` )()( f );
		const first = root && ( root.matches( 'button, [role=radio], label' ) ? root : root.querySelector( '.sgs-form-tile, button' ) );
		const el = [ ...( first?.parentElement?.children ?? [] ) ].filter( ( e ) => e.tagName === first.tagName )[ n ];
		if ( ! el ) {
			return null;
		}
		el.scrollIntoView( { block: 'center' } );
		const r = el.getBoundingClientRect();
		return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
	}, [ finder, resolveSrc, index ] );
	let at = await where();
	// An entrance still to play or playing moves the tile after it is found: it ends before the tile is aimed at.
	if ( at ) {
		await settleAfter( page, 300 );
		at = await where();
	}
	for ( let i = 0; at && i < 8; i++ ) {
		// A poll interval, not a wait for something: the tile's position is read again until two reads agree (the loop's own condition, at most 8 reads).
		await page.waitForTimeout( 300 );
		const now = await where();
		const still = now && Math.abs( now.x - at.x ) < PX_TOL && Math.abs( now.y - at.y ) < PX_TOL;
		at = now;
		if ( still ) {
			break;
		}
	}
	return at;
}

// Whether choosing another tile (`other`, a tile number) leaves the chosen tile (`chosen`, a tile number) chosen (several answers) or
// moves the choice (one): the chosen tile's ground after the other tile is clicked, against its chosen ground. Null where there is
// no other tile or the chosen ground is not read.
async function multiRead( page, { finder, resolveSrc, selected, chosen, other } ) {
	const ground = selected?.tile?.[ 'background-color' ];
	const at = ground ? await aimAt( page, { finder, resolveSrc, index: other } ) : null;
	if ( ! at ) {
		return null;
	}
	await page.mouse.click( at.x, at.y );
	await page.mouse.move( 1, 1 );
	await settleAfter( page, 700 );
	await aimAt( page, { finder, resolveSrc, index: chosen } );
	await page.mouse.move( 1, 1 );
	await settleAfter( page, 400 );
	const after = await page.evaluate( tileFacts, [ finder, resolveSrc, [ 'background-color' ], [], [], chosen ] );
	return after?.tile?.[ 'background-color' ] === ground;
}

// In page: tile `index` of the field, or null.
function tileAt( finder, resolveSrc, index ) {
	// eslint-disable-next-line no-new-func
	const root = new Function( `return (${ resolveSrc });` )()( finder );
	const first = root && ( root.matches( 'button, [role=radio], label' ) ? root : root.querySelector( '.sgs-form-tile, button' ) );
	return [ ...( first?.parentElement?.children ?? [] ) ].filter( ( e ) => e.tagName === first.tagName )[ index ] ?? null;
}
const tileAtSrc = tileAt.toString();

// In page: notes on the window whether the next click reaches tile `index`.
function watchClick( [ atSrc, finder, resolveSrc, index ] ) {
	// eslint-disable-next-line no-new-func
	const tile = new Function( `return (${ atSrc });` )()( finder, resolveSrc, index );
	window.sgsTileClicked = false;
	tile?.addEventListener( 'click', () => ( window.sgsTileClicked = true ), { capture: true, once: true } );
}

// In page: whether tile `index` was picked by the click. A tile with a state to say it by (an ARIA state of the vocabulary, a
// radio or a tick box) says so; a plain button says nothing, so the click reaching it is the proof.
function tilePicked( [ atSrc, finder, resolveSrc, matchers, index ] ) {
	// eslint-disable-next-line no-new-func
	const tile = new Function( `return (${ atSrc });` )()( finder, resolveSrc, index );
	if ( ! tile ) {
		return false;
	}
	const on = matchers.some( ( m ) => tile.hasAttribute( m.attr ) && ( null === m.value ? 'false' !== tile.getAttribute( m.attr ) : tile.getAttribute( m.attr ) === m.value ) ) || !! tile.querySelector( 'input:checked' );
	const says = matchers.some( ( m ) => tile.hasAttribute( m.attr ) ) || !! tile.querySelector( 'input[type=radio], input[type=checkbox]' );
	return on || ( ! says && true === window.sgsTileClicked );
}

// Clicks tile `index` and reads it picked. A tile still moving in when aimed at is aimed at once more; a second miss fails the
// read, so an unpicked look is never recorded as the picked one.
async function pickTile( page, { finder, resolveSrc, matchers, index, at, args } ) {
	let aim = at;
	for ( let attempt = 0; attempt < 2; attempt++ ) {
		await page.evaluate( watchClick, [ tileAtSrc, finder, resolveSrc, index ] );
		await page.mouse.click( aim.x, aim.y );
		await page.mouse.move( 1, 1 );
		await settleAfter( page, 700 );
		if ( await page.evaluate( tilePicked, [ tileAtSrc, finder, resolveSrc, matchers, index ] ) ) {
			return page.evaluate( tileFacts, args( index ) );
		}
		aim = ( await aimAt( page, { finder, resolveSrc, index } ) ) ?? aim;
	}
	throw new Error( `tile probe: tile ${ index + 1 } of ${ finder } not read, two clicks left it unpicked` );
}

// The resting tile (the first in no ARIA state at load) read at rest and hovered; the selected look is the tile the page draws picked,
// read as it stands, or with none picked the resting tile clicked and read. Multi: choosing another tile (the resting one where a tile
// is drawn picked, else the one after it) leaves the chosen tile chosen or not.
async function tileProbe( page, { finder, resolveSrc, matchers } ) {
	// A pointer left over a tile paints its hover look, which reads as a different state.
	await page.mouse.move( 1, 1 );
	await settleAfter( page, 700 );
	const plan = await tilePlan( page, { finder, resolveSrc, matchers } );
	if ( ! plan ) {
		return null;
	}
	const args = ( index ) => [ finder, resolveSrc, TILE_PROPS, CHECK_PROPS, LABEL_PROPS, index ];
	const at = await aimAt( page, { finder, resolveSrc, index: plan.rest } );
	if ( ! at || ! ( await page.evaluate( tileFacts, args( plan.rest ) ) ) ) {
		return null;
	}
	const rest = await page.evaluate( tileFacts, args( plan.rest ) );
	let hover = null;
	for ( let i = 0; i < 3 && ! hover?.hovered; i++ ) {
		await page.mouse.move( at.x, at.y );
		await settleAfter( page, 700 );
		hover = await page.evaluate( tileFacts, args( plan.rest ) );
	}
	const chosen = null === plan.picked ? plan.rest : plan.picked;
	await page.mouse.move( 1, 1 );
	await settleAfter( page, 700 );
	const selected = null === plan.picked
		? await pickTile( page, { finder, resolveSrc, matchers, index: chosen, at: ( await aimAt( page, { finder, resolveSrc, index: chosen } ) ) ?? at, args } )
		: await page.evaluate( tileFacts, args( chosen ) );
	const other = null === plan.picked ? plan.rest + 1 : plan.rest;
	return { rest, hover: hover?.hovered ? hover : null, selected, multi: await multiRead( page, { finder, resolveSrc, selected, chosen, other } ) };
}

// sgs/form-field-consent: the painted size of its tick box (the checkbox itself, as the draft and the block both draw it).
async function consentBoxProbe( page, { finder, resolveSrc } ) {
	return page.evaluate( ( [ f, src ] ) => {
		// eslint-disable-next-line no-new-func
		const root = new Function( `return (${ src });` )()( f );
		const box = root && ( root.matches( 'input[type=checkbox]' ) ? root : root.querySelector( 'input[type=checkbox]' ) );
		const r = box?.getBoundingClientRect();
		const px = ( n ) => `${ Math.round( n * 100 ) / 100 }px`;
		return r && r.width > 0 ? { box: { width: px( r.width ), height: px( r.height ) } } : null;
	}, [ finder, resolveSrc ] );
}

// The ARIA state matchers the tile probe tells a picked tile by: the framework DB's states vocabulary (lib/skeleton-state-copies.mjs::
// ariaStates), as { attr, value } pairs.
let vocabulary = null;
function ariaMatchers() {
	if ( ! vocabulary ) {
		const db = openDb();
		try {
			vocabulary = ariaStates( statesVocabulary( db ).rows ).map( ( { attr, value } ) => ( { attr, value } ) );
		} finally {
			db.close();
		}
	}
	return vocabulary;
}

// In page: the look a form gives its wrong fields. Every real field is read at rest, the form's action button is pressed with
// every field empty (a submit, or the step's Continue), and the first field whose border or background changed is read again:
// { 'border-top-color'?, 'background-color'?, line?, fields } (only the properties that changed, read with the focus left; `line` is
// the error line's type, `fields` is how many fields changed), or
// null where nothing changed (a draft that refuses nothing, or one whose form is replaced by its sent state).
async function errorProbe( [ finder, resolveSrc, selector ] ) {
	// eslint-disable-next-line no-new-func
	const root = new Function( `return (${ resolveSrc });` )()( finder );
	if ( ! root ) {
		return null;
	}
	const shown = ( el ) => {
		const r = el.getBoundingClientRect();
		return r.width > 0 && r.height > 0 && 'hidden' !== getComputedStyle( el ).visibility;
	};
	const look = ( el ) => ( { 'border-top-color': getComputedStyle( el ).borderTopColor, 'background-color': getComputedStyle( el ).backgroundColor, 'box-shadow': getComputedStyle( el ).boxShadow } );
	const fields = [ ...root.querySelectorAll( selector ) ].filter( ( el ) => ! el.closest( '.sgs-form__honeypot' ) && shown( el ) );
	const buttons = [ ...root.querySelectorAll( 'button, input[type=submit]' ) ].filter( ( b ) => shown( b ) && ! b.disabled );
	const action = buttons.find( ( b ) => 'submit' === b.type ) || buttons[ buttons.length - 1 ];
	if ( ! fields.length || ! action ) {
		return null;
	}
	// The rest look is read with no field focused and every transition over: a field read on its way out of focus gives its
	// resting look back as an error look after the press.
	document.activeElement?.blur?.();
	await new Promise( ( done ) => setTimeout( done, 600 ) );
	const rest = fields.map( look );
	// The elements drawing words of their own, with the words each draws.
	const worded = () => new Map( [ ...root.querySelectorAll( '*' ) ].filter( shown ).map( ( el ) => [ el, [ ...el.childNodes ].filter( ( n ) => 3 === n.nodeType ).map( ( n ) => n.textContent ).join( '' ).trim() ] ).filter( ( [ , words ] ) => words ) );
	const before = worded();
	action.click();
	// A press focuses the first wrong field, and its focus look covers the error look: the focus is left and its transition waited out.
	setTimeout( () => document.activeElement?.blur?.(), 300 );
	return new Promise( ( done ) => setTimeout( () => {
		const changed = fields.map( ( el, i ) => ( el.isConnected ? [ look( el ), rest[ i ] ] : null ) ).filter( ( p ) => p && ( p[ 0 ][ 'border-top-color' ] !== p[ 1 ][ 'border-top-color' ] || p[ 0 ][ 'background-color' ] !== p[ 1 ][ 'background-color' ] ) );
		if ( ! changed.length ) {
			return done( null );
		}
		const [ now, was ] = changed[ 0 ];
		// The error line: the first words the press brought that follow the first wrong field.
		const wrong = fields.find( ( el ) => el.isConnected && ( look( el )[ 'border-top-color' ] !== rest[ fields.indexOf( el ) ][ 'border-top-color' ] || look( el )[ 'background-color' ] !== rest[ fields.indexOf( el ) ][ 'background-color' ] ) );
		const brought = [ ...worded() ].filter( ( [ el, words ] ) => before.get( el ) !== words ).map( ( [ el ] ) => el );
		// Marked for the last pass, which reads a field's error line as part of the field (lib/apply-draft-side.mjs).
		brought.forEach( ( el ) => el.setAttribute( 'data-sgs-error-line', '' ) );
		const line = brought.find( ( el ) => wrong.compareDocumentPosition( el ) & Node.DOCUMENT_POSITION_FOLLOWING );
		const type = line ? { line: { 'font-size': getComputedStyle( line ).fontSize, 'font-weight': getComputedStyle( line ).fontWeight } } : {};
		done( { ...Object.fromEntries( Object.keys( now ).filter( ( p ) => now[ p ] !== was[ p ] ).map( ( p ) => [ p, now[ p ] ] ) ), ...type, fields: changed.length } );
	}, 1000 ) );
}

// The error look of each form key (`blocks[ key ]` is sgs/form): { key: look }, read last because it presses the form's button and
// leaves the form showing its errors. Nothing leaves the page: a write request is refused while the button is pressed.
export async function errorRead( page, { keys, finderOf, resolveSrc, blocks } ) {
	const out = {};
	const guard = ( route ) => ( [ 'GET', 'HEAD', 'OPTIONS' ].includes( route.request().method() ) ? route.fallback() : route.abort() );
	await page.route( '**/*', guard );
	try {
		for ( const key of keys.filter( ( k ) => 'sgs/form' === blocks?.[ k ] ) ) {
			const look = await page.evaluate( errorProbe, [ finderOf( key ), resolveSrc, FIELD_SELECTOR ] );
			look && ( out[ key ] = look );
		}
	} finally {
		await page.unroute( '**/*', guard );
	}
	return out;
}

export async function probeRead( page, { keys, finderOf, resolveSrc, tpls, blocks, side, matchers = null } ) {
	const out = {};
	const probeOf = { 'sgs/form-field-tiles': tileProbe, 'sgs/form-field-consent': consentBoxProbe };
	for ( const key of keys ) {
		const args = { finder: finderOf( key ), resolveSrc, tpl: tpls[ key ], side, matchers: matchers ?? ( 'sgs/form-field-tiles' === blocks[ key ] ? ariaMatchers() : [] ) };
		const facts = await ( probeOf[ blocks[ key ] ] ?? formProbe )( page, args );
		facts && ( out[ key ] = facts );
	}
	return out;
}
