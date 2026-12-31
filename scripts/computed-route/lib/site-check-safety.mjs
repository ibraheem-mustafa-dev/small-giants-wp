// What keeps a site check's form submissions harmless (Spec 48 §3.7). Forms are submitted on a local copy only, and only once that
// copy's own WordPress shows it holds its mail and names no webhook; and no browser of the check can send an order or a payment, or
// write anything to another host. site-check.mjs calls both before anything is submitted.

const LOCAL_HOSTS = [ 'localhost', '127.0.0.1', '[::1]' ];
const MARK = 'SGS-MAIL-HELD';

const urlOf = ( address ) => {
	try {
		return new URL( address );
	} catch {
		return null;
	}
};

export const isLocalBase = ( base ) => LOCAL_HOSTS.includes( urlOf( base )?.hostname );

// A copy on this machine: a local address, and a pluginDir inside WSL, so its wp-cli is that copy's own and never a server's.
export const isLocalCopy = ( { target, base } ) => isLocalBase( base ) && /^\/\/wsl\.localhost\//.test( String( target.pluginDir || '' ) );

// Read inside the copy's WordPress: its own address, what a send would get back (false = held), where wp_mail() is defined (a mail
// plugin that replaces it skips that filter) and the webhook a form would post to.
export const MAIL_HELD_PHP = `
$sent = apply_filters( 'pre_wp_mail', null, array( 'to' => 'site-check@example.invalid', 'subject' => 'site check', 'message' => '', 'headers' => array(), 'attachments' => array() ) );
echo '${ MARK } ' . wp_json_encode( array(
	'home'    => get_option( 'home' ),
	'held'    => false === $sent,
	'mailer'  => wp_normalize_path( ( new ReflectionFunction( 'wp_mail' ) )->getFileName() ),
	'webhook' => (string) apply_filters( 'sgs_form_webhook_url', get_option( 'sgs_n8n_webhook_url', '' ), 'site-check' ),
) );
`;

// Why a form must not be submitted on this copy, or null. `runPhp( php )` runs inside its WordPress (null when it has none).
export function mailNotHeld( { runPhp, base } ) {
	let got;
	try {
		const out = String( runPhp( MAIL_HELD_PHP ) );
		got = JSON.parse( out.slice( out.indexOf( MARK ) + MARK.length ).split( '\n' )[ 0 ] );
	} catch ( e ) {
		return `held mail cannot be proven: the copy's WordPress did not answer (${ String( e.message ).split( '\n' )[ 0 ].slice( 0, 160 ) })`;
	}
	if ( urlOf( got.home )?.port !== urlOf( base )?.port || ! isLocalBase( got.home ) ) {
		return `held mail cannot be proven: the WordPress answering is at ${ got.home }, not ${ base }`;
	}
	if ( true !== got.held ) {
		return 'the copy does not hold its mail (nothing answers false on pre_wp_mail; scripts/local-wp adds local-block-mail.php)';
	}
	if ( ! String( got.mailer ).endsWith( '/wp-includes/pluggable.php' ) ) {
		return `a plugin replaces wp_mail() (${ got.mailer }), so the held-mail filter may never run`;
	}
	return got.webhook ? 'the copy names a form webhook (sgs_n8n_webhook_url), so a submission would leave the machine' : null;
}

const ORDER_URL = /\/wc\/store(\/v\d+)?\/checkout|wc-ajax=checkout|order-pay|add-payment-method/i;
const ORDER_BODY = /woocommerce_checkout_place_order|woocommerce_pay\b|woocommerce_add_payment_method|\/wc\/store(\/v\d+)?\/checkout/i;

// Why a request of the check's browser is stopped, or null. `method` is the one the server acts on (a method override header
// wins), so the Store API's draft-order update (PUT) passes and placing the order (POST) does not. Reads always pass.
export function refusedRequest( { method, url, body = '' }, base ) {
	const verb = String( method ).toUpperCase();
	if ( [ 'GET', 'HEAD', 'OPTIONS' ].includes( verb ) ) {
		return null;
	}
	if ( urlOf( url )?.host !== urlOf( base )?.host ) {
		return 'a write to another host';
	}
	let address = url;
	try {
		address = decodeURIComponent( url );
	} catch {
		// A malformed escape: the address is judged as written.
	}
	return 'POST' === verb && ( ORDER_URL.test( address ) || ORDER_BODY.test( String( body ).replace( /\\\//g, '/' ) ) ) ? 'an order or payment request' : null;
}

// Puts the rule on every request of a browser context; `stopped` collects what it refused.
export async function guardContext( context, base, stopped = [] ) {
	await context.route( '**/*', ( route ) => {
		const request = route.request();
		const why = refusedRequest( { method: request.headers()[ 'x-http-method-override' ] || request.method(), url: request.url(), body: request.postData() || '' }, base );
		if ( ! why ) {
			return route.fallback();
		}
		stopped.push( `${ why }: ${ request.method() } ${ request.url().split( '?' )[ 0 ] }` );
		return route.abort( 'blockedbyclient' );
	} );
}
