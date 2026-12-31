// Walks a form that shows one step at a time: fills what is empty, presses its forward button, and says whether the page moved on.
// Nothing leaves the browser: once `holdPosts` is on, every request that could store something is answered here.
export async function holdPosts( page, body = '{}' ) {
	await page.route( '**/*', ( route ) => ( /^(GET|HEAD)$/.test( route.request().method() ) ? route.fallback() : route.fulfill( { status: 200, contentType: 'application/json', body } ) ) );
}

const FORWARD = /^\s*(continue|next)\b/i;
const seen = ( page ) => page.evaluate( () => [ ...document.querySelectorAll( 'label,legend,h2,h3' ) ].filter( ( e ) => e.getClientRects().length ).map( ( e ) => e.textContent.trim() ).join( '|' ) );
const forward = async ( page ) => {
	for ( const b of await page.locator( 'button:visible' ).all() ) {
		if ( FORWARD.test( await b.innerText().catch( () => '' ) ) && await b.isEnabled() && await b.evaluate( ( e ) => !! ( e.closest( 'form' ) ?? e.closest( 'main' ) )?.querySelector( 'input,select,textarea' ) ) ) {
			return b;
		}
	}
	return null;
};

export async function fillVisible( page ) {
	const typed = { email: 'visitor@example.com', tel: '07123456789', number: '1', date: '2027-01-15', time: '10:00', url: 'https://example.com' };
	for ( const e of await page.locator( 'main input:visible, main textarea:visible' ).all() ) {
		const f = await e.evaluate( ( x ) => ( { type: x.type, value: x.value, said: `${ x.name } ${ x.autocomplete } ${ x.placeholder } ${ x.labels?.[ 0 ]?.textContent ?? x.parentElement?.textContent ?? '' }`.toLowerCase() } ), null, { timeout: 3000 } ).catch( () => null );
		if ( ! f || f.value && ! /radio|checkbox/.test( f.type ) || /radio|checkbox|file|range|submit|search/.test( f.type ) ) {
			continue;
		}
		const words = typed[ f.type ] ?? ( /post ?code/.test( f.said ) ? 'B10 0AA' : /e-?mail/.test( f.said ) ? typed.email : /phone|mobile/.test( f.said ) ? typed.tel : 'Test entry' );
		await e.fill( words, { timeout: 1500 } ).catch( () => {} );
	}
	await page.evaluate( () => {
		for ( const s of document.querySelectorAll( 'main select' ) ) {
			const o = [ ...s.options ].find( ( x ) => x.value && ! x.disabled );
			if ( s.getClientRects().length && ! s.value && o ) {
				s.value = o.value;
				s.dispatchEvent( new Event( 'input', { bubbles: true } ) );
				s.dispatchEvent( new Event( 'change', { bubbles: true } ) );
			}
		}
		const groups = new Set();
		for ( const r of document.querySelectorAll( 'main input[type=radio],main input[type=checkbox]' ) ) {
			const box = r.closest( 'label' ) ?? r;
			const key = 'radio' === r.type ? r.name : `${ r.name }${ r.required ? r.id : '' }`;
			const held = [ ...document.getElementsByName( r.name ) ].some( ( x ) => x.checked );
			if ( box.getClientRects().length && ! groups.has( key ) && ! held ) {
				r.click();
			}
			groups.add( key );
		}
	} );
}

// Choices drawn as buttons are asked for by the form itself: the first of each group it complains about is picked.
const pickAsked = ( page ) => page.evaluate( () => {
	const asks = [ ...document.querySelectorAll( 'main *' ) ].filter( ( e ) => ! e.children.length && e.getClientRects().length && /please (choose|select|pick)|(choose|select|pick) (at least|one|an option)/i.test( e.textContent ) );
	return asks.map( ( e ) => {
		let x = e.parentElement;
		while ( x && 'MAIN' !== x.tagName && ! x.querySelector( 'button,[role=radio],[role=checkbox]' ) ) {
			x = x.parentElement;
		}
		const b = x && 'MAIN' !== x.tagName ? x.querySelector( 'button,[role=radio],[role=checkbox]' ) : null;
		b?.click();
		return !! b;
	} ).some( Boolean );
} );

// Fills the step on show and moves to the next. False where there is no further step, or the form would not move.
export async function nextStep( page ) {
	if ( ! await forward( page ) ) {
		return false;
	}
	const before = await seen( page );
	await fillVisible( page );
	const button = await forward( page );
	await button?.click( { timeout: 3000 } ).catch( () => {} );
	await page.waitForTimeout( 900 );
	if ( before !== await seen( page ) ) {
		return true;
	}
	if ( ! await pickAsked( page ) ) {
		return false;
	}
	await ( await forward( page ) )?.click( { timeout: 3000 } ).catch( () => {} );
	await page.waitForTimeout( 900 );
	return before !== await seen( page );
}

// Reads `done` every 500 ms, for 10 s at most; true once it answers yes.
export async function until( page, done ) {
	for ( let waited = 0; waited < 10000; waited += 500 ) {
		await page.waitForTimeout( 500 );
		if ( await done() ) {
			return true;
		}
	}
	return false;
}

// A send button as it reads before and while it sends. One offering another send belongs to the sent panel.
const SEND = /^\s*(submit(ting)?|send(ing)?)\b(?![\s\S]*\b(another|again)\b)/i;

// Fills the last step on show and presses its send button, for the view a sent form draws. Call only after holdPosts: the answer
// is made here and nothing reaches a server. `pick`: a send refused for a choice drawn as buttons is tried once more with the first of each picked.
// True once the form reads as sent, its send button gone; false where it still stands; null where there is none to press.
export async function sendForm( page, { pick = false } = {} ) {
	await fillVisible( page );
	// A send is refused until the consent box is ticked and each choice group has an answer; an optional box stays as it is.
	await page.evaluate( () => {
		const groups = new Set();
		for ( const box of document.querySelectorAll( 'main input[type=checkbox], main input[type=radio]' ) ) {
			const radio = 'radio' === box.type;
			const answered = radio && ( groups.has( box.name ) || document.querySelector( `input[name="${ box.name }"]:checked` ) );
			groups.add( radio ? box.name : '' );
			if ( ! box.checked && ! answered && box.parentElement.getClientRects().length && ! /optional/i.test( box.labels?.[ 0 ]?.textContent ?? '' ) ) {
				box.click();
			}
		}
	} );
	const button = page.locator( 'main button:visible' ).filter( { hasText: /^\s*(submit|send)\b/i } ).first();
	if ( ! await button.count() ) {
		return null;
	}
	const standing = () => page.locator( 'main button:visible' ).filter( { hasText: SEND } ).count();
	const were = await standing();
	await button.click( { timeout: 3000 } ).catch( () => {} );
	await page.waitForTimeout( 1500 );
	if ( pick && await button.isVisible() && await pickAsked( page ) ) {
		await button.click( { timeout: 3000 } ).catch( () => {} );
		await page.waitForTimeout( 1500 );
	}
	return until( page, async () => await standing() < were );
}
