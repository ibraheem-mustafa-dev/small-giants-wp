/**
 * Money formatting for every price written in the browser: cart totals, product and buy box prices, choice flow.
 *
 * @package
 */

/**
 * Whether whole amounts drop their decimals: the page-wide `sgs-trim-zeros`
 * body class (includes/price-trim-zeros.php), as wc_trim_zeros() does
 * server-side. Read on every call, so a page without a cart block formats the same way.
 *
 * @return {boolean} True when "£115.00" should read "£115".
 */
function shouldTrimZeros() {
	return (
		'undefined' !== typeof document &&
		!! document.body &&
		document.body.classList.contains( 'sgs-trim-zeros' )
	);
}

/**
 * Format a minor-unit money string in the shop's own currency format: symbol side, thousand mark, decimal mark and
 * decimal places, as wc_price() does server-side. A whole amount drops its decimals when the site trims zeros;
 * £59.50 keeps them.
 *
 * @param {string|number} minorAmount The amount in minor currency units (e.g. pence).
 * @param {Object}        currency    The currency_* fields of a Store API `totals` object, or of the same shape seeded
 *                                    by `sgs_currency_format()`.
 * @param {boolean}       [trimZeros] Drop the decimals on a whole amount; defaults to the page's own setting;
 *                                    `false` keeps them.
 * @return {string} A formatted money string, e.g. "£1,234.50".
 */
export function formatMoney(
	minorAmount,
	currency,
	trimZeros = shouldTrimZeros()
) {
	const minorUnit = Number( currency?.currency_minor_unit ?? 2 );
	const prefix = currency?.currency_prefix ?? currency?.currency_symbol ?? '';
	const suffix = currency?.currency_suffix ?? '';
	const thousand = currency?.currency_thousand_separator ?? ',';
	const minor = Math.round( Number( minorAmount ) );
	const places = trimZeros && 0 === minor % 10 ** minorUnit ? 0 : minorUnit;
	const [ whole, fraction ] = ( Number( minorAmount ) / 10 ** minorUnit )
		.toFixed( places )
		.split( '.' );
	const grouped = whole.replace( /\B(?=(\d{3})+(?!\d))/g, () => thousand );
	const decimals = fraction
		? ( currency?.currency_decimal_separator || '.' ) + fraction
		: '';
	return `${ prefix }${ grouped }${ decimals }${ suffix }`;
}
