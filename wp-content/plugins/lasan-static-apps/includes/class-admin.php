<?php
/**
 * The "Công cụ web" screen: drop a build .zip, give it a name and it is a
 * tool on the site (its page under /cong-cu/ is made at once); then new
 * versions with release notes, switching back, editing name / description /
 * icon, and the apps bundled with the plugin.
 *
 * @package Lasan_Static_Apps
 */

namespace Lasan\StaticApps;

defined( 'ABSPATH' ) || exit;

final class Admin {

	const SLUG = 'lasan-static-apps';
	const CAP  = 'manage_options';

	/** Page meta: the page was made here, so its card text follows the app. */
	const MADE_META = '_lsa_made';
	/** Page meta read by the theme's hub cards. */
	const ICON_META = '_lasan_tool_icon';

	public static function init(): void {
		add_action( 'admin_menu', array( __CLASS__, 'menu' ) );
		add_action( 'admin_init', array( __CLASS__, 'auto_sync' ) );
		add_action( 'admin_enqueue_scripts', array( __CLASS__, 'assets' ) );
		add_action( 'current_screen', array( __CLASS__, 'quiet' ) );
		foreach ( array( 'upload', 'activate', 'delete_version', 'delete_app', 'rename', 'handling', 'notes', 'sync', 'create_page' ) as $action ) {
			add_action( 'admin_post_lsa_' . $action, array( __CLASS__, 'handle_' . $action ) );
		}
	}

	/**
	 * On this screen only: other plugins' notices and the update nag stay
	 * out of the way (they show on every other screen), and the body gets a
	 * class for the screen's background.
	 */
	public static function quiet( \WP_Screen $screen ): void {
		if ( 'toplevel_page_' . self::SLUG !== $screen->id ) {
			return;
		}
		remove_all_actions( 'admin_notices' );
		remove_all_actions( 'all_admin_notices' );
		add_filter( 'admin_body_class', static fn( $c ) => $c . ' lsa-screen' );
	}

	public static function menu(): void {
		add_menu_page(
			__( 'Công cụ web', 'lasan-static-apps' ),
			__( 'Công cụ web', 'lasan-static-apps' ),
			self::CAP,
			self::SLUG,
			array( __CLASS__, 'render' ),
			'dashicons-screenoptions',
			58
		);
	}

	public static function assets( string $hook ): void {
		if ( 'toplevel_page_' . self::SLUG !== $hook ) {
			return;
		}
		$base = plugin_dir_url( __DIR__ ) . 'assets/';
		$ver  = Plugin::VERSION;
		wp_enqueue_style( 'lsa-admin', $base . 'admin.css', array(), $ver );
		wp_enqueue_script( 'lsa-admin', $base . 'admin.js', array(), $ver, true );
		wp_localize_script(
			'lsa-admin',
			'lsaAdmin',
			array(
				'renameConfirm' => __( 'Đổi mã từ "%1$s" sang "%2$s"? Đường dẫn file của công cụ sẽ đổi; các trang đang dùng được cập nhật tự động, mã cũ vẫn chạy.', 'lasan-static-apps' ),
				'uploading'     => __( 'Đang tải lên… %s%', 'lasan-static-apps' ),
				'installing'    => __( 'Đang giải nén và cài…', 'lasan-static-apps' ),
				'failed'        => __( 'Tải lên không thành công. Thử lại, hoặc kiểm tra kết nối.', 'lasan-static-apps' ),
				'notZip'        => __( 'Chỉ nhận file .zip.', 'lasan-static-apps' ),
				'tooBig'        => __( 'File lớn hơn giới hạn tải lên của máy chủ (%s).', 'lasan-static-apps' ),
				'maxBytes'      => wp_max_upload_size(),
				'maxLabel'      => size_format( wp_max_upload_size() ),
			)
		);
	}

	/**
	 * A deploy that brings a new bundled version installs it the next time an
	 * admin opens the dashboard (or the server runs tools/static-apps.php).
	 */
	public static function auto_sync(): void {
		if ( wp_doing_ajax() || ! current_user_can( self::CAP ) ) {
			return;
		}
		$done = Store::sync_bundled();
		if ( $done && ! get_transient( 'lsa_notice_' . get_current_user_id() ) ) {
			set_transient( 'lsa_notice_' . get_current_user_id(), self::sync_message( $done ), 60 );
		}
	}

	/**
	 * Icons a tool card can use, as key => inline SVG, from the theme (filter
	 * `lasan_static_apps_icons`). Empty: no icon picker.
	 *
	 * @return array<string, string>
	 */
	public static function icons(): array {
		$icons = apply_filters( 'lasan_static_apps_icons', array() );
		return is_array( $icons ) ? $icons : array();
	}

	/* ---------------------------------------------------------------------
	 * Screen
	 *
	 * One list of tools (search, filter by state), a drawer per tool with
	 * tabs (info / versions / advanced), and the upload in a dialog that the
	 * "+ Thêm công cụ" button, a tool's "Tải bản mới" or a file dropped
	 * anywhere on the screen opens. Returns from actions reopen the drawer
	 * they came from (?tool=…&tab=…).
	 * ------------------------------------------------------------------ */

	/** Everything the list and the drawer show for one tool. */
	private static function tool_info( string $slug, array $app ): array {
		$versions = Store::versions( $slug );
		$active   = (string) ( $app['active'] ?? '' );
		$info     = (array) ( $versions[ $active ] ?? array() );
		$used     = self::pages_using( $slug );
		$live     = array_values( array_filter( $used, static fn( $id ) => 'publish' === get_post_status( $id ) ) );
		$tool     = self::tool_page( $slug );
		$desc     = (string) ( $app['desc'] ?? '' );
		if ( '' === $desc && $tool ) {
			$desc = (string) get_post_field( 'post_excerpt', $tool ); // written on the page before the app had one
		}
		if ( $live ) {
			$state = array( 'live', __( 'Trên web', 'lasan-static-apps' ) );
		} elseif ( $used ) {
			$state = array( 'draft', __( 'Trang nháp', 'lasan-static-apps' ) );
		} else {
			$state = array( 'off', __( 'Chưa lên web', 'lasan-static-apps' ) );
		}
		$icons = self::icons();
		$icon  = (string) ( $app['icon'] ?? 'compass' );
		return array(
			'slug'     => $slug,
			'title'    => (string) $app['title'],
			'desc'     => $desc,
			'icon'     => $icon,
			'svg'      => $icons[ $icon ] ?? ( $icons ? (string) reset( $icons ) : '' ),
			'state'    => $state,
			'active'   => $active,
			'latest'   => Store::latest( $slug ),
			'info'     => $info,
			'versions' => $versions,
			'used'     => $used,
			'tool'     => $tool,
			'open'     => $tool && 'publish' === get_post_status( $tool ) ? (string) get_permalink( $tool ) : ( $live ? (string) get_permalink( $live[0] ) : Store::url( $slug ) ),
			'warnings' => Store::warnings( $slug ),
			'routing'  => Store::routing( $slug ),
			'api'      => Store::api( $slug ),
			'routes'   => (array) ( $info['routes'] ?? array() ),
			'prefixes' => (array) ( $info['prefixes'] ?? array() ),
			'needs'    => array(
				'nav' => Store::has_warning( $slug, 'nav' ),
				'api' => Store::has_warning( $slug, 'api' ) || ! empty( $info['prefixes'] ),
			),
		);
	}

	/** A 24px stroke icon of the screen's own. */
	private static function ui_icon( string $name, int $size = 18 ): string {
		$paths = array(
			'plus'     => '<path d="M12 5v14M5 12h14"/>',
			'search'   => '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
			'external' => '<path d="M14 5h5v5M19 5l-8 8"/><path d="M18 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h4"/>',
			'upload'   => '<path d="M12 15V4m0 0L7.5 8.5M12 4l4.5 4.5"/><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
			'chevron'  => '<path d="m9 6 6 6-6 6"/>',
			'close'    => '<path d="M6 6l12 12M18 6 6 18"/>',
			'grid'     => '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><path d="M16.5 13v7M13 16.5h7"/>',
			'globe'    => '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.5 3.5 5.3 3.5 8.5s-1.1 6-3.5 8.5c-2.4-2.5-3.5-5.3-3.5-8.5s1.1-6 3.5-8.5Z"/>',
			'alert'    => '<path d="M12 4 2.8 19.5h18.4L12 4Z"/><path d="M12 10v4.2M12 17.2v.1"/>',
			'disk'     => '<ellipse cx="12" cy="6.5" rx="7.5" ry="3"/><path d="M4.5 6.5v11c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-11"/><path d="M4.5 12c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3"/>',
			'edit'     => '<path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>',
			'check'    => '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
			'box'      => '<path d="M12 3 4 7v10l8 4 8-4V7l-8-4Z"/><path d="m4 7 8 4 8-4M12 11v10"/>',
		);
		return sprintf(
			'<svg class="lsa-i" width="%1$d" height="%1$d" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">%2$s</svg>',
			$size,
			$paths[ $name ] ?? ''
		);
	}

	public static function render(): void {
		if ( ! current_user_can( self::CAP ) ) {
			return;
		}
		$apps    = Store::all();
		$bundled = Store::bundled();
		$hub     = get_page_by_path( self::hub_path() );
		$hub_url = $hub ? (string) get_permalink( $hub ) : home_url( '/' . self::hub_path() . '/' );
		$tools   = array();
		foreach ( $apps as $slug => $app ) {
			$tools[] = self::tool_info( (string) $slug, $app );
		}
		$count = array(
			'all'  => count( $tools ),
			'live' => count( array_filter( $tools, static fn( $t ) => 'live' === $t['state'][0] ) ),
			'off'  => count( array_filter( $tools, static fn( $t ) => 'live' !== $t['state'][0] ) ),
			'warn' => count( array_filter( $tools, static fn( $t ) => (bool) $t['warnings'] ) ),
		);
		$bytes = array_sum( array_map( static fn( $t ) => (int) ( $t['info']['bytes'] ?? 0 ), $tools ) );
		?>
		<div class="wrap lsa" data-lsa>
			<header class="lsa-top">
				<div class="lsa-top__title">
					<span class="lsa-logo"><?php echo self::ui_icon( 'grid', 22 ); // phpcs:ignore WordPress.Security.EscapeOutput ?></span>
					<div>
						<h1><?php esc_html_e( 'Công cụ web', 'lasan-static-apps' ); ?></h1>
						<p>
							<?php
							/* translators: %s: hub path */
							printf( esc_html__( 'Công cụ chạy ngay trong trình duyệt, hiện ở %s.', 'lasan-static-apps' ), '<a href="' . esc_url( $hub_url ) . '" target="_blank" rel="noopener">/' . esc_html( self::hub_path() ) . '/</a>' );
							?>
						</p>
					</div>
				</div>
				<div class="lsa-top__act">
					<a class="lsa-btn lsa-btn--ghost" href="<?php echo esc_url( $hub_url ); ?>" target="_blank" rel="noopener"><?php echo self::ui_icon( 'external', 16 ); // phpcs:ignore ?><span><?php esc_html_e( 'Xem trên web', 'lasan-static-apps' ); ?></span></a>
					<button type="button" class="lsa-btn lsa-btn--primary" data-lsa-add><?php echo self::ui_icon( 'plus', 16 ); // phpcs:ignore ?><span><?php esc_html_e( 'Thêm công cụ', 'lasan-static-apps' ); ?></span></button>
				</div>
			</header>
			<hr class="wp-header-end">
			<?php self::notice(); ?>

			<section class="lsa-stats" aria-label="<?php esc_attr_e( 'Tổng quan', 'lasan-static-apps' ); ?>">
				<div class="lsa-stat"><span class="lsa-stat__i"><?php echo self::ui_icon( 'grid' ); // phpcs:ignore ?></span><div><b><?php echo (int) $count['all']; ?></b><span><?php esc_html_e( 'công cụ', 'lasan-static-apps' ); ?></span></div></div>
				<div class="lsa-stat is-live"><span class="lsa-stat__i"><?php echo self::ui_icon( 'globe' ); // phpcs:ignore ?></span><div><b><?php echo (int) $count['live']; ?></b><span><?php esc_html_e( 'đang hiện trên web', 'lasan-static-apps' ); ?></span></div></div>
				<div class="lsa-stat<?php echo $count['warn'] ? ' is-warn' : ''; ?>"><span class="lsa-stat__i"><?php echo self::ui_icon( $count['warn'] ? 'alert' : 'check' ); // phpcs:ignore ?></span><div><b><?php echo (int) $count['warn']; ?></b><span><?php esc_html_e( 'cần xem lại', 'lasan-static-apps' ); ?></span></div></div>
				<div class="lsa-stat"><span class="lsa-stat__i"><?php echo self::ui_icon( 'disk' ); // phpcs:ignore ?></span><div><b><?php echo esc_html( $bytes ? size_format( $bytes, 1 ) : '0' ); ?></b><span><?php esc_html_e( 'dung lượng đang dùng', 'lasan-static-apps' ); ?></span></div></div>
			</section>

			<section class="lsa-list">
				<div class="lsa-list__bar">
					<label class="lsa-search">
						<?php echo self::ui_icon( 'search', 17 ); // phpcs:ignore ?>
						<input type="search" placeholder="<?php esc_attr_e( 'Tìm theo tên hoặc mã…', 'lasan-static-apps' ); ?>" data-lsa-search aria-label="<?php esc_attr_e( 'Tìm công cụ', 'lasan-static-apps' ); ?>">
					</label>
					<div class="lsa-filter" role="group" aria-label="<?php esc_attr_e( 'Lọc', 'lasan-static-apps' ); ?>">
						<?php
						foreach ( array(
							'all'  => __( 'Tất cả', 'lasan-static-apps' ),
							'live' => __( 'Trên web', 'lasan-static-apps' ),
							'off'  => __( 'Chưa lên web', 'lasan-static-apps' ),
							'warn' => __( 'Cần xem lại', 'lasan-static-apps' ),
						) as $key => $label ) :
							if ( 'warn' === $key && ! $count['warn'] ) {
								continue;
							}
							?>
							<button type="button" data-lsa-filter="<?php echo esc_attr( $key ); ?>" aria-pressed="<?php echo 'all' === $key ? 'true' : 'false'; ?>"><?php echo esc_html( $label ); ?> <span><?php echo (int) $count[ $key ]; ?></span></button>
						<?php endforeach; ?>
					</div>
				</div>

				<?php if ( ! $tools ) : ?>
					<div class="lsa-empty">
						<span class="lsa-empty__i"><?php echo self::ui_icon( 'upload', 30 ); // phpcs:ignore ?></span>
						<h2><?php esc_html_e( 'Chưa có công cụ nào', 'lasan-static-apps' ); ?></h2>
						<p><?php esc_html_e( 'Kéo file .zip bản build vào đây, hoặc bấm Thêm công cụ.', 'lasan-static-apps' ); ?></p>
						<button type="button" class="lsa-btn lsa-btn--primary" data-lsa-add><?php echo self::ui_icon( 'plus', 16 ); // phpcs:ignore ?><span><?php esc_html_e( 'Thêm công cụ', 'lasan-static-apps' ); ?></span></button>
					</div>
				<?php else : ?>
					<div class="lsa-table" role="list">
						<div class="lsa-table__head" aria-hidden="true">
							<span><?php esc_html_e( 'Công cụ', 'lasan-static-apps' ); ?></span>
							<span><?php esc_html_e( 'Trạng thái', 'lasan-static-apps' ); ?></span>
							<span><?php esc_html_e( 'Phiên bản', 'lasan-static-apps' ); ?></span>
							<span><?php esc_html_e( 'Cập nhật', 'lasan-static-apps' ); ?></span>
							<span></span>
						</div>
						<?php foreach ( $tools as $t ) : ?>
							<?php self::render_row( $t ); ?>
						<?php endforeach; ?>
						<p class="lsa-none" hidden><?php esc_html_e( 'Không có công cụ nào khớp.', 'lasan-static-apps' ); ?></p>
					</div>
				<?php endif; ?>
			</section>

			<?php if ( $bundled ) : ?>
				<?php self::render_bundled( $bundled ); ?>
			<?php endif; ?>

			<?php
			foreach ( $tools as $t ) {
				self::render_drawer( $t );
			}
			self::render_upload( $apps );
			?>
			<div class="lsa-dropveil" hidden><div><?php echo self::ui_icon( 'upload', 34 ); // phpcs:ignore ?><strong><?php esc_html_e( 'Thả file .zip để tải lên', 'lasan-static-apps' ); ?></strong></div></div>
		</div>
		<?php
	}

	private static function render_row( array $t ): void {
		$slug = $t['slug'];
		?>
		<article class="lsa-row" role="listitem" id="<?php echo esc_attr( 'lsa-row-' . $slug ); ?>" data-lsa-row data-slug="<?php echo esc_attr( $slug ); ?>" data-state="<?php echo esc_attr( $t['state'][0] ); ?>" data-warn="<?php echo $t['warnings'] ? '1' : '0'; ?>" data-search="<?php echo esc_attr( remove_accents( mb_strtolower( $t['title'] . ' ' . $slug ) ) ); ?>">
			<button type="button" class="lsa-row__main" data-lsa-open="<?php echo esc_attr( $slug ); ?>">
				<span class="lsa-tile"><?php echo $t['svg']; // phpcs:ignore WordPress.Security.EscapeOutput ?></span>
				<span class="lsa-row__text">
					<strong><?php echo esc_html( $t['title'] ); ?></strong>
					<span><?php echo '' !== $t['desc'] ? esc_html( $t['desc'] ) : '<em>' . esc_html__( 'Chưa có mô tả', 'lasan-static-apps' ) . '</em>'; ?></span>
				</span>
			</button>
			<span class="lsa-row__state">
				<span class="lsa-pill is-<?php echo esc_attr( $t['state'][0] ); ?>"><?php echo esc_html( $t['state'][1] ); ?></span>
				<?php if ( $t['warnings'] ) : ?>
					<span class="lsa-pill is-warn" title="<?php echo esc_attr( implode( "\n", $t['warnings'] ) ); ?>"><?php echo self::ui_icon( 'alert', 13 ); // phpcs:ignore ?><?php esc_html_e( 'Cần xem', 'lasan-static-apps' ); ?></span>
				<?php endif; ?>
			</span>
			<span class="lsa-row__ver">
				<code><?php echo esc_html( $t['active'] ?: '—' ); ?></code>
				<?php if ( $t['latest'] && $t['latest'] !== $t['active'] ) : ?>
					<span class="lsa-new"><?php echo esc_html( sprintf( /* translators: %s: version */ __( 'có %s', 'lasan-static-apps' ), $t['latest'] ) ); ?></span>
				<?php endif; ?>
			</span>
			<span class="lsa-row__date"><?php echo isset( $t['info']['added'] ) ? esc_html( wp_date( 'd/m/Y', (int) $t['info']['added'] ) ) : '—'; ?></span>
			<span class="lsa-row__act">
				<?php if ( $t['open'] ) : ?>
					<a class="lsa-icon-btn" href="<?php echo esc_url( $t['open'] ); ?>" target="_blank" rel="noopener" title="<?php esc_attr_e( 'Mở công cụ', 'lasan-static-apps' ); ?>"><?php echo self::ui_icon( 'external', 17 ); // phpcs:ignore ?><span class="screen-reader-text"><?php esc_html_e( 'Mở công cụ', 'lasan-static-apps' ); ?></span></a>
				<?php endif; ?>
				<button type="button" class="lsa-icon-btn" data-lsa-update="<?php echo esc_attr( $slug ); ?>" title="<?php esc_attr_e( 'Tải bản mới', 'lasan-static-apps' ); ?>"><?php echo self::ui_icon( 'upload', 17 ); // phpcs:ignore ?><span class="screen-reader-text"><?php esc_html_e( 'Tải bản mới', 'lasan-static-apps' ); ?></span></button>
				<button type="button" class="lsa-icon-btn" data-lsa-open="<?php echo esc_attr( $slug ); ?>" title="<?php esc_attr_e( 'Chi tiết', 'lasan-static-apps' ); ?>"><?php echo self::ui_icon( 'chevron', 17 ); // phpcs:ignore ?><span class="screen-reader-text"><?php esc_html_e( 'Chi tiết', 'lasan-static-apps' ); ?></span></button>
			</span>
		</article>
		<?php
	}

	private static function render_drawer( array $t ): void {
		$slug   = $t['slug'];
		$action = esc_url( admin_url( 'admin-post.php' ) );
		$routes = $t['routes'];
		$show   = static fn( array $r ) => implode( ', ', array_map( static fn( $x ) => '/' . $x, array_slice( $r, 0, 3 ) ) ) . ( count( $r ) > 3 ? '…' : '' );
		?>
		<dialog class="lsa-drawer" id="<?php echo esc_attr( 'lsa-d-' . $slug ); ?>" data-lsa-drawer="<?php echo esc_attr( $slug ); ?>" aria-labelledby="<?php echo esc_attr( 'lsa-dt-' . $slug ); ?>">
			<div class="lsa-drawer__in">
				<header class="lsa-drawer__head">
					<span class="lsa-tile lsa-tile--lg"><?php echo $t['svg']; // phpcs:ignore WordPress.Security.EscapeOutput ?></span>
					<div class="lsa-drawer__title">
						<h2 id="<?php echo esc_attr( 'lsa-dt-' . $slug ); ?>"><?php echo esc_html( $t['title'] ); ?></h2>
						<div><span class="lsa-pill is-<?php echo esc_attr( $t['state'][0] ); ?>"><?php echo esc_html( $t['state'][1] ); ?></span> <code><?php echo esc_html( $slug ); ?></code></div>
					</div>
					<button type="button" class="lsa-icon-btn lsa-drawer__close" data-lsa-close title="<?php esc_attr_e( 'Đóng', 'lasan-static-apps' ); ?>"><?php echo self::ui_icon( 'close', 18 ); // phpcs:ignore ?><span class="screen-reader-text"><?php esc_html_e( 'Đóng', 'lasan-static-apps' ); ?></span></button>
				</header>

				<div class="lsa-drawer__quick">
					<?php if ( $t['open'] ) : ?>
						<a class="lsa-btn lsa-btn--ghost lsa-btn--sm" href="<?php echo esc_url( $t['open'] ); ?>" target="_blank" rel="noopener"><?php echo self::ui_icon( 'external', 15 ); // phpcs:ignore ?><span><?php esc_html_e( 'Mở', 'lasan-static-apps' ); ?></span></a>
					<?php endif; ?>
					<button type="button" class="lsa-btn lsa-btn--ghost lsa-btn--sm" data-lsa-update="<?php echo esc_attr( $slug ); ?>"><?php echo self::ui_icon( 'upload', 15 ); // phpcs:ignore ?><span><?php esc_html_e( 'Tải bản mới', 'lasan-static-apps' ); ?></span></button>
					<?php if ( $t['tool'] ) : ?>
						<a class="lsa-btn lsa-btn--ghost lsa-btn--sm" href="<?php echo esc_url( (string) get_edit_post_link( $t['tool'] ) ); ?>"><?php echo self::ui_icon( 'edit', 15 ); // phpcs:ignore ?><span><?php esc_html_e( 'Sửa trang', 'lasan-static-apps' ); ?></span></a>
					<?php endif; ?>
					<?php if ( ! $t['used'] ) : ?>
						<form method="post" action="<?php echo $action; // phpcs:ignore ?>">
							<input type="hidden" name="action" value="lsa_create_page">
							<input type="hidden" name="slug" value="<?php echo esc_attr( $slug ); ?>">
							<?php wp_nonce_field( 'lsa_create_page_' . $slug ); ?>
							<button type="submit" class="lsa-btn lsa-btn--primary lsa-btn--sm"><?php echo self::ui_icon( 'globe', 15 ); // phpcs:ignore ?><span><?php echo esc_html( sprintf( /* translators: %s: hub path */ __( 'Đăng lên %s', 'lasan-static-apps' ), '/' . self::hub_path() . '/' ) ); ?></span></button>
						</form>
					<?php endif; ?>
				</div>

				<?php if ( $t['warnings'] ) : ?>
					<div class="lsa-callout is-warn"><?php echo self::ui_icon( 'alert', 18 ); // phpcs:ignore ?><div><strong><?php esc_html_e( 'Bản đang dùng có thể không chạy được trên website', 'lasan-static-apps' ); ?></strong>
						<ul><?php foreach ( $t['warnings'] as $w ) : ?><li><?php echo esc_html( $w ); ?></li><?php endforeach; ?></ul>
						<button type="button" class="lsa-link" data-lsa-tab-go="adv"><?php esc_html_e( 'Xử lý trong tab Nâng cao', 'lasan-static-apps' ); ?> →</button></div></div>
				<?php elseif ( $t['routing'] || '' !== $t['api'] ) : ?>
					<div class="lsa-callout is-ok"><?php echo self::ui_icon( 'check', 18 ); // phpcs:ignore ?><div>
						<?php
						$parts = array();
						if ( $t['routing'] ) {
							/* translators: %s: the app's paths */
							$parts[] = sprintf( __( 'Đường dẫn riêng của app (%s) chạy được trong website.', 'lasan-static-apps' ), $routes ? $show( $routes ) : '/' );
						}
						if ( '' !== $t['api'] ) {
							/* translators: %s: API server */
							$parts[] = sprintf( __( 'API gửi tới %s.', 'lasan-static-apps' ), $t['api'] );
						}
						echo esc_html( implode( ' ', $parts ) );
						?>
					</div></div>
				<?php endif; ?>

				<nav class="lsa-tabs" role="tablist">
					<button type="button" role="tab" data-lsa-tab="info" aria-selected="true"><?php esc_html_e( 'Thông tin', 'lasan-static-apps' ); ?></button>
					<button type="button" role="tab" data-lsa-tab="versions" aria-selected="false"><?php esc_html_e( 'Phiên bản', 'lasan-static-apps' ); ?> <span><?php echo (int) count( $t['versions'] ); ?></span></button>
					<button type="button" role="tab" data-lsa-tab="adv" aria-selected="false"><?php esc_html_e( 'Nâng cao', 'lasan-static-apps' ); ?><?php echo $t['warnings'] ? ' <i class="lsa-dot"></i>' : ''; ?></button>
				</nav>

				<section class="lsa-panel" data-lsa-panel="info" role="tabpanel">
					<form method="post" action="<?php echo $action; // phpcs:ignore ?>" class="lsa-rename" data-lsa-slug="<?php echo esc_attr( $slug ); ?>">
						<input type="hidden" name="action" value="lsa_rename">
						<input type="hidden" name="slug" value="<?php echo esc_attr( $slug ); ?>">
						<?php wp_nonce_field( 'lsa_rename_' . $slug ); ?>
						<div class="lsa-fields">
							<label class="lsa-field lsa-field--wide"><span><?php esc_html_e( 'Tên công cụ', 'lasan-static-apps' ); ?></span>
								<input type="text" name="title" value="<?php echo esc_attr( $t['title'] ); ?>" required></label>
							<label class="lsa-field lsa-field--wide"><span><?php esc_html_e( 'Mô tả ngắn', 'lasan-static-apps' ); ?> <em><?php esc_html_e( 'trên thẻ công cụ và trong kết quả Google', 'lasan-static-apps' ); ?></em></span>
								<textarea name="desc" rows="3" maxlength="300"><?php echo esc_textarea( $t['desc'] ); ?></textarea></label>
							<?php self::icon_picker( 'icon', $t['icon'], $slug ); ?>
							<label class="lsa-field lsa-field--wide"><span><?php esc_html_e( 'Đường dẫn', 'lasan-static-apps' ); ?></span>
								<span class="lsa-path"><span><?php echo esc_html( '/' . self::hub_path() . '/' ); ?></span><input type="text" name="new_slug" value="<?php echo esc_attr( $slug ); ?>" class="code" pattern="[a-z0-9\-]+" required><span>/</span></span></label>
						</div>
						<div class="lsa-panel__foot"><button type="submit" class="lsa-btn lsa-btn--primary"><?php esc_html_e( 'Lưu thay đổi', 'lasan-static-apps' ); ?></button></div>
					</form>
				</section>

				<section class="lsa-panel" data-lsa-panel="versions" role="tabpanel" hidden>
					<ol class="lsa-timeline">
						<?php foreach ( $t['versions'] as $version => $v ) : ?>
							<?php
							$version = (string) $version;
							$current = $t['active'] === $version;
							?>
							<li class="<?php echo $current ? 'is-current' : ''; ?>">
								<div class="lsa-timeline__head">
									<a href="<?php echo esc_url( Store::url( $slug, $version ) ); ?>" target="_blank" rel="noopener" title="<?php esc_attr_e( 'Mở bản này', 'lasan-static-apps' ); ?>"><code><?php echo esc_html( $version ); ?></code></a>
									<?php if ( $current ) : ?><span class="lsa-pill is-live"><?php esc_html_e( 'Đang dùng', 'lasan-static-apps' ); ?></span><?php endif; ?>
									<?php if ( ! $current ) : ?>
										<span class="lsa-timeline__act">
											<?php self::action_button( 'activate', $slug, $version, __( 'Dùng bản này', 'lasan-static-apps' ) ); ?>
											<?php self::action_button( 'delete_version', $slug, $version, __( 'Xoá', 'lasan-static-apps' ), __( 'Xoá phiên bản này?', 'lasan-static-apps' ), 'lsa-link is-danger' ); ?>
										</span>
									<?php endif; ?>
								</div>
								<div class="lsa-timeline__meta"><?php echo esc_html( wp_date( 'd/m/Y H:i', (int) $v['added'] ) . ' · ' . size_format( (int) $v['bytes'] ) . ' · ' . (int) $v['files'] . ' file · ' . (string) $v['source'] ); ?></div>
								<details class="lsa-notes">
									<summary><?php echo '' !== (string) ( $v['notes'] ?? '' ) ? esc_html( (string) $v['notes'] ) : '<em>' . esc_html__( 'Thêm ghi chú thay đổi…', 'lasan-static-apps' ) . '</em>'; ?></summary>
									<form method="post" action="<?php echo $action; // phpcs:ignore ?>">
										<input type="hidden" name="action" value="lsa_notes">
										<input type="hidden" name="slug" value="<?php echo esc_attr( $slug ); ?>">
										<input type="hidden" name="version" value="<?php echo esc_attr( $version ); ?>">
										<?php wp_nonce_field( 'lsa_notes_' . $slug . '_' . $version ); ?>
										<textarea name="notes" rows="3"><?php echo esc_textarea( (string) ( $v['notes'] ?? '' ) ); ?></textarea>
										<button type="submit" class="lsa-btn lsa-btn--ghost lsa-btn--sm"><?php esc_html_e( 'Lưu ghi chú', 'lasan-static-apps' ); ?></button>
									</form>
								</details>
							</li>
						<?php endforeach; ?>
					</ol>
				</section>

				<section class="lsa-panel" data-lsa-panel="adv" role="tabpanel" hidden>
					<form method="post" action="<?php echo $action; // phpcs:ignore ?>">
						<input type="hidden" name="action" value="lsa_handling">
						<input type="hidden" name="slug" value="<?php echo esc_attr( $slug ); ?>">
						<?php wp_nonce_field( 'lsa_handling_' . $slug ); ?>
						<label class="lsa-switch">
							<input type="checkbox" name="routing" value="1" <?php checked( $t['routing'] ); ?>>
							<i aria-hidden="true"></i>
							<span><strong><?php esc_html_e( 'App có đường dẫn riêng', 'lasan-static-apps' ); ?></strong>
								<?php
								echo esc_html(
									$t['needs']['nav'] || $routes
										/* translators: %s: the app's paths */
										? sprintf( __( 'App dùng %s. Cho app chạy trong khung như ở gốc tên miền: chuyển trang trong app thay vì ra trang 404, tải lại vẫn chạy.', 'lasan-static-apps' ), $show( $routes ?: array( 'login' ) ) )
										: __( 'Bật khi app dùng React Router, Vue Router… theo đường dẫn (/login, /dashboard) mà mở ra bị trống hoặc lỗi 404.', 'lasan-static-apps' )
								);
								?>
							</span>
						</label>
						<?php if ( $t['needs']['api'] || '' !== $t['api'] ) : ?>
							<label class="lsa-field lsa-field--wide"><span><?php esc_html_e( 'Máy chủ API', 'lasan-static-apps' ); ?></span>
								<input type="url" name="api" value="<?php echo esc_attr( $t['api'] ); ?>" placeholder="https://api.example.com">
								<small>
									<?php
									/* translators: %s: API path prefixes, e.g. /api */
									echo esc_html( sprintf( __( 'App gọi %s trên máy chủ của nó. Điền địa chỉ máy chủ đang chạy API đó; máy chủ phải cho phép lasanmarine.com gọi (CORS).', 'lasan-static-apps' ), implode( ', ', $t['prefixes'] ?: array( '/api' ) ) ) );
									?>
								</small></label>
						<?php else : ?>
							<input type="hidden" name="api" value="">
						<?php endif; ?>
						<div class="lsa-panel__foot"><button type="submit" class="lsa-btn lsa-btn--primary"><?php esc_html_e( 'Lưu', 'lasan-static-apps' ); ?></button></div>
					</form>

					<div class="lsa-block">
						<h3><?php esc_html_e( 'Trang dùng công cụ', 'lasan-static-apps' ); ?></h3>
						<?php if ( $t['used'] ) : ?>
							<ul class="lsa-pages">
								<?php foreach ( $t['used'] as $post ) : ?>
									<li>
										<a href="<?php echo esc_url( (string) get_permalink( $post ) ); ?>" target="_blank" rel="noopener"><?php echo esc_html( get_the_title( $post ) ); ?></a>
										<?php if ( 'publish' !== get_post_status( $post ) ) : ?>
											<span class="lsa-pill is-draft"><?php echo esc_html( (string) get_post_status_object( (string) get_post_status( $post ) )->label ); ?></span>
										<?php endif; ?>
										<a class="lsa-link" href="<?php echo esc_url( (string) get_edit_post_link( $post ) ); ?>"><?php esc_html_e( 'Sửa', 'lasan-static-apps' ); ?></a>
									</li>
								<?php endforeach; ?>
							</ul>
						<?php else : ?>
							<p class="lsa-muted"><?php esc_html_e( 'Chưa có trang nào dùng, nên công cụ chưa hiện trên web.', 'lasan-static-apps' ); ?></p>
						<?php endif; ?>
					</div>

					<div class="lsa-block lsa-danger">
						<h3><?php esc_html_e( 'Xoá công cụ', 'lasan-static-apps' ); ?></h3>
						<p class="lsa-muted"><?php esc_html_e( 'Xoá công cụ và mọi phiên bản. Trang công cụ (nếu có) không bị xoá nhưng sẽ không còn hiện công cụ.', 'lasan-static-apps' ); ?></p>
						<?php
						$confirm = $t['used']
							/* translators: %d: number of pages */
							? sprintf( __( 'Công cụ này đang được %d trang dùng; các trang đó sẽ không còn hiển thị công cụ. Xoá công cụ và mọi phiên bản?', 'lasan-static-apps' ), count( $t['used'] ) )
							: __( 'Xoá công cụ và mọi phiên bản?', 'lasan-static-apps' );
						self::action_button( 'delete_app', $slug, '', __( 'Xoá công cụ', 'lasan-static-apps' ), $confirm, 'lsa-btn lsa-btn--danger lsa-btn--sm' );
						?>
					</div>
				</section>
			</div>
		</dialog>
		<?php
	}

	private static function render_upload( array $apps ): void {
		?>
		<dialog class="lsa-modal" id="lsa-add" aria-labelledby="lsa-add-title">
			<form id="lsa-upload" class="lsa-up" method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" enctype="multipart/form-data">
				<input type="hidden" name="action" value="lsa_upload">
				<?php wp_nonce_field( 'lsa_upload' ); ?>
				<header class="lsa-modal__head">
					<h2 id="lsa-add-title"><?php esc_html_e( 'Tải lên công cụ', 'lasan-static-apps' ); ?></h2>
					<button type="button" class="lsa-icon-btn" data-lsa-close title="<?php esc_attr_e( 'Đóng', 'lasan-static-apps' ); ?>"><?php echo self::ui_icon( 'close', 18 ); // phpcs:ignore ?><span class="screen-reader-text"><?php esc_html_e( 'Đóng', 'lasan-static-apps' ); ?></span></button>
				</header>

				<div class="lsa-modal__body">
					<label class="lsa-drop" for="lsa-zip">
						<input type="file" id="lsa-zip" name="lsa_zip" accept=".zip,application/zip" required>
						<span class="lsa-drop__icon" aria-hidden="true"><?php echo self::ui_icon( 'upload', 26 ); // phpcs:ignore ?></span>
						<span class="lsa-drop__empty">
							<strong><?php esc_html_e( 'Kéo file .zip bản build vào đây', 'lasan-static-apps' ); ?></strong>
							<span>
								<?php
								/* translators: %s: maximum upload size */
								printf( esc_html__( 'hoặc bấm để chọn · thư mục build (dist/) nén lại, có index.html · tối đa %s', 'lasan-static-apps' ), esc_html( size_format( wp_max_upload_size() ) ) );
								?>
							</span>
						</span>
						<span class="lsa-drop__file" hidden>
							<span class="lsa-drop__zip"><?php echo self::ui_icon( 'box', 20 ); // phpcs:ignore ?></span>
							<strong data-lsa-file></strong>
							<span><?php esc_html_e( 'Đổi file', 'lasan-static-apps' ); ?></span>
						</span>
					</label>

					<div class="lsa-seg" role="radiogroup" aria-label="<?php esc_attr_e( 'Loại tải lên', 'lasan-static-apps' ); ?>">
						<label><input type="radio" name="lsa_mode" value="new" checked> <span><?php esc_html_e( 'Công cụ mới', 'lasan-static-apps' ); ?></span></label>
						<label<?php echo $apps ? '' : ' hidden'; ?>><input type="radio" name="lsa_mode" value="update"> <span><?php esc_html_e( 'Bản mới cho công cụ có sẵn', 'lasan-static-apps' ); ?></span></label>
					</div>

					<div class="lsa-fields" data-lsa-when="new">
						<label class="lsa-field lsa-field--wide">
							<span><?php esc_html_e( 'Tên công cụ', 'lasan-static-apps' ); ?></span>
							<input type="text" id="lsa-title" name="lsa_title" placeholder="<?php esc_attr_e( 'Mô phỏng ổn định tàu', 'lasan-static-apps' ); ?>" autocomplete="off">
							<span class="lsa-path lsa-path--hint"><span><?php echo esc_html( wp_parse_url( home_url(), PHP_URL_HOST ) . '/' . self::hub_path() . '/' ); ?></span><input type="text" id="lsa-slug" name="lsa_slug" pattern="[a-z0-9\-]+" placeholder="mo-phong-on-dinh-tau" aria-label="<?php esc_attr_e( 'Đường dẫn (slug)', 'lasan-static-apps' ); ?>" autocomplete="off"><span>/</span></span>
						</label>
						<label class="lsa-field lsa-field--wide">
							<span><?php esc_html_e( 'Mô tả ngắn', 'lasan-static-apps' ); ?> <em><?php esc_html_e( 'trên thẻ công cụ và trong kết quả Google', 'lasan-static-apps' ); ?></em></span>
							<textarea name="lsa_desc" rows="2" maxlength="300" placeholder="<?php esc_attr_e( 'Tính nhanh … ngay trên trình duyệt, không cần cài đặt.', 'lasan-static-apps' ); ?>"></textarea>
						</label>
						<?php self::icon_picker( 'lsa_icon', 'compass', 'new' ); ?>
					</div>

					<div class="lsa-fields" data-lsa-when="update" hidden>
						<label class="lsa-field lsa-field--wide">
							<span><?php esc_html_e( 'Cho công cụ', 'lasan-static-apps' ); ?></span>
							<select id="lsa-target" name="lsa_target">
								<?php foreach ( $apps as $slug => $app ) : ?>
									<option value="<?php echo esc_attr( $slug ); ?>" data-next="<?php echo esc_attr( Store::next_version( Store::latest( $slug ) ) ); ?>"><?php echo esc_html( $app['title'] . ' — ' . Store::latest( $slug ) ); ?></option>
								<?php endforeach; ?>
							</select>
						</label>
					</div>

					<details class="lsa-adv">
						<summary><?php esc_html_e( 'Phiên bản và ghi chú', 'lasan-static-apps' ); ?></summary>
						<div class="lsa-fields">
							<label class="lsa-field">
								<span><?php esc_html_e( 'Phiên bản', 'lasan-static-apps' ); ?></span>
								<input type="text" id="lsa-version" name="lsa_version" class="code" pattern="[0-9]+\.[0-9]+\.[0-9]+(-[0-9a-z.]+)?" placeholder="1.0.0">
							</label>
							<label class="lsa-field lsa-field--grow">
								<span><?php esc_html_e( 'Ghi chú thay đổi', 'lasan-static-apps' ); ?></span>
								<input type="text" name="lsa_notes" placeholder="<?php esc_attr_e( 'Sửa lỗi tính GZ ở góc nghiêng lớn; thêm xuất PDF…', 'lasan-static-apps' ); ?>">
							</label>
							<small class="lsa-field--wide lsa-muted"><?php esc_html_e( 'Để trống số phiên bản: lấy từ app.json / package.json trong zip, nếu không có thì tự tăng.', 'lasan-static-apps' ); ?></small>
							<label class="lsa-check"><input type="checkbox" name="lsa_activate" value="1" checked> <?php esc_html_e( 'Dùng ngay bản này trên site', 'lasan-static-apps' ); ?> <em><?php esc_html_e( '(bỏ chọn để cài sẵn, xem thử rồi mới dùng)', 'lasan-static-apps' ); ?></em></label>
						</div>
					</details>
				</div>

				<footer class="lsa-modal__foot">
					<label class="lsa-check" data-lsa-when="new"><input type="checkbox" name="lsa_publish" value="1" checked>
						<?php
						/* translators: %s: hub path */
						printf( esc_html__( 'Đăng lên %s ngay', 'lasan-static-apps' ), '<code>/' . esc_html( self::hub_path() ) . '/</code>' );
						?>
					</label>
					<div class="lsa-progress" hidden><i></i><span data-lsa-progress></span></div>
					<button type="button" class="lsa-btn lsa-btn--ghost" data-lsa-close><?php esc_html_e( 'Huỷ', 'lasan-static-apps' ); ?></button>
					<button type="submit" class="lsa-btn lsa-btn--primary"><?php echo self::ui_icon( 'upload', 16 ); // phpcs:ignore ?><span><?php esc_html_e( 'Tải lên', 'lasan-static-apps' ); ?></span></button>
				</footer>
			</form>
		</dialog>
		<?php
	}

	private static function render_bundled( array $bundled ): void {
		?>
		<details class="lsa-bundled">
			<summary><?php echo self::ui_icon( 'box', 16 ); // phpcs:ignore ?><?php esc_html_e( 'Gói kèm plugin', 'lasan-static-apps' ); ?> <span><?php echo (int) count( $bundled ); ?></span></summary>
			<p class="lsa-muted"><?php esc_html_e( 'Bản build trong thư mục apps/<slug>/ của plugin (có app.json ghi số phiên bản) đi theo code khi deploy. Bản mới ở đây được cài khi quản trị viên mở trang quản trị; nếu mới hơn bản đang dùng thì được dùng luôn.', 'lasan-static-apps' ); ?></p>
			<table class="lsa-grid-table">
				<thead><tr>
					<th><?php esc_html_e( 'Công cụ', 'lasan-static-apps' ); ?></th>
					<th><?php esc_html_e( 'Trong plugin', 'lasan-static-apps' ); ?></th>
					<th><?php esc_html_e( 'Trên site', 'lasan-static-apps' ); ?></th>
				</tr></thead>
				<tbody>
				<?php foreach ( $bundled as $slug => $b ) : ?>
					<?php $installed = isset( Store::versions( $slug )[ $b['version'] ] ); ?>
					<tr>
						<td><?php echo esc_html( $b['name'] ); ?> <code><?php echo esc_html( $slug ); ?></code></td>
						<td><code><?php echo esc_html( $b['version'] ); ?></code></td>
						<td>
							<?php
							if ( $installed ) {
								echo esc_html( Store::active( $slug ) === $b['version'] ? __( 'đã cài, đang dùng', 'lasan-static-apps' ) : __( 'đã cài', 'lasan-static-apps' ) );
							} else {
								echo esc_html( Store::get( $slug ) ? __( 'chưa cài (đã bỏ qua hoặc đã xoá)', 'lasan-static-apps' ) : __( 'chưa cài', 'lasan-static-apps' ) );
							}
							?>
						</td>
					</tr>
				<?php endforeach; ?>
				</tbody>
			</table>
			<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
				<input type="hidden" name="action" value="lsa_sync">
				<?php wp_nonce_field( 'lsa_sync' ); ?>
				<button type="submit" class="lsa-btn lsa-btn--ghost lsa-btn--sm"><?php esc_html_e( 'Cài lại các bản chưa có', 'lasan-static-apps' ); ?></button>
			</form>
		</details>
		<?php
	}

	/** Radio grid of the theme's icons. */
	private static function icon_picker( string $name, string $current, string $id ): void {
		$icons = self::icons();
		if ( ! $icons ) {
			return;
		}
		$current = isset( $icons[ $current ] ) ? $current : (string) array_key_first( $icons );
		?>
		<fieldset class="lsa-field lsa-field--wide lsa-icons">
			<legend><?php esc_html_e( 'Biểu tượng trên thẻ', 'lasan-static-apps' ); ?></legend>
			<div>
				<?php foreach ( $icons as $key => $svg ) : ?>
					<label title="<?php echo esc_attr( $key ); ?>">
						<input type="radio" name="<?php echo esc_attr( $name ); ?>" value="<?php echo esc_attr( $key ); ?>" id="<?php echo esc_attr( 'lsa-icon-' . $id . '-' . $key ); ?>" <?php checked( $key, $current ); ?>>
						<span><?php echo $svg; // phpcs:ignore WordPress.Security.EscapeOutput -- SVG from the theme's own icon set. ?></span>
					</label>
				<?php endforeach; ?>
			</div>
		</fieldset>
		<?php
	}

	private static function action_button( string $action, string $slug, string $version, string $label, string $confirm = '', string $class = 'lsa-btn lsa-btn--ghost lsa-btn--sm' ): void {
		?>
		<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" class="lsa-inline"<?php echo $confirm ? ' data-lsa-confirm="' . esc_attr( $confirm ) . '"' : ''; ?>>
			<input type="hidden" name="action" value="lsa_<?php echo esc_attr( $action ); ?>">
			<input type="hidden" name="slug" value="<?php echo esc_attr( $slug ); ?>">
			<input type="hidden" name="version" value="<?php echo esc_attr( $version ); ?>">
			<?php wp_nonce_field( 'lsa_' . $action . '_' . $slug . '_' . $version ); ?>
			<button type="submit" class="<?php echo esc_attr( $class ); ?>"><?php echo esc_html( $label ); ?></button>
		</form>
		<?php
	}

	/* ---------------------------------------------------------------------
	 * Actions
	 * ------------------------------------------------------------------ */

	public static function handle_upload(): void {
		self::guard( 'lsa_upload' );
		$file = $_FILES['lsa_zip'] ?? null; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput
		if ( ! $file || UPLOAD_ERR_OK !== (int) $file['error'] || ! is_uploaded_file( (string) $file['tmp_name'] ) ) {
			self::back( 'error', __( 'Chưa nhận được file (hoặc file vượt giới hạn tải lên của máy chủ).', 'lasan-static-apps' ) );
		}
		if ( 'zip' !== strtolower( pathinfo( (string) $file['name'], PATHINFO_EXTENSION ) ) ) {
			self::back( 'error', __( 'Chỉ nhận file .zip.', 'lasan-static-apps' ) );
		}
		$update = 'update' === sanitize_key( wp_unslash( $_POST['lsa_mode'] ?? '' ) );
		$target = $update ? Store::sanitize_slug( sanitize_text_field( wp_unslash( $_POST['lsa_target'] ?? '' ) ) ) : '';
		if ( $update && ( '' === $target || ! Store::get( $target ) ) ) {
			self::back( 'error', __( 'Chọn công cụ cần tải bản mới.', 'lasan-static-apps' ) );
		}
		$title = sanitize_text_field( wp_unslash( $_POST['lsa_title'] ?? '' ) );
		if ( ! $update && '' === $title ) {
			self::back( 'error', __( 'Đặt tên cho công cụ mới.', 'lasan-static-apps' ) );
		}
		$slug = $update ? $target : Store::sanitize_slug( sanitize_text_field( wp_unslash( $_POST['lsa_slug'] ?? '' ) ) ?: $title );
		if ( ! $update && Store::get( $slug ) ) {
			/* translators: %s: app slug */
			self::back( 'error', sprintf( __( 'Đường dẫn "%s" đã có công cụ khác dùng. Chọn "Bản mới cho công cụ có sẵn", hoặc đặt đường dẫn khác.', 'lasan-static-apps' ), $slug ) );
		}
		if ( ! $update && get_page_by_path( self::hub_path() . '/' . $slug ) ) {
			/* translators: %s: page path */
			self::back( 'error', sprintf( __( 'Đã có trang /%s/. Đặt đường dẫn khác cho công cụ.', 'lasan-static-apps' ), self::hub_path() . '/' . $slug ) );
		}
		$activate = ! empty( $_POST['lsa_activate'] );
		$result   = Store::install_zip(
			(string) $file['tmp_name'],
			$slug,
			$update ? '' : $title,
			array(
				'version'  => sanitize_text_field( wp_unslash( $_POST['lsa_version'] ?? '' ) ),
				'notes'    => sanitize_textarea_field( wp_unslash( $_POST['lsa_notes'] ?? '' ) ),
				'activate' => $activate,
			)
		);
		if ( is_wp_error( $result ) ) {
			self::back( 'error', $result->get_error_message() );
		}
		$name = (string) ( Store::get( $slug )['title'] ?? $slug );
		if ( $update ) {
			Store::active( $slug ) === $result
				/* translators: 1: tool name, 2: version */
				? self::back( 'success', sprintf( __( '%1$s đã lên phiên bản %2$s.', 'lasan-static-apps' ), $name, $result ), $slug )
				/* translators: 1: tool name, 2: version */
				: self::back( 'success', sprintf( __( 'Đã cài %1$s %2$s nhưng chưa dùng. Mở bản đó để xem thử, rồi bấm "Dùng bản này".', 'lasan-static-apps' ), $name, $result ), $slug, 'versions' );
		}
		Store::set_desc( $slug, sanitize_textarea_field( wp_unslash( $_POST['lsa_desc'] ?? '' ) ) );
		Store::set_icon( $slug, sanitize_key( wp_unslash( $_POST['lsa_icon'] ?? 'compass' ) ) );
		if ( empty( $_POST['lsa_publish'] ) ) {
			/* translators: 1: tool name, 2: version */
			self::back( 'success', sprintf( __( 'Đã cài %1$s (%2$s). Bấm "Đăng lên" khi muốn công cụ hiện trên web.', 'lasan-static-apps' ), $name, $result ), $slug );
		}
		$page = self::create_page( $slug );
		if ( is_wp_error( $page ) ) {
			/* translators: 1: tool name, 2: error */
			self::back( 'error', sprintf( __( 'Đã cài %1$s nhưng chưa tạo được trang: %2$s', 'lasan-static-apps' ), $name, $page->get_error_message() ) );
		}
		self::back( ...array_merge( self::page_message( $page ), array( $slug ) ) );
	}

	public static function handle_activate(): void {
		[ $slug, $version ] = self::target( 'activate' );
		Store::activate( $slug, $version )
			/* translators: 1: app slug, 2: version */
			? self::back( 'success', sprintf( __( '%1$s đang dùng phiên bản %2$s.', 'lasan-static-apps' ), $slug, $version ), $slug, 'versions' )
			: self::back( 'error', __( 'Không đổi được phiên bản.', 'lasan-static-apps' ), $slug, 'versions' );
	}

	public static function handle_delete_version(): void {
		[ $slug, $version ] = self::target( 'delete_version' );
		Store::delete_version( $slug, $version )
			? self::back( 'success', __( 'Đã xoá phiên bản.', 'lasan-static-apps' ), $slug, 'versions' )
			: self::back( 'error', __( 'Không xoá được (không xoá được bản đang dùng).', 'lasan-static-apps' ), $slug, 'versions' );
	}

	public static function handle_delete_app(): void {
		[ $slug ] = self::target( 'delete_app' );
		Store::delete_app( $slug )
			? self::back( 'success', __( 'Đã xoá công cụ.', 'lasan-static-apps' ) )
			: self::back( 'error', __( 'Không xoá được công cụ.', 'lasan-static-apps' ) );
	}

	public static function handle_rename(): void {
		$slug = Store::sanitize_slug( sanitize_text_field( wp_unslash( $_POST['slug'] ?? '' ) ) );
		self::guard( 'lsa_rename_' . $slug );
		Store::rename( $slug, sanitize_text_field( wp_unslash( $_POST['title'] ?? '' ) ) );
		Store::set_desc( $slug, sanitize_textarea_field( wp_unslash( $_POST['desc'] ?? '' ) ) );
		if ( isset( $_POST['icon'] ) ) {
			Store::set_icon( $slug, sanitize_key( wp_unslash( $_POST['icon'] ) ) );
		}
		self::sync_pages( $slug );
		$new = Store::sanitize_slug( sanitize_text_field( wp_unslash( $_POST['new_slug'] ?? '' ) ) );
		if ( '' === $new || $new === $slug ) {
			self::back( 'success', __( 'Đã lưu.', 'lasan-static-apps' ), $slug, 'info' );
		}
		$r = Store::change_slug( $slug, $new );
		is_wp_error( $r )
			? self::back( 'error', $r->get_error_message(), $slug, 'info' )
			/* translators: 1: old slug, 2: new slug */
			: self::back( 'success', sprintf( __( 'Đã đổi mã %1$s → %2$s. Các trang đang dùng đã được cập nhật; mã cũ vẫn chạy.', 'lasan-static-apps' ), $slug, $new ), $new, 'info' );
	}

	/** Route handling and API server (the drawer's "Nâng cao" tab). */
	public static function handle_handling(): void {
		$slug = Store::sanitize_slug( sanitize_text_field( wp_unslash( $_POST['slug'] ?? '' ) ) );
		self::guard( 'lsa_handling_' . $slug );
		if ( ! Store::get( $slug ) ) {
			self::back( 'error', __( 'Không thấy công cụ.', 'lasan-static-apps' ) );
		}
		Store::set_handling( $slug, ! empty( $_POST['routing'] ), esc_url_raw( wp_unslash( $_POST['api'] ?? '' ) ) );
		self::back( 'success', __( 'Đã lưu.', 'lasan-static-apps' ), $slug, 'adv' );
	}

	/** Hub page that lists the tools: /cong-cu/ unless filtered. */
	public static function hub_path(): string {
		return trim( (string) apply_filters( 'lasan_static_apps_hub_path', 'cong-cu' ), '/' );
	}

	public static function handle_create_page(): void {
		$slug = Store::sanitize_slug( sanitize_text_field( wp_unslash( $_POST['slug'] ?? '' ) ) );
		self::guard( 'lsa_create_page_' . $slug );
		$page = self::create_page( $slug );
		is_wp_error( $page ) ? self::back( 'error', $page->get_error_message() ) : self::back( ...array_merge( self::page_message( $page ), array( $slug ) ) );
	}

	/**
	 * A page for the app under the tools hub, using the full-screen app
	 * template, so the tool has an address and shows in the hub's list. An
	 * app the scan flagged as needing a server starts as a draft.
	 *
	 * @return int|\WP_Error Page ID.
	 */
	private static function create_page( string $slug ) {
		$app = Store::get( $slug );
		if ( ! $app ) {
			return new \WP_Error( 'no_app', __( 'Không thấy công cụ.', 'lasan-static-apps' ) );
		}
		$hub = get_page_by_path( self::hub_path() );
		if ( ! $hub ) {
			/* translators: %s: hub path */
			return new \WP_Error( 'no_hub', sprintf( __( 'Không thấy trang /%s/ để đặt trang công cụ vào.', 'lasan-static-apps' ), self::hub_path() ) );
		}
		$warnings = Store::warnings( $slug );
		$title    = (string) $app['title'];
		$desc     = (string) ( $app['desc'] ?? '' );
		$block    = array(
			'name' => 'acf/app-embed',
			'data' => array(
				'app'    => $slug,
				'_app'   => 'field_ae_app',
				'title'  => $title,
				'_title' => 'field_ae_title',
			),
			'mode' => 'preview',
		);
		$id       = wp_insert_post(
			array(
				'post_type'     => 'page',
				'post_status'   => $warnings ? 'draft' : 'publish',
				'post_title'    => $title,
				'post_name'     => $slug,
				'post_parent'   => (int) $hub->ID,
				'post_excerpt'  => $desc,
				'post_content'  => '<!-- wp:acf/app-embed ' . wp_json_encode( $block, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES ) . ' /-->',
				'page_template' => 'page-app.php',
				'menu_order'    => 100,
			),
			true
		);
		if ( is_wp_error( $id ) ) {
			return $id;
		}
		if ( function_exists( 'pll_set_post_language' ) && function_exists( 'pll_get_post_language' ) ) {
			pll_set_post_language( $id, (string) ( pll_get_post_language( (int) $hub->ID ) ?: pll_default_language() ) );
		}
		update_post_meta( $id, self::MADE_META, $slug );
		self::sync_pages( $slug );
		do_action( 'cache_enabler_clear_complete_cache' );
		return (int) $id;
	}

	/** @return array{0:string,1:string} */
	private static function page_message( int $id ): array {
		return 'publish' === get_post_status( $id )
			/* translators: %s: page URL */
			? array( 'success', sprintf( __( 'Xong. Công cụ đã có trang %s và hiện trong danh sách công cụ.', 'lasan-static-apps' ), get_permalink( $id ) ) )
			/* translators: %s: page URL */
			: array( 'error', sprintf( __( 'Đã tạo trang ở dạng NHÁP (%s) vì công cụ cần máy chủ riêng, đăng lên bây giờ khách sẽ gặp lỗi. Xem cảnh báo trên thẻ công cụ.', 'lasan-static-apps' ), get_permalink( $id ) ) );
	}

	/**
	 * Pages made here follow the app's description and icon (their hub card
	 * and Google snippet). Hand-written pages are left alone.
	 */
	private static function sync_pages( string $slug ): void {
		$app = Store::get( $slug );
		if ( ! $app ) {
			return;
		}
		$desc = (string) ( $app['desc'] ?? '' );
		$icon = (string) ( $app['icon'] ?? '' );
		foreach ( self::pages_using( $slug ) as $id ) {
			if ( ! get_post_meta( $id, self::MADE_META, true ) ) {
				continue;
			}
			if ( '' !== $icon ) {
				update_post_meta( $id, self::ICON_META, $icon );
			}
			if ( '' === $desc ) {
				continue;
			}
			if ( get_post_field( 'post_excerpt', $id ) !== $desc ) {
				wp_update_post( array( 'ID' => $id, 'post_excerpt' => $desc ) );
			}
			update_post_meta( $id, '_seopress_titles_desc', $desc );
			update_post_meta( $id, '_lasan_meta_description', $desc );
		}
	}

	/** The app's own page under the hub, if there is one. */
	private static function tool_page( string $slug ): int {
		$page = get_page_by_path( self::hub_path() . '/' . $slug );
		return $page && 'page-app.php' === get_page_template_slug( $page ) ? (int) $page->ID : 0;
	}

	public static function handle_notes(): void {
		[ $slug, $version ] = self::target( 'notes' );
		Store::set_notes( $slug, $version, sanitize_textarea_field( wp_unslash( $_POST['notes'] ?? '' ) ) )
			? self::back( 'success', __( 'Đã lưu ghi chú.', 'lasan-static-apps' ), $slug, 'versions' )
			: self::back( 'error', __( 'Không lưu được ghi chú.', 'lasan-static-apps' ), $slug, 'versions' );
	}

	/** Install bundled versions again, including ones skipped or deleted before. */
	public static function handle_sync(): void {
		self::guard( 'lsa_sync' );
		delete_option( Store::SEEN_OPT );
		$done = Store::sync_bundled();
		$done ? self::back( ...self::sync_message( $done ) ) : self::back( 'success', __( 'Mọi bản trong plugin đã có trên site.', 'lasan-static-apps' ) );
	}

	/** @param array<string, string|\WP_Error> $done */
	private static function sync_message( array $done ): array {
		$ok  = array();
		$bad = array();
		foreach ( $done as $slug => $r ) {
			is_wp_error( $r ) ? $bad[] = $slug . ': ' . $r->get_error_message() : $ok[] = $slug . ' ' . $r;
		}
		/* translators: %s: list of "slug version" */
		$msg = $ok ? sprintf( __( 'Đã cài bản mới từ plugin: %s.', 'lasan-static-apps' ), implode( ', ', $ok ) ) : '';
		/* translators: %s: list of errors */
		$msg .= $bad ? ' ' . sprintf( __( 'Lỗi: %s', 'lasan-static-apps' ), implode( '; ', $bad ) ) : '';
		return array( $bad ? 'error' : 'success', trim( $msg ) );
	}

	/* ---------------------------------------------------------------------
	 * Helpers
	 * ------------------------------------------------------------------ */

	private static function guard( string $nonce_action ): void {
		if ( ! current_user_can( self::CAP ) ) {
			wp_die( esc_html__( 'Bạn không có quyền làm việc này.', 'lasan-static-apps' ), 403 );
		}
		check_admin_referer( $nonce_action );
	}

	/** @return array{0:string,1:string} */
	private static function target( string $action ): array {
		$slug    = Store::sanitize_slug( sanitize_text_field( wp_unslash( $_POST['slug'] ?? '' ) ) );
		$version = (string) preg_replace( '/[^0-9a-z.-]/', '', strtolower( (string) wp_unslash( $_POST['version'] ?? '' ) ) );
		self::guard( 'lsa_' . $action . '_' . $slug . '_' . $version );
		return array( $slug, $version );
	}

	/**
	 * Back to the screen with a notice; $tool reopens that tool's drawer on
	 * $tab, or with no tab marks its row.
	 *
	 * @return never
	 */
	private static function back( string $type, string $message, string $tool = '', string $tab = '' ): void {
		set_transient( 'lsa_notice_' . get_current_user_id(), array( $type, $message ), 60 );
		$url = admin_url( 'admin.php?page=' . self::SLUG );
		if ( '' !== $tool ) {
			$url = add_query_arg( array_filter( array( 'tool' => $tool, 'tab' => $tab ) ), $url );
		}
		if ( ! empty( $_POST['lsa_xhr'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification -- checked by the handler before it gets here
			// The upload screen's script: it goes to the screen itself, so the notice is shown once.
			wp_send_json( array( 'url' => $url ) );
		}
		wp_safe_redirect( $url );
		exit;
	}

	private static function notice(): void {
		$key    = 'lsa_notice_' . get_current_user_id();
		$notice = get_transient( $key );
		if ( ! $notice ) {
			return;
		}
		delete_transient( $key );
		$ok = 'success' === $notice[0];
		printf(
			'<div class="lsa-toast %1$s" role="%2$s" data-lsa-toast>%3$s<p>%4$s</p><button type="button" class="lsa-icon-btn" data-lsa-toast-close title="%5$s">%6$s</button></div>',
			$ok ? 'is-ok' : 'is-error',
			$ok ? 'status' : 'alert',
			self::ui_icon( $ok ? 'check' : 'alert', 18 ), // phpcs:ignore WordPress.Security.EscapeOutput
			make_clickable( esc_html( (string) $notice[1] ) ), // phpcs:ignore WordPress.Security.EscapeOutput
			esc_attr__( 'Đóng', 'lasan-static-apps' ),
			self::ui_icon( 'close', 16 ) // phpcs:ignore WordPress.Security.EscapeOutput
		);
	}

	/** Pages whose content embeds this app (an App Embed block with it selected). */
	private static function pages_using( string $slug ): array {
		global $wpdb;
		$like = '%' . $wpdb->esc_like( '"app":"' . $slug . '"' ) . '%';
		$ids  = $wpdb->get_col( $wpdb->prepare( "SELECT ID FROM {$wpdb->posts} WHERE post_status IN ('publish','draft','pending','private','future') AND post_type IN ('page','post') AND post_content LIKE %s ORDER BY post_title", $like ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
		return array_map( 'intval', $ids );
	}
}
