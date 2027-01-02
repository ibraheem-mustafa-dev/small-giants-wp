<?php
/**
 * The banner on the front of the site, and what the page tells Google and other plugins before anyone has chosen.
 *
 * The page is the same for every visitor, so a page cache can keep it: the choice lives in the browser and
 * `assets/consent.js` acts on it.
 *
 * @package SGS\Consent
 */

namespace SGS\Consent;

defined( 'ABSPATH' ) || exit;

/**
 * Prints the banner, its settings for the script, and Google's "everything denied" starting point.
 */
class Banner {

	const STORAGE_KEY  = 'sgs_consent_v1';
	const CHOICE_DAYS  = 182;
	const HANDLE       = 'sgs-consent';

	/**
	 * The cookies each category's trackers set, deleted when it is refused. A name ending in * covers every cookie that
	 * starts with it.
	 */
	const COOKIE_NAMES = array(
		'embedded'   => array(),
		'statistics' => array( '_ga', '_ga_*', '_gid', '_gat*', '_clck', '_clsk', '_hj*' ),
		'marketing'  => array( '_gcl*', '_gac*', '_fbp', '_fbc', '_ttp', 'li_fat_id' ),
	);

	/**
	 * The class in Google for WooCommerce that prints the Tag Manager loader.
	 */
	const OTHER_CONTAINER_LOADER = 'Automattic\\WooCommerce\\GoogleListingsAndAds\\Google\\TagManagerSiteTag';

	/**
	 * Whether the banner's markup is already on this page.
	 *
	 * @var bool
	 */
	private static $printed = false;

	/**
	 * Hooks.
	 *
	 * @return void
	 */
	public static function register(): void {
		add_filter( 'wp_get_consent_type', array( __CLASS__, 'consent_type' ) );
		add_filter( 'wp_cookie_expiration', array( __CLASS__, 'choice_days' ) );
		add_filter( 'wc_order_attribution_allow_tracking', array( __CLASS__, 'order_attribution' ), 20 );
		add_filter( 'wp_consent_api_registered_' . plugin_basename( SGS_CONSENT_FILE ), '__return_true' );
		add_action( 'template_redirect', array( __CLASS__, 'hold_other_container' ) );
		add_action( 'wp_head', array( __CLASS__, 'head' ), 0 );
		add_action( 'wp_enqueue_scripts', array( __CLASS__, 'assets' ) );
		add_action( 'wp_enqueue_scripts', array( __CLASS__, 'keep_order_source' ), 100 );
		add_action( 'wp_body_open', array( __CLASS__, 'markup' ), 5 );
		add_action( 'wp_footer', array( __CLASS__, 'markup' ), 5 );
	}

	/**
	 * Tells other plugins that nothing runs without a yes, on a site that asks.
	 *
	 * @param mixed $type The type set so far.
	 * @return mixed
	 */
	public static function consent_type( $type ) {
		return Settings::tracking_categories() ? 'optin' : $type;
	}

	/**
	 * How long the shared consent cookies last: as long as the choice.
	 *
	 * @param mixed $days Days set so far.
	 * @return mixed
	 */
	public static function choice_days( $days ) {
		return Settings::tracking_categories() ? self::CHOICE_DAYS : $days;
	}

	/**
	 * WooCommerce prints whether this visitor's order source may be tracked into the page, which a page cache would then
	 * serve to everyone. The page always says no; the script switches it on in the browser of a visitor who accepted.
	 *
	 * @param mixed $allow Whether tracking is allowed so far.
	 * @return mixed
	 */
	public static function order_attribution( $allow ) {
		return Settings::tracking_categories() ? false : $allow;
	}

	/**
	 * The category a shop's order source (which link or advert led to an order) belongs to: marketing on a site that asks
	 * about it, else analytics, so a shop with no adverts can ask one question.
	 *
	 * @return string
	 */
	private static function order_category(): string {
		return in_array( 'marketing', Settings::categories(), true ) ? 'marketing' : 'statistics';
	}

	/**
	 * Switches WooCommerce's order tracking on, for a visitor who has accepted its category, before its script runs. Its
	 * script deletes the source it stored on earlier pages when it starts with tracking off, so switching it on
	 * afterwards would lose the advert that brought the visitor.
	 *
	 * @return void
	 */
	public static function keep_order_source(): void {
		if ( Settings::tracking_categories() && wp_script_is( 'wc-order-attribution', 'registered' ) ) {
			wp_add_inline_script(
				'wc-order-attribution',
				'(function(k){var c=k&&k.read&&k.read();if(c&&c[k.order]){window.wc_order_attribution.params.allowTracking=true;}})(window.sgsConsentConfig);',
				'before'
			);
		}
	}

	/**
	 * Stops Google for WooCommerce loading Tag Manager by itself. Once a shop links a container there, it prints the
	 * loader on every page before anyone has chosen, and has no setting or filter against it. Only that loader goes: the
	 * shop events it writes for the container stay, and are read when this plugin loads the container after a yes.
	 *
	 * @return void
	 */
	public static function hold_other_container(): void {
		global $wp_filter;
		if ( ! Settings::tracking_categories() ) {
			return;
		}
		foreach ( array( 'wp_head', 'wp_body_open' ) as $hook ) {
			foreach ( isset( $wp_filter[ $hook ] ) ? $wp_filter[ $hook ]->callbacks : array() as $priority => $callbacks ) {
				foreach ( $callbacks as $callback ) {
					$run = $callback['function'];
					if ( $run instanceof \Closure && is_a( ( new \ReflectionFunction( $run ) )->getClosureThis(), self::OTHER_CONTAINER_LOADER ) ) {
						remove_action( $hook, $run, $priority );
					}
				}
			}
		}
	}

	/**
	 * What the script needs to know.
	 *
	 * @return array<string,mixed>
	 */
	private static function config(): array {
		$settings = Settings::all();
		/**
		 * Filters the cookie names (matched from their start) deleted when a visitor withdraws a category.
		 *
		 * @param array<string,string[]> $names Names by category.
		 */
		$cookies = (array) apply_filters( 'sgs_consent_cookie_names', array_merge_recursive( self::COOKIE_NAMES, Rules::cookie_names() ) );
		$order   = self::order_category();

		$cookies[ $order ] = array_merge( (array) ( $cookies[ $order ] ?? array() ), array( 'sbjs_*' ) );
		return array(
			'key'     => self::STORAGE_KEY,
			'days'    => self::CHOICE_DAYS,
			'ask'     => Settings::categories(),
			// The site's own administrators are not counted while they are signed in.
			'tag'     => current_user_can( 'manage_options' ) ? '' : $settings['tag_id'],
			'order'   => $order,
			'cookies' => $cookies,
			'wording' => Log::wording_version(),
			'log'     => esc_url_raw( rest_url( 'sgs-consent/v1/log' ) ),
		);
	}

	/**
	 * Prints the settings and Google's consent state before any other script can run. The state starts as denied, then
	 * a stored choice is applied, so a tag another plugin prints also obeys it. The attributes stop LiteSpeed and
	 * Cloudflare from delaying it.
	 *
	 * @return void
	 */
	public static function head(): void {
		if ( ! Settings::categories() ) {
			return;
		}
		$config = wp_json_encode( self::config(), JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_SLASHES );
		$script = 'window.sgsConsentConfig=' . $config . ';' . <<<'JS'
(function(w,k){w.dataLayer=w.dataLayer||[];w.gtag=w.gtag||function(){w.dataLayer.push(arguments);};
k.read=function(){var c;try{c=JSON.parse(localStorage.getItem(k.key));}catch(e){}
return c&&c.asked&&Date.now()-c.at<k.days*864e5&&k.ask.every(function(a){return c.asked.indexOf(a)>-1;})?c:null;};
k.tracking=k.ask.indexOf('statistics')>-1||k.ask.indexOf('marketing')>-1;
k.google=function(c){var s=c&&c.statistics?'granted':'denied',m=c&&c.marketing?'granted':'denied';
return{analytics_storage:s,ad_storage:m,ad_user_data:m,ad_personalization:m};};
if(k.tracking){w.gtag('consent','default',k.google(null));var c=k.read();if(c)w.gtag('consent','update',k.google(c));}
})(window,window.sgsConsentConfig);
JS;
		wp_print_inline_script_tag(
			$script,
			array(
				'id'               => 'sgs-consent-start',
				'data-no-optimize' => '1',
				'data-no-defer'    => '1',
				'data-cfasync'     => 'false',
			)
		);
	}

	/**
	 * Loads the banner's script at the end of the page and prints its styles into the page: they are about 1 KB
	 * compressed, and as a file they would be one more thing the browser waits for before it draws anything.
	 *
	 * @return void
	 */
	public static function assets(): void {
		if ( ! Settings::categories() ) {
			return;
		}
		wp_register_style( self::HANDLE, false, array(), SGS_CONSENT_VERSION );
		wp_enqueue_style( self::HANDLE );
		$styles = (string) file_get_contents( SGS_CONSENT_PATH . 'assets/consent.css' ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- A file of this plugin.
		wp_add_inline_style( self::HANDLE, (string) preg_replace( array( '#/\*.*?\*/#s', '/\s+/' ), array( '', ' ' ), $styles ) );
		$pair = Colours::pair();
		wp_add_inline_style( self::HANDLE, sprintf( '.sgs-consent{--sgs-consent-bg:%s;--sgs-consent-ink:%s}', $pair['background'], $pair['text'] ) );
		wp_enqueue_script(
			self::HANDLE,
			SGS_CONSENT_URL . 'assets/consent.js',
			class_exists( 'WP_Consent_API' ) ? array( 'wp-consent-api' ) : array(),
			(string) filemtime( SGS_CONSENT_PATH . 'assets/consent.js' ),
			array( 'in_footer' => true )
		);
	}

	/**
	 * Prints the banner, hidden until the script knows whether to ask. It sits at the top of the page so a keyboard
	 * reaches it first; a theme without that hook gets it at the end. `data-nosnippet` keeps its wording out of the text
	 * Google shows for the page.
	 *
	 * @return void
	 */
	public static function markup(): void {
		$categories = Settings::categories();
		if ( self::$printed || ! $categories ) {
			return;
		}
		self::$printed = true;
		$wording       = Settings::wording();
		$privacy       = Settings::privacy_url();
		$several       = count( $categories ) > 1;
		$names         = array(
			'statistics' => __( 'Analytics', 'sgs-consent' ),
			'marketing'  => __( 'Marketing', 'sgs-consent' ),
			'embedded'   => __( 'Embedded content', 'sgs-consent' ),
		);
		$labels        = $several
			? array(
				'reject' => __( 'Reject all', 'sgs-consent' ),
				'accept' => __( 'Accept all', 'sgs-consent' ),
			)
			: array(
				'reject' => __( 'Reject', 'sgs-consent' ),
				'accept' => __( 'Accept', 'sgs-consent' ),
			);
		?>
<div class="sgs-consent" id="sgs-consent" data-nosnippet role="region" aria-labelledby="sgs-consent-heading" tabindex="-1" hidden>
	<p class="sgs-consent__heading" id="sgs-consent-heading"><?php echo esc_html( $wording['heading'] ); ?></p>
	<p class="sgs-consent__text">
		<?php echo esc_html( implode( ' ', $wording['texts'] ) . ' ' . $wording['promise'] ); ?>
		<?php if ( '' !== $privacy ) : ?>
			<a class="sgs-consent__link" href="<?php echo esc_url( $privacy ); ?>"><?php esc_html_e( 'Privacy policy', 'sgs-consent' ); ?></a>
		<?php endif; ?>
	</p>
	<p class="sgs-consent__now" data-sgs-consent-now data-yes="<?php esc_attr_e( 'You have accepted.', 'sgs-consent' ); ?>" data-no="<?php esc_attr_e( 'You have rejected.', 'sgs-consent' ); ?>" data-some="<?php esc_attr_e( 'You have accepted some.', 'sgs-consent' ); ?>" hidden></p>
		<?php if ( $several ) : ?>
	<fieldset class="sgs-consent__choices" id="sgs-consent-choices" hidden>
		<legend class="sgs-consent__legend"><?php esc_html_e( 'Which cookies are fine?', 'sgs-consent' ); ?></legend>
			<?php foreach ( $categories as $category ) : ?>
		<label class="sgs-consent__choice"><input type="checkbox" value="<?php echo esc_attr( $category ); ?>"> <?php echo esc_html( $names[ $category ] ); ?></label>
			<?php endforeach; ?>
	</fieldset>
		<?php endif; ?>
	<div class="sgs-consent__buttons">
		<button type="button" class="sgs-consent__button" data-sgs-consent="reject"><?php echo esc_html( $labels['reject'] ); ?></button>
		<button type="button" class="sgs-consent__button" data-sgs-consent="accept"><?php echo esc_html( $labels['accept'] ); ?></button>
		<?php if ( $several ) : ?>
		<button type="button" class="sgs-consent__button" data-sgs-consent="choose" aria-expanded="false" aria-controls="sgs-consent-choices"><?php esc_html_e( 'Choose', 'sgs-consent' ); ?></button>
		<button type="button" class="sgs-consent__button" data-sgs-consent="save" hidden><?php esc_html_e( 'Save my choice', 'sgs-consent' ); ?></button>
		<?php endif; ?>
	</div>
</div>
<template id="sgs-consent-settings-link"><p class="sgs-consent-settings"><a href="#cookie-settings"><?php esc_html_e( 'Cookie settings', 'sgs-consent' ); ?></a></p></template>
		<?php
	}
}
