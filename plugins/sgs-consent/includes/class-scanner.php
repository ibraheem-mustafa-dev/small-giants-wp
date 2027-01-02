<?php
/**
 * The scan: what the site loads from outside, and the owner's table of decisions about it.
 *
 * The owner's browser does the looking (`assets/scan.js`): it reads each page as a visitor is sent it, then opens it to
 * see what its scripts go on to ask for. The server never fetches anything: it hands out the site's own page addresses
 * and files what comes back.
 *
 * @package SGS\Consent
 */

namespace SGS\Consent;

defined( 'ABSPATH' ) || exit;

/**
 * Page list, filing of results and the settings table.
 */
class Scanner {

	const OPTION     = 'sgs_consent_found';
	const ACTION     = 'sgs_consent_scan';
	const GROUP      = 'sgs-consent-rules';
	const FLAG       = 'sgs_consent_scan';
	const MOST_PAGES = 40;

	/**
	 * Cookies of signing in to WordPress and of this banner, which a scan run by a signed-in owner always meets.
	 */
	const OWN_COOKIES = '/^(wordpress_|wp-settings|wp_lang|wp_consent_|comment_author_|wp-postpass_)/';

	/**
	 * The site's own pages worth opening: home, published pages, one of each other public kind and the shop's pages.
	 *
	 * @return string[]
	 */
	public static function urls(): array {
		$urls = array( home_url( '/' ) );
		$ids  = array_filter( array( (int) get_option( 'page_for_posts' ), (int) get_option( 'wp_page_for_privacy_policy' ) ) );
		if ( function_exists( 'wc_get_page_id' ) ) {
			foreach ( array( 'shop', 'cart', 'checkout', 'myaccount' ) as $page ) {
				$ids[] = max( 0, (int) wc_get_page_id( $page ) );
			}
		}
		foreach ( get_post_types( array( 'public' => true ) ) as $type ) {
			if ( 'attachment' === $type ) {
				continue;
			}
			$newest = get_posts(
				array(
					'post_type'   => $type,
					'post_status' => 'publish',
					'numberposts' => 'page' === $type ? self::MOST_PAGES : 2,
					'fields'      => 'ids',
				)
			);
			$ids    = array_merge( $ids, $newest );
		}
		foreach ( array_unique( array_filter( $ids ) ) as $id ) {
			if ( 'publish' === get_post_status( $id ) ) {
				$urls[] = (string) get_permalink( $id );
			}
		}
		/**
		 * Filters the pages a scan opens. Addresses on any other site are dropped.
		 *
		 * @param string[] $urls Addresses.
		 */
		$urls = (array) apply_filters( 'sgs_consent_scan_urls', $urls );
		$urls = array_filter( array_unique( $urls ), array( __CLASS__, 'is_own' ) );
		return array_slice( array_values( $urls ), 0, self::MOST_PAGES );
	}

	/**
	 * Whether an address is one of this site's.
	 *
	 * @param mixed $url Address.
	 * @return bool
	 */
	public static function is_own( $url ): bool {
		return is_string( $url )
			&& in_array( wp_parse_url( $url, PHP_URL_SCHEME ), array( 'http', 'https' ), true )
			&& wp_parse_url( $url, PHP_URL_HOST ) === wp_parse_url( home_url(), PHP_URL_HOST )
			&& wp_parse_url( $url, PHP_URL_PORT ) === wp_parse_url( home_url(), PHP_URL_PORT );
	}

	/**
	 * What the script needs.
	 *
	 * @return array<string,mixed>
	 */
	public static function config(): array {
		$marks = array();
		foreach ( Services::known() as $id => $service ) {
			if ( $service['code'] ) {
				$marks[ $id ] = $service['code'];
			}
		}
		return array(
			'urls'   => self::urls(),
			'ajax'   => admin_url( 'admin-ajax.php' ),
			'action' => self::ACTION,
			'nonce'  => wp_create_nonce( self::ACTION ),
			'flag'   => self::FLAG,
			'marks'  => $marks,
			'text'   => array(
				/* translators: 1: page number, 2: how many pages. */
				'reading' => __( 'Reading page %1$s of %2$s…', 'sgs-consent' ),
				/* translators: 1: page number, 2: how many pages. */
				'opening' => __( 'Opening page %1$s of %2$s to see what its scripts ask for…', 'sgs-consent' ),
				'saving'  => __( 'Saving what was found…', 'sgs-consent' ),
				'failed'  => __( 'The scan could not be saved. Reload this page and try again.', 'sgs-consent' ),
				'none'    => __( 'No page could be read. Open this screen at the same address as the site (with or without www) and try again.', 'sgs-consent' ),
			),
		);
	}

	/**
	 * Files the results a scan posted.
	 *
	 * @return void
	 */
	public static function save(): void {
		check_ajax_referer( self::ACTION );
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_send_json_error( null, 403 );
		}
		// phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- JSON; every value is checked in file().
		$posted = isset( $_POST['findings'] ) ? json_decode( (string) wp_unslash( $_POST['findings'] ), true ) : null;
		if ( ! is_array( $posted ) || empty( $posted['pages'] ) ) {
			wp_send_json_error( null, 400 );
		}
		update_option( self::OPTION, self::file( $posted ), false );
		wp_send_json_success();
	}

	/**
	 * Turns raw findings into one entry per service or host. A thing the owner has decided about stays listed when a scan
	 * misses it.
	 *
	 * @param array<string,mixed> $posted `pages`, `resources`, `code` and `cookies` from the script.
	 * @return array<string,mixed>
	 */
	public static function file( array $posted ): array {
		$items   = array();
		$cookies = array();
		$add     = static function ( string $key, string $type, string $page, bool $direct ) use ( &$items ) {
			if ( ! isset( $items[ $key ] ) ) {
				$items[ $key ] = array(
					'types'   => array(),
					'pages'   => array(),
					'cookies' => array(),
					'direct'  => false,
					'seen'    => true,
				);
			}
			if ( '' !== $type && ! in_array( $type, $items[ $key ]['types'], true ) ) {
				$items[ $key ]['types'][] = $type;
			}
			if ( '' !== $page && count( $items[ $key ]['pages'] ) < 5 && ! in_array( $page, $items[ $key ]['pages'], true ) ) {
				$items[ $key ]['pages'][] = $page;
			}
			$items[ $key ]['direct'] = $items[ $key ]['direct'] || $direct;
		};
		$rows    = static function ( string $name ) use ( $posted ): array {
			return array_filter( array_slice( (array) ( $posted[ $name ] ?? array() ), 0, 3000 ), 'is_array' );
		};
		$text    = static function ( array $row, string $name ): string {
			return isset( $row[ $name ] ) && is_string( $row[ $name ] ) ? substr( sanitize_text_field( $row[ $name ] ), 0, 300 ) : '';
		};
		$types   = array( 'script', 'frame', 'style', 'picture', 'media', 'other' );

		foreach ( $rows( 'resources' ) as $row ) {
			$url = isset( $row['url'] ) && is_string( $row['url'] ) ? esc_url_raw( substr( $row['url'], 0, 2000 ), array( 'http', 'https' ) ) : '';
			$key = Services::for_url( $url );
			if ( '' !== $key ) {
				$add( $key, in_array( $text( $row, 'type' ), $types, true ) ? $text( $row, 'type' ) : 'other', $text( $row, 'page' ), ! empty( $row['direct'] ) );
			}
		}
		foreach ( $rows( 'code' ) as $row ) {
			$key = $text( $row, 'service' );
			if ( isset( Services::known()[ $key ] ) ) {
				$add( $key, 'code', $text( $row, 'page' ), true );
			}
		}
		foreach ( $rows( 'cookies' ) as $row ) {
			$name = $text( $row, 'name' );
			if ( ! preg_match( '/^[A-Za-z0-9_.\-]{1,120}$/', $name ) || preg_match( self::OWN_COOKIES, $name ) ) {
				continue;
			}
			$key = Services::for_cookie( $name );
			if ( '' === $key ) {
				$cookies[ $name ] = true;
				continue;
			}
			$add( $key, 'cookie', $text( $row, 'page' ), false );
			if ( ! in_array( $name, $items[ $key ]['cookies'], true ) ) {
				$items[ $key ]['cookies'][] = $name;
			}
		}

		$before = self::found();
		foreach ( array_keys( Rules::all() ) as $key ) {
			if ( 0 === strpos( $key, 'cookie:' ) ) {
				$cookies[ substr( $key, 7 ) ] = true;
			} elseif ( ! isset( $items[ $key ] ) ) {
				$items[ $key ]         = $before['items'][ $key ] ?? array(
					'types'   => array(),
					'pages'   => array(),
					'cookies' => array(),
					'direct'  => true,
				);
				$items[ $key ]['seen'] = false;
			}
		}
		ksort( $items );
		ksort( $cookies );
		return array(
			'scanned_at' => gmdate( 'Y-m-d H:i:s' ),
			'pages'      => (int) $posted['pages'],
			'missed'     => (int) ( $posted['missed'] ?? 0 ),
			'items'      => $items,
			'cookies'    => array_map( 'strval', array_keys( $cookies ) ),
		);
	}

	/**
	 * The last scan's results.
	 *
	 * @return array{scanned_at:string,pages:int,missed:int,items:array<string,array<string,mixed>>,cookies:string[]}
	 */
	public static function found(): array {
		$saved = get_option( self::OPTION, array() );
		return array_merge(
			array(
				'scanned_at' => '',
				'pages'      => 0,
				'missed'     => 0,
				'items'      => array(),
				'cookies'    => array(),
			),
			is_array( $saved ) ? $saved : array()
		);
	}

	/**
	 * How many outside services the last scan found that have no decision. Loose cookies are not counted: nothing waits on
	 * them.
	 *
	 * @return int
	 */
	public static function undecided(): int {
		return count( array_diff_key( self::found()['items'], Rules::all() ) );
	}

	/**
	 * The category choices, in the words the banner uses.
	 *
	 * @return array<string,string>
	 */
	private static function choices(): array {
		return array(
			'needed'     => __( 'Needed', 'sgs-consent' ),
			'statistics' => __( 'Analytics', 'sgs-consent' ),
			'marketing'  => __( 'Marketing', 'sgs-consent' ),
			'embedded'   => __( 'Embedded content', 'sgs-consent' ),
		);
	}

	/**
	 * One category list.
	 *
	 * @param string $key      Service or cookie key.
	 * @param string $chosen   Saved category, or ''.
	 * @param string $labelled What it is for, for a screen reader.
	 * @return void
	 */
	private static function select( string $key, string $chosen, string $labelled ): void {
		/* translators: %s: a service or cookie name. */
		printf( '<select name="%s" aria-label="%s">', esc_attr( Rules::OPTION . '[' . $key . '][category]' ), esc_attr( sprintf( __( 'Category for %s', 'sgs-consent' ), $labelled ) ) );
		printf( '<option value="">%s</option>', esc_html__( 'Choose…', 'sgs-consent' ) );
		foreach ( self::choices() as $value => $label ) {
			printf( '<option value="%s"%s>%s</option>', esc_attr( $value ), selected( $chosen, $value, false ), esc_html( $label ) );
		}
		echo '</select>';
	}

	/**
	 * What one entry is, in plain words.
	 *
	 * @param string              $key  Service key.
	 * @param array<string,mixed> $item Entry.
	 * @return string[] Lines.
	 */
	private static function about( string $key, array $item ): array {
		$words = array(
			'script'  => __( 'a script', 'sgs-consent' ),
			'code'    => __( 'code in the page', 'sgs-consent' ),
			'frame'   => __( 'an embed', 'sgs-consent' ),
			'style'   => __( 'styles or fonts', 'sgs-consent' ),
			'picture' => __( 'a picture', 'sgs-consent' ),
			'media'   => __( 'sound or video', 'sgs-consent' ),
			'other'   => __( 'another file', 'sgs-consent' ),
			'cookie'  => __( 'cookies', 'sgs-consent' ),
		);
		$lines = array();
		$types = array_values( array_intersect_key( $words, array_flip( (array) ( $item['types'] ?? array() ) ) ) );
		if ( $types ) {
			/* translators: %s: kinds of thing, such as "a script and cookies". */
			$lines[] = wp_sprintf( __( 'Found: %l.', 'sgs-consent' ), $types );
		}
		if ( ! empty( $item['pages'] ) ) {
			/* translators: %s: page paths. */
			$lines[] = sprintf( __( 'On: %s', 'sgs-consent' ), implode( ', ', (array) $item['pages'] ) );
		}
		if ( ! empty( $item['cookies'] ) ) {
			/* translators: %s: cookie names. */
			$lines[] = sprintf( __( 'Cookies seen: %s', 'sgs-consent' ), implode( ', ', (array) $item['cookies'] ) );
		}
		if ( isset( $item['seen'] ) && ! $item['seen'] ) {
			$lines[] = __( 'Not seen in the last scan.', 'sgs-consent' );
		} elseif ( empty( $item['direct'] ) ) {
			$lines[] = __( 'Only seen once the page was running: another script or stylesheet asks for it, so holding it back here may not stop it. Hold back whatever loads it.', 'sgs-consent' );
		}
		$usual = (string) ( Services::known()[ $key ]['usual'] ?? '' );
		if ( '' !== $usual ) {
			/* translators: %s: a category name. */
			$lines[] = sprintf( __( 'Most sites file it under: %s.', 'sgs-consent' ), self::choices()[ $usual ] );
		}
		return $lines;
	}

	/**
	 * The settings page's scan button and table.
	 *
	 * @return void
	 */
	public static function section(): void {
		$found = self::found();
		$rules = Rules::all();
		$keys  = array_keys( $found['items'] );
		foreach ( array_keys( $rules ) as $key ) {
			if ( 0 !== strpos( $key, 'cookie:' ) && ! in_array( $key, $keys, true ) ) {
				$keys[] = $key;
			}
		}
		$cookies = $found['cookies'];
		?>
	<h2 id="sgs-consent-outside"><?php esc_html_e( 'What this site loads from outside', 'sgs-consent' ); ?></h2>
	<p><?php esc_html_e( 'A scan opens the site’s own pages in this browser and lists the outside services, embeds and cookies it meets. It takes a minute or two; keep this tab open.', 'sgs-consent' ); ?></p>
	<p><button type="button" class="button button-secondary" id="sgs-consent-scan"><?php esc_html_e( 'Scan', 'sgs-consent' ); ?></button> <span id="sgs-consent-scan-status" role="status"></span></p>
		<?php if ( '' !== $found['scanned_at'] ) : ?>
	<p class="description">
			<?php
			/* translators: 1: date and time, 2: how many pages. */
			echo esc_html( sprintf( __( 'Last scan: %1$s, %2$s pages.', 'sgs-consent' ), get_date_from_gmt( $found['scanned_at'], 'j F Y, H:i' ), number_format_i18n( $found['pages'] ) ) );
			if ( $found['missed'] ) {
				/* translators: %s: how many pages. */
				echo ' ' . esc_html( sprintf( __( '%s of them could not be opened to watch their scripts.', 'sgs-consent' ), number_format_i18n( $found['missed'] ) ) );
			}
			?>
	</p>
		<?php endif; ?>
		<?php
		if ( ! $keys && ! $cookies ) {
			if ( '' !== $found['scanned_at'] ) {
				echo '<p>' . esc_html__( 'Nothing from outside was found.', 'sgs-consent' ) . '</p>';
			}
			return;
		}
		?>
	<form action="options.php" method="post">
		<?php settings_fields( self::GROUP ); ?>
		<table class="widefat striped sgs-consent-table">
			<thead><tr><th scope="col"><?php esc_html_e( 'What', 'sgs-consent' ); ?></th><th scope="col"><?php esc_html_e( 'Category', 'sgs-consent' ); ?></th><th scope="col"><?php esc_html_e( 'Hold back', 'sgs-consent' ); ?></th></tr></thead>
			<tbody>
			<?php foreach ( $keys as $key ) : ?>
				<?php
				$key  = (string) $key;
				$rule = $rules[ $key ] ?? null;
				$name = Services::name( $key );
				?>
				<tr data-key="<?php echo esc_attr( $key ); ?>">
					<th scope="row">
						<strong><?php echo esc_html( $name ); ?></strong>
						<?php if ( ! $rule ) : ?>
						<span class="sgs-consent-table__new"><?php esc_html_e( 'New: needs a decision', 'sgs-consent' ); ?></span>
						<?php endif; ?>
						<?php foreach ( self::about( $key, $found['items'][ $key ] ?? array( 'seen' => false ) ) as $line ) : ?>
						<span class="sgs-consent-table__about"><?php echo esc_html( $line ); ?></span>
						<?php endforeach; ?>
					</th>
					<td data-label="<?php esc_attr_e( 'Category', 'sgs-consent' ); ?>"><?php self::select( $key, (string) ( $rule['category'] ?? '' ), $name ); ?></td>
					<td>
						<label class="sgs-consent-table__hold"><input type="checkbox" name="<?php echo esc_attr( Rules::OPTION . '[' . $key . '][hold]' ); ?>" value="1" <?php checked( ! empty( $rule['hold'] ) ); ?>>
							<span aria-hidden="true"><?php esc_html_e( 'Hold back', 'sgs-consent' ); ?></span>
							<span class="screen-reader-text">
								<?php
								/* translators: %s: a service name. */
								echo esc_html( sprintf( __( 'Hold back %s until the visitor agrees', 'sgs-consent' ), $name ) );
								?>
							</span>
						</label>
					</td>
				</tr>
			<?php endforeach; ?>
			<?php foreach ( $cookies as $cookie ) : ?>
				<?php $rule = $rules[ 'cookie:' . $cookie ] ?? null; ?>
				<tr data-key="<?php echo esc_attr( 'cookie:' . $cookie ); ?>">
					<th scope="row">
						<strong>
							<?php
							/* translators: %s: a cookie's name. */
							echo esc_html( sprintf( __( 'Cookie %s', 'sgs-consent' ), $cookie ) );
							?>
						</strong>
						<span class="sgs-consent-table__about"><?php esc_html_e( 'No known service sets it. Under any category but Needed, it is deleted when a visitor refuses that category.', 'sgs-consent' ); ?></span>
					</th>
					<td data-label="<?php esc_attr_e( 'Category', 'sgs-consent' ); ?>"><?php self::select( 'cookie:' . $cookie, (string) ( $rule['category'] ?? '' ), $cookie ); ?></td>
					<td></td>
				</tr>
			<?php endforeach; ?>
			</tbody>
		</table>
		<p class="description"><?php esc_html_e( 'Held back means nothing is fetched until the visitor agrees to its category; a map or video shows a button to load it. Needed things are never held back. Check the site after saving: something that depends on a held script waits for it too.', 'sgs-consent' ); ?></p>
		<?php submit_button( __( 'Save these choices', 'sgs-consent' ), 'primary', 'sgs-consent-save-rules' ); ?>
	</form>
		<?php
	}
}
