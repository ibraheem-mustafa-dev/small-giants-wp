<?php
/**
 * The settings page: Settings, then Cookie consent.
 *
 * @package SGS\Consent
 */

namespace SGS\Consent;

defined( 'ABSPATH' ) || exit;

/**
 * The form, the warnings about anything on the site that would undo the banner, and the record's download.
 */
class Admin {

	const PAGE     = 'sgs-consent';
	const DOWNLOAD = 'sgs_consent_download';

	/**
	 * Other cookie banners, by plugin folder. Two at once ask the visitor twice.
	 */
	const OTHER_BANNERS = array(
		'cookie-law-info'    => 'CookieYes',
		'complianz-gdpr'     => 'Complianz',
		'cookiebot'          => 'Cookiebot',
		'cookie-notice'      => 'Cookie Notice',
		'real-cookie-banner' => 'Real Cookie Banner',
	);

	/**
	 * Hooks.
	 *
	 * @return void
	 */
	public static function register(): void {
		add_action( 'admin_menu', array( __CLASS__, 'menu' ) );
		add_action( 'admin_init', array( __CLASS__, 'setting' ) );
		add_action( 'admin_init', array( __CLASS__, 'privacy_text' ) );
		add_action( 'admin_post_' . self::DOWNLOAD, array( __CLASS__, 'download' ) );
		add_action( 'admin_enqueue_scripts', array( __CLASS__, 'assets' ) );
		add_action( 'wp_ajax_' . Scanner::ACTION, array( Scanner::class, 'save' ) );
		add_action( 'update_option_' . Rules::OPTION, array( __CLASS__, 'purge_cache' ) );
		add_action( 'add_option_' . Rules::OPTION, array( __CLASS__, 'purge_cache' ) );
		add_action( 'update_option_' . Settings::OPTION, array( __CLASS__, 'purge_cache' ) );
		add_action( 'add_option_' . Settings::OPTION, array( __CLASS__, 'purge_cache' ) );
		add_filter( 'plugin_action_links_' . plugin_basename( SGS_CONSENT_FILE ), array( __CLASS__, 'action_link' ) );
	}

	/**
	 * Adds the page.
	 *
	 * @return void
	 */
	public static function menu(): void {
		add_options_page( __( 'Cookie consent', 'sgs-consent' ), __( 'Cookie consent', 'sgs-consent' ), 'manage_options', self::PAGE, array( __CLASS__, 'page' ) );
	}

	/**
	 * Registers the option with its validation.
	 *
	 * @return void
	 */
	public static function setting(): void {
		register_setting(
			self::PAGE,
			Settings::OPTION,
			array(
				'type'              => 'array',
				'sanitize_callback' => array( Settings::class, 'sanitise' ),
			)
		);
		register_setting(
			Scanner::GROUP,
			Rules::OPTION,
			array(
				'type'              => 'array',
				'sanitize_callback' => array( Rules::class, 'sanitise' ),
			)
		);
	}

	/**
	 * The scan's script and the table's styles, on this page only.
	 *
	 * @param string $hook The admin page being shown.
	 * @return void
	 */
	public static function assets( $hook ): void {
		if ( 'settings_page_' . self::PAGE !== $hook ) {
			return;
		}
		wp_enqueue_style( 'sgs-consent-admin', SGS_CONSENT_URL . 'assets/admin.css', array(), (string) filemtime( SGS_CONSENT_PATH . 'assets/admin.css' ) );
		wp_enqueue_script( 'sgs-consent-scan', SGS_CONSENT_URL . 'assets/scan.js', array(), (string) filemtime( SGS_CONSENT_PATH . 'assets/scan.js' ), array( 'in_footer' => true ) );
		wp_add_inline_script( 'sgs-consent-scan', 'window.sgsConsentScan=' . wp_json_encode( Scanner::config(), JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_SLASHES ) . ';', 'before' );
	}

	/**
	 * Clears the page cache after a change, because every cached page carries the banner. A host without LiteSpeed has
	 * nothing listening.
	 *
	 * @return void
	 */
	public static function purge_cache(): void {
		do_action( 'litespeed_purge_all', 'SGS Cookie Consent settings changed' ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound -- LiteSpeed Cache's public hook.
	}

	/**
	 * A link to the settings on the Plugins page.
	 *
	 * @param string[] $links Links so far.
	 * @return string[]
	 */
	public static function action_link( array $links ): array {
		array_unshift( $links, '<a href="' . esc_url( admin_url( 'options-general.php?page=' . self::PAGE ) ) . '">' . esc_html__( 'Settings', 'sgs-consent' ) . '</a>' );
		return $links;
	}

	/**
	 * Suggests wording for the site's privacy policy (Settings, Privacy, Policy guide).
	 *
	 * @return void
	 */
	public static function privacy_text(): void {
		$text = __( 'When you accept cookies we keep a record of your choice for 12 months: a random reference, what you accepted, the wording you saw and the time. It holds no name, email or IP address. Your choice is also stored in your own browser for six months, after which we ask again. You can change it at any time with the Cookie settings link at the bottom of every page.', 'sgs-consent' );
		wp_add_privacy_policy_content( __( 'Cookie consent', 'sgs-consent' ), '<p>' . esc_html( $text ) . '</p>' );
	}

	/**
	 * Anything on this site that would undo the banner or surprise its owner.
	 *
	 * @return string[]
	 */
	public static function warnings(): array {
		$settings = Settings::all();
		$warnings = array();
		$folders  = array_map( 'dirname', (array) get_option( 'active_plugins', array() ) );

		foreach ( array_intersect_key( self::OTHER_BANNERS, array_flip( $folders ) ) as $name ) {
			/* translators: %s: the other cookie banner's name. */
			$warnings[] = sprintf( __( '%s is also active, so visitors may be asked twice. Switch it off once this banner is on.', 'sgs-consent' ), $name );
		}

		// GTM4WP's own value for "container code off" is 3; it then writes its shop data and loads nothing.
		$gtm4wp = get_option( 'gtm4wp-options' );
		$gtm4wp = is_array( $gtm4wp ) ? $gtm4wp : array();
		$loads  = ! empty( $gtm4wp['gtm-code'] ) && 3 !== (int) ( $gtm4wp['gtm-code-placement'] ?? 0 );
		if ( in_array( 'duracelltomi-google-tag-manager', $folders, true ) && $loads ) {
			$warnings[] = __( 'The GTM4WP plugin loads Tag Manager before anyone accepts. In its settings, set the container code placement to Off, and enter the same GTM number here.', 'sgs-consent' );
		}

		// Where Google for WooCommerce keeps the container its owner linked.
		$linked = get_option( 'gla_tag_manager' );
		$linked = is_array( $linked ) ? (string) ( $linked['container_public_id'] ?? '' ) : '';
		if ( in_array( 'google-listings-and-ads', $folders, true ) && '' !== $linked && $linked !== $settings['tag_id'] ) {
			/* translators: %s: a Tag Manager number such as GTM-ABC123. */
			$warnings[] = sprintf( __( 'Google for WooCommerce is linked to the Tag Manager container %s. Enter that number as the Google tag here, so it loads after a visitor accepts.', 'sgs-consent' ), $linked );
		}

		$new = Scanner::undecided();
		if ( $new ) {
			/* translators: %s: how many things. */
			$warnings[] = sprintf( _n( '%s thing the last scan found needs a decision, below. It is not held back until you make one.', '%s things the last scan found need a decision, below. None is held back until you make one.', $new, 'sgs-consent' ), number_format_i18n( $new ) );
		}

		if ( Settings::categories() ) {
			if ( '' === Settings::privacy_url() ) {
				$warnings[] = __( 'The banner has no privacy policy link: publish the page chosen under Settings, Privacy, or enter an address below.', 'sgs-consent' );
			}
			if ( ! Settings::tracking_categories() && '' !== $settings['tag_id'] ) {
				$warnings[] = __( 'The Google tag is not loading, because neither Analytics nor Marketing is ticked.', 'sgs-consent' );
			} elseif ( 0 === strpos( $settings['tag_id'], 'G-' ) && ! in_array( 'statistics', Settings::categories(), true ) ) {
				$warnings[] = __( 'The Google tag is not loading: an Analytics number (G-…) needs Analytics ticked.', 'sgs-consent' );
			}
		} elseif ( '' !== $settings['tag_id'] ) {
			$warnings[] = __( 'The Google tag is not loading, because neither Analytics nor Marketing is ticked.', 'sgs-consent' );
		}
		return $warnings;
	}

	/**
	 * Prints one text field row.
	 *
	 * @param string $key         Setting.
	 * @param string $label       Label.
	 * @param string $help        Help text.
	 * @param string $placeholder What a blank field uses.
	 * @return void
	 */
	private static function text_row( string $key, string $label, string $help, string $placeholder = '' ): void {
		printf(
			'<tr><th scope="row"><label for="%1$s">%2$s</label></th><td><input type="text" class="large-text" id="%1$s" name="%3$s[%4$s]" value="%5$s" placeholder="%6$s" aria-describedby="%1$s-help"><p class="description" id="%1$s-help">%7$s</p></td></tr>',
			esc_attr( 'sgs-consent-' . $key ),
			esc_html( $label ),
			esc_attr( Settings::OPTION ),
			esc_attr( $key ),
			esc_attr( (string) Settings::all()[ $key ] ),
			esc_attr( $placeholder ),
			esc_html( $help )
		);
	}

	/**
	 * Prints one tick box.
	 *
	 * @param string $key   Setting.
	 * @param string $label Label.
	 * @return void
	 */
	private static function tick( string $key, string $label ): void {
		printf(
			'<p><label><input type="checkbox" name="%1$s[%2$s]" value="1" %3$s> %4$s</label></p>',
			esc_attr( Settings::OPTION ),
			esc_attr( $key ),
			checked( ! empty( Settings::all()[ $key ] ), true, false ),
			esc_html( $label )
		);
	}

	/**
	 * The settings page.
	 *
	 * @return void
	 */
	public static function page(): void {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}
		$defaults = Settings::default_wording();
		$summary  = Log::summary();
		$newest   = '' !== $summary['latest'] ? get_date_from_gmt( $summary['latest'], 'j F Y, H:i' ) : __( 'never', 'sgs-consent' );
		?>
<div class="wrap">
	<h1><?php esc_html_e( 'Cookie consent', 'sgs-consent' ); ?></h1>
		<?php foreach ( self::warnings() as $warning ) : ?>
	<div class="notice notice-warning inline"><p><?php echo esc_html( $warning ); ?></p></div>
		<?php endforeach; ?>
	<form action="options.php" method="post">
		<?php settings_fields( self::PAGE ); ?>
		<table class="form-table" role="presentation">
			<tr><th scope="row"><?php esc_html_e( 'Ask visitors about', 'sgs-consent' ); ?></th><td><fieldset><legend class="screen-reader-text"><?php esc_html_e( 'Ask visitors about', 'sgs-consent' ); ?></legend>
				<?php
				self::tick( 'statistics', __( 'Analytics: counting visits, which pages are useful, and where shop orders came from', 'sgs-consent' ) );
				self::tick( 'marketing', __( 'Marketing: adverts. Where shop orders came from then counts as marketing', 'sgs-consent' ) );
				?>
				<p class="description"><?php esc_html_e( 'Tick only what this site uses. Holding something back, below, adds its category by itself. With neither ticked and nothing held back there is no banner.', 'sgs-consent' ); ?></p></fieldset></td></tr>
			<?php
			self::text_row( 'tag_id', __( 'Google tag', 'sgs-consent' ), __( 'A Tag Manager number (GTM-…) or an Analytics one (G-…). It loads only after a visitor accepts, and never for an administrator who is signed in. Remove it from anywhere else on the site.', 'sgs-consent' ) );
			self::text_row( 'heading', __( 'Heading', 'sgs-consent' ), __( 'Blank uses the wording shown.', 'sgs-consent' ), $defaults['heading'] );
			self::text_row( 'statistics_text', __( 'About analytics', 'sgs-consent' ), __( 'Name the company that receives the data. The banner adds: They stay off unless you say yes.', 'sgs-consent' ), $defaults['statistics_text'] );
			self::text_row( 'marketing_text', __( 'About marketing', 'sgs-consent' ), __( 'Name every advertising company the site uses, such as Google or Meta.', 'sgs-consent' ), $defaults['marketing_text'] );
			self::text_row( 'embedded_text', __( 'About embedded content', 'sgs-consent' ), __( 'Shown when a map, video or other content is held back. Blank names the companies held back.', 'sgs-consent' ), $defaults['embedded_text'] );
			self::text_row( 'privacy_url', __( 'Privacy policy address', 'sgs-consent' ), __( 'Blank uses the page chosen under Settings, Privacy.', 'sgs-consent' ), (string) get_privacy_policy_url() );
			self::text_row( 'colour_background', __( 'Background colour', 'sgs-consent' ), __( 'Blank follows the theme. Otherwise a code such as #0B3A3C, with a text colour below.', 'sgs-consent' ) );
			self::text_row( 'colour_text', __( 'Text colour', 'sgs-consent' ), __( 'Also colours the buttons and link.', 'sgs-consent' ) );
			?>
		</table>
		<?php submit_button(); ?>
	</form>
		<?php if ( Settings::categories() ) : ?>
	<p><a href="<?php echo esc_url( home_url( '/#cookie-settings' ) ); ?>"><?php esc_html_e( 'See the banner on the site', 'sgs-consent' ); ?></a></p>
		<?php endif; ?>
		<?php Scanner::section(); ?>
	<h2><?php esc_html_e( 'Consent record', 'sgs-consent' ); ?></h2>
	<p>
		<?php
		/* translators: 1: number of records, 2: date of the newest or "never". */
		echo esc_html( sprintf( __( 'Records: %1$s. Newest: %2$s.', 'sgs-consent' ), number_format_i18n( $summary['total'] ), $newest ) );
		?>
		<?php esc_html_e( 'Each holds a random reference, the choice, the wording shown and the time, and is deleted after 12 months.', 'sgs-consent' ); ?>
	</p>
	<form action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" method="post">
		<input type="hidden" name="action" value="<?php echo esc_attr( self::DOWNLOAD ); ?>">
		<?php wp_nonce_field( self::DOWNLOAD ); ?>
		<?php submit_button( __( 'Download the record', 'sgs-consent' ), 'secondary', 'submit', false ); ?>
	</form>
</div>
		<?php
	}

	/**
	 * Keeps wording that starts like a spreadsheet formula as text.
	 *
	 * @param string $value Cell.
	 * @return string
	 */
	private static function cell( string $value ): string {
		return preg_match( '/^[=+\-@\t\r]/', $value ) ? "'" . $value : $value;
	}

	/**
	 * Sends the record as a spreadsheet file.
	 *
	 * @return void
	 */
	public static function download(): void {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'You cannot download this.', 'sgs-consent' ), '', array( 'response' => 403 ) );
		}
		check_admin_referer( self::DOWNLOAD );
		nocache_headers();
		header( 'Content-Type: text/csv; charset=utf-8' );
		header( 'Content-Disposition: attachment; filename="consent-record-' . gmdate( 'Y-m-d' ) . '.csv"' );
		$wordings = Log::wordings();
		$out      = fopen( 'php://output', 'w' ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fopen -- Streams the download.
		fputcsv( $out, array( 'Time (UTC)', 'Reference', 'Analytics', 'Marketing', 'Embedded content', 'Wording shown' ), ',', '"', '' );
		$after = 0;
		do {
			$rows = Log::rows( $after, 1000 );
			foreach ( $rows as $row ) {
				$after = (int) $row->id;
				$words = self::cell( (string) ( $wordings[ $row->wording ]['words'] ?? $row->wording ) );
				fputcsv( $out, array( $row->created_gmt, $row->reference, $row->statistics ? 'yes' : 'no', $row->marketing ? 'yes' : 'no', $row->embedded ? 'yes' : 'no', $words ), ',', '"', '' );
			}
		} while ( $rows );
		exit;
	}
}
