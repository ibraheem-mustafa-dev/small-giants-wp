<?php
/**
 * Tests: Server-side render.php file contracts.
 *
 * Verifies that server-rendered blocks:
 *   - Declare "render": "file:./render.php" in block.json.
 *   - Have the render.php file present in src/blocks/<slug>/.
 *   - Pass PHP lint (no syntax errors).
 *   - Reference the $attributes variable (standard WP render contract).
 *   - Contain the expected root HTML element.
 *
 * Self-contained — no WordPress installation required.
 *
 * @package SGS\Blocks\Tests
 */

use PHPUnit\Framework\TestCase;
use PHPUnit\Framework\Attributes\DataProvider;

/**
 * Class RenderOutputTest
 */
class RenderOutputTest extends TestCase {

    // ── Data providers ────────────────────────────────────────────────────────

    /**
     * Return all blocks that declare "render": "file:./render.php" in block.json.
     *
     * @return array<string, array{0: string}> PHPUnit data-provider rows.
     */
    public static function server_rendered_block_provider(): array {
        $src_dir = SGS_BLOCKS_PLUGIN_DIR . '/src/blocks';

        if ( ! is_dir( $src_dir ) ) {
            return [];
        }

        $rows = [];

        foreach ( scandir( $src_dir ) as $item ) {
            if ( str_starts_with( $item, '.' ) || 'extensions' === $item ) {
                continue;
            }

            $block_json_path = $src_dir . '/' . $item . '/block.json';

            if ( ! file_exists( $block_json_path ) ) {
                continue;
            }

            $data = json_decode( file_get_contents( $block_json_path ), associative: true );

            if ( isset( $data['render'] ) && str_starts_with( $data['render'], 'file:' ) ) {
                $rows[ $item ] = [ $item ];
            }
        }

        return $rows;
    }

    /**
     * Key blocks with their expected root HTML element. A block whose root comes from the shared
     * container wrapper names its default tag through resolve_kind(), so its needle is that call.
     *
     * @return array<string, array{0: string, 1: string}>
     */
    public static function key_block_element_provider(): array {
        return [
            'hero outputs section'       => [ 'hero',        "SGS_Container_Wrapper::resolve_kind( \$block, 'section' )" ],
            'icon-list outputs ul'       => [ 'icon-list',   '<ul'      ],
            'form contains form element' => [ 'form',        '<form'    ],
        ];
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    /**
     * The longest argument list one lint process is given (Windows stops a command line at 32,767 characters).
     */
    private const LINT_BATCH_CHARS = 20000;

    /**
     * Lint output of each file already linted, keyed by the path it was linted as.
     *
     * @var array<string, string>
     */
    private static array $lint_outputs = [];

    /**
     * Every PHP file the plugin ships and this class lints: each block's render.php, includes/ and the main file.
     *
     * @return string[]
     */
    private static function lint_targets(): array {
        $paths = [ SGS_BLOCKS_PLUGIN_DIR . '/sgs-blocks.php' ];

        foreach ( array_keys( self::server_rendered_block_provider() ) as $slug ) {
            $render = SGS_BLOCKS_PLUGIN_DIR . '/src/blocks/' . $slug . '/render.php';
            if ( file_exists( $render ) ) {
                $paths[] = $render;
            }
        }

        foreach ( self::includes_php_files() as $file ) {
            $paths[] = $file;
        }

        return $paths;
    }

    /**
     * Every PHP file under includes/.
     *
     * @return string[]
     */
    private static function includes_php_files(): array {
        $iterator = new RecursiveIteratorIterator(
            new RecursiveDirectoryIterator( SGS_BLOCKS_PLUGIN_DIR . '/includes', FilesystemIterator::SKIP_DOTS )
        );
        $files    = [];

        foreach ( $iterator as $file ) {
            if ( $file->getExtension() === 'php' ) {
                $files[] = $file->getPathname();
            }
        }

        return $files;
    }

    /**
     * Run `php -l` in one process on the given files, without a shell between.
     *
     * @param string[] $paths Absolute paths.
     * @return string Everything it printed.
     */
    private static function run_lint( array $paths ): string {
        $process = proc_open(
            array_merge( [ PHP_BINARY, '-l' ], $paths ),
            [
                1 => [ 'pipe', 'w' ],
                2 => [ 'redirect', 1 ],
            ],
            $pipes
        );

        if ( ! is_resource( $process ) ) {
            return '';
        }

        $output = (string) stream_get_contents( $pipes[1] );
        fclose( $pipes[1] );
        proc_close( $process );

        return $output;
    }

    /**
     * Lint files, many to a process where PHP takes several in one call (8.3 and later), else one each.
     *
     * A file passes only on its own "No syntax errors detected in <path>" line. Every file without one (a broken file,
     * one the process never reached, or any file below PHP 8.3) is linted by itself, so a failure carries its own
     * message and names its file.
     *
     * @param string[] $paths Absolute paths.
     * @return array<string, string> Lint output by path.
     */
    private static function lint_files( array $paths ): array {
        $outputs = [];

        if ( PHP_VERSION_ID >= 80300 ) {
            $batches = [];
            $batch   = 0;
            $length  = 0;
            foreach ( $paths as $path ) {
                if ( $length + strlen( $path ) > self::LINT_BATCH_CHARS ) {
                    ++$batch;
                    $length = 0;
                }
                $batches[ $batch ][] = $path;
                $length             += strlen( $path ) + 3;
            }

            foreach ( $batches as $files ) {
                $printed = array_flip( preg_split( '/\R/', self::run_lint( $files ) ) );
                foreach ( $files as $path ) {
                    $clean = 'No syntax errors detected in ' . $path;
                    if ( isset( $printed[ $clean ] ) ) {
                        $outputs[ $path ] = $clean;
                    }
                }
            }
        }

        foreach ( $paths as $path ) {
            if ( ! isset( $outputs[ $path ] ) ) {
                $outputs[ $path ] = self::run_lint( [ $path ] );
            }
        }

        return $outputs;
    }

    /**
     * The lint output for one file. The first call lints every file this class checks.
     *
     * @param string $path Absolute path to a PHP file.
     * @return string
     */
    private function php_lint( string $path ): string {
        if ( ! self::$lint_outputs ) {
            self::$lint_outputs = self::lint_files( self::lint_targets() );
        }

        return self::$lint_outputs[ $path ] ?? self::run_lint( [ $path ] );
    }

    // ── Tests ─────────────────────────────────────────────────────────────────

    /**
     * Every block that declares render.php in block.json must have the file.
     *
     * @param string $slug Block slug.
     */
    #[DataProvider( 'server_rendered_block_provider' )]
    public function test_render_php_file_exists( string $slug ): void {
        $this->assertFileExists(
            SGS_BLOCKS_PLUGIN_DIR . '/src/blocks/' . $slug . '/render.php',
            "sgs/{$slug} declares render.php in block.json but the file is missing."
        );
    }

    /**
     * render.php must pass PHP lint (no parse errors).
     *
     * @param string $slug Block slug.
     */
    #[DataProvider( 'server_rendered_block_provider' )]
    public function test_render_php_is_valid_php( string $slug ): void {
        $path = SGS_BLOCKS_PLUGIN_DIR . '/src/blocks/' . $slug . '/render.php';

        if ( ! file_exists( $path ) ) {
            $this->markTestSkipped( "render.php not found for sgs/{$slug}." );
        }

        $output = $this->php_lint( $path );

        $this->assertStringContainsString(
            'No syntax errors',
            $output,
            "sgs/{$slug} render.php has PHP syntax errors:\n{$output}"
        );
    }

    /**
     * render.php must reference at least one of the standard WP render callback
     * variables: $attributes, $content, or $block.
     *
     * Inner/wrapper blocks (e.g. sgs/tab) legitimately use only $content or
     * $block without $attributes, so we allow any of the three.
     *
     * @param string $slug Block slug.
     */
    #[DataProvider( 'server_rendered_block_provider' )]
    public function test_render_php_uses_wp_render_variables( string $slug ): void {
        $path = SGS_BLOCKS_PLUGIN_DIR . '/src/blocks/' . $slug . '/render.php';

        if ( ! file_exists( $path ) ) {
            $this->markTestSkipped( "render.php not found for sgs/{$slug}." );
        }

        $content = file_get_contents( $path );

        $uses_wp_vars = str_contains( $content, '$attributes' )
            || str_contains( $content, '$content' )
            || str_contains( $content, '$block' );

        $this->assertTrue(
            $uses_wp_vars,
            "sgs/{$slug} render.php must use at least one of: \$attributes, \$content, or \$block."
        );
    }

    /**
     * Key blocks must output their expected root HTML element.
     *
     * @param string $slug         Block slug.
     * @param string $expected_tag Expected root HTML element opening tag (e.g. '<section').
     */
    #[DataProvider( 'key_block_element_provider' )]
    public function test_key_block_render_uses_expected_element( string $slug, string $expected_tag ): void {
        $path = SGS_BLOCKS_PLUGIN_DIR . '/src/blocks/' . $slug . '/render.php';

        if ( ! file_exists( $path ) ) {
            $this->markTestSkipped( "render.php not found for sgs/{$slug}." );
        }

        $this->assertStringContainsString(
            $expected_tag,
            file_get_contents( $path ),
            "sgs/{$slug} render.php should contain {$expected_tag}."
        );
    }

    /**
     * render.php files must not be empty.
     *
     * @param string $slug Block slug.
     */
    #[DataProvider( 'server_rendered_block_provider' )]
    public function test_render_php_is_not_empty( string $slug ): void {
        $path = SGS_BLOCKS_PLUGIN_DIR . '/src/blocks/' . $slug . '/render.php';

        if ( ! file_exists( $path ) ) {
            $this->markTestSkipped( "render.php not found for sgs/{$slug}." );
        }

        $this->assertNotEmpty(
            trim( file_get_contents( $path ) ),
            "sgs/{$slug} render.php must not be empty."
        );
    }

    // ── PHP lint: include files ────────────────────────────────────────────────

    /**
     * All PHP files in includes/ must pass PHP lint.
     */
    public function test_includes_php_files_are_valid(): void {
        $includes_dir = SGS_BLOCKS_PLUGIN_DIR . '/includes';

        if ( ! is_dir( $includes_dir ) ) {
            $this->markTestSkipped( 'includes/ directory not found.' );
        }

        $failures = [];

        foreach ( self::includes_php_files() as $path ) {
            $output = $this->php_lint( $path );

            if ( ! str_contains( $output, 'No syntax errors' ) ) {
                $failures[] = $path . ': ' . trim( $output );
            }
        }

        $this->assertEmpty(
            $failures,
            'PHP syntax errors in includes/: ' . PHP_EOL . implode( PHP_EOL, $failures )
        );
    }

    /**
     * A broken file among good ones fails, under its own name, and the good ones still pass.
     */
    public function test_lint_fails_and_names_a_broken_file(): void {
        $dir   = sys_get_temp_dir() . '/sgs-lint-' . bin2hex( random_bytes( 6 ) );
        $files = [
            'first.php'  => "<?php\necho 1;\n",
            'broken.php' => "<?php\nfunction (\n",
            'fatal.php'  => "<?php\nfunction sgs_twice() {}\nfunction sgs_twice() {}\n",
            'last.php'   => "<?php\necho 2;\n",
        ];
        mkdir( $dir );
        $paths = [];
        foreach ( $files as $name => $code ) {
            $paths[ $name ] = $dir . '/' . $name;
            file_put_contents( $paths[ $name ], $code );
        }

        $outputs = self::lint_files( array_values( $paths ) );

        array_map( 'unlink', $paths );
        rmdir( $dir );

        foreach ( [ 'first.php', 'last.php' ] as $good ) {
            $this->assertStringContainsString( 'No syntax errors', $outputs[ $paths[ $good ] ] );
        }
        foreach ( [ 'broken.php', 'fatal.php' ] as $bad ) {
            $this->assertStringNotContainsString( 'No syntax errors', $outputs[ $paths[ $bad ] ] );
            $this->assertStringContainsString( $bad, $outputs[ $paths[ $bad ] ] );
        }
    }

    /**
     * Main plugin file must pass PHP lint.
     */
    public function test_main_plugin_file_is_valid_php(): void {
        $path   = SGS_BLOCKS_PLUGIN_DIR . '/sgs-blocks.php';
        $output = $this->php_lint( $path );

        $this->assertStringContainsString(
            'No syntax errors',
            $output,
            "sgs-blocks.php has PHP syntax errors:\n{$output}"
        );
    }
}
