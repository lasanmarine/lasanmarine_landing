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
		foreach ( array( 'upload', 'activate', 'delete_version', 'delete_app', 'rename', 'notes', 'sync', 'create_page' ) as $action ) {
			add_action( 'admin_post_lsa_' . $action, array( __CLASS__, 'handle_' . $action ) );
		}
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
	 * ------------------------------------------------------------------ */

	public static function render(): void {
		if ( ! current_user_can( self::CAP ) ) {
			return;
		}
		$apps    = Store::all();
		$bundled = Store::bundled();
		$hub     = get_page_by_path( self::hub_path() );
		$hub_url = $hub ? (string) get_permalink( $hub ) : home_url( '/' . self::hub_path() . '/' );
		$action  = esc_url( admin_url( 'admin-post.php' ) );
		?>
		<div class="wrap lsa">
			<header class="lsa-head">
				<div>
					<h1><?php esc_html_e( 'Công cụ web', 'lasan-static-apps' ); ?></h1>
					<p><?php esc_html_e( 'Kéo file .zip bản build vào, đặt tên, bấm Tải lên: công cụ có trang riêng và hiện ngay trong danh sách công cụ của site.', 'lasan-static-apps' ); ?></p>
				</div>
				<a class="lsa-btn lsa-btn--ghost" href="<?php echo esc_url( $hub_url ); ?>" target="_blank" rel="noopener"><?php echo esc_html( '/' . self::hub_path() . '/' ); ?> <span aria-hidden="true">↗</span></a>
			</header>
			<hr class="wp-header-end">
			<?php self::notice(); ?>

			<form id="lsa-upload" class="lsa-up" method="post" action="<?php echo $action; // phpcs:ignore WordPress.Security.EscapeOutput ?>" enctype="multipart/form-data">
				<input type="hidden" name="action" value="lsa_upload">
				<?php wp_nonce_field( 'lsa_upload' ); ?>

				<label class="lsa-drop" for="lsa-zip">
					<input type="file" id="lsa-zip" name="lsa_zip" accept=".zip,application/zip" required>
					<span class="lsa-drop__icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4m0 0-4.5 4.5M12 4l4.5 4.5"/><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg></span>
					<span class="lsa-drop__empty">
						<strong><?php esc_html_e( 'Kéo file .zip bản build vào đây', 'lasan-static-apps' ); ?></strong>
						<span><?php esc_html_e( 'hoặc bấm để chọn file', 'lasan-static-apps' ); ?></span>
					</span>
					<span class="lsa-drop__file" hidden>
						<strong data-lsa-file></strong>
						<span><?php esc_html_e( 'Bấm để đổi file khác', 'lasan-static-apps' ); ?></span>
					</span>
					<small class="lsa-drop__hint">
						<?php
						/* translators: %s: maximum upload size */
						printf( esc_html__( 'Thư mục build (dist/) nén lại, có index.html. Tối đa %s.', 'lasan-static-apps' ), esc_html( size_format( wp_max_upload_size() ) ) );
						?>
					</small>
				</label>

				<div class="lsa-up__body" data-lsa-body>
					<div class="lsa-seg" role="radiogroup" aria-label="<?php esc_attr_e( 'Loại tải lên', 'lasan-static-apps' ); ?>">
						<label><input type="radio" name="lsa_mode" value="new" checked> <span><?php esc_html_e( 'Công cụ mới', 'lasan-static-apps' ); ?></span></label>
						<label<?php echo $apps ? '' : ' hidden'; ?>><input type="radio" name="lsa_mode" value="update"> <span><?php esc_html_e( 'Bản mới cho công cụ có sẵn', 'lasan-static-apps' ); ?></span></label>
					</div>

					<div class="lsa-fields" data-lsa-when="new">
						<label class="lsa-field lsa-field--wide">
							<span><?php esc_html_e( 'Tên công cụ', 'lasan-static-apps' ); ?></span>
							<input type="text" id="lsa-title" name="lsa_title" placeholder="<?php esc_attr_e( 'Mô phỏng ổn định tàu', 'lasan-static-apps' ); ?>" autocomplete="off">
						</label>
						<div class="lsa-path">
							<span><?php echo esc_html( wp_parse_url( home_url(), PHP_URL_HOST ) . '/' . self::hub_path() . '/' ); ?></span><input type="text" id="lsa-slug" name="lsa_slug" pattern="[a-z0-9\-]+" placeholder="mo-phong-on-dinh-tau" aria-label="<?php esc_attr_e( 'Đường dẫn (slug)', 'lasan-static-apps' ); ?>" autocomplete="off"><span>/</span>
						</div>
						<label class="lsa-field lsa-field--wide">
							<span><?php esc_html_e( 'Mô tả ngắn', 'lasan-static-apps' ); ?> <em><?php esc_html_e( 'hiện trên thẻ công cụ và trong kết quả Google', 'lasan-static-apps' ); ?></em></span>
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
								<small><?php esc_html_e( 'Để trống: lấy từ app.json / package.json, nếu không có thì tự tăng.', 'lasan-static-apps' ); ?></small>
							</label>
							<label class="lsa-field lsa-field--wide">
								<span><?php esc_html_e( 'Ghi chú thay đổi', 'lasan-static-apps' ); ?></span>
								<textarea name="lsa_notes" rows="2" placeholder="<?php esc_attr_e( 'Sửa lỗi tính GZ ở góc nghiêng lớn; thêm xuất PDF…', 'lasan-static-apps' ); ?>"></textarea>
							</label>
							<label class="lsa-check"><input type="checkbox" name="lsa_activate" value="1" checked> <?php esc_html_e( 'Dùng ngay bản này trên site', 'lasan-static-apps' ); ?> <em><?php esc_html_e( '(bỏ chọn để cài sẵn, xem thử rồi mới dùng)', 'lasan-static-apps' ); ?></em></label>
						</div>
					</details>

					<div class="lsa-up__foot">
						<label class="lsa-check" data-lsa-when="new"><input type="checkbox" name="lsa_publish" value="1" checked>
							<?php
							/* translators: %s: hub path */
							printf( esc_html__( 'Đăng lên %s ngay', 'lasan-static-apps' ), '<code>/' . esc_html( self::hub_path() ) . '/</code>' );
							?>
						</label>
						<div class="lsa-progress" hidden><i></i><span data-lsa-progress></span></div>
						<button type="submit" class="lsa-btn lsa-btn--primary"><?php esc_html_e( 'Tải lên', 'lasan-static-apps' ); ?></button>
					</div>
				</div>
			</form>

			<h2 class="lsa-h2"><?php esc_html_e( 'Công cụ', 'lasan-static-apps' ); ?> <span><?php echo (int) count( $apps ); ?></span></h2>
			<?php if ( ! $apps ) : ?>
				<p class="lsa-empty"><?php esc_html_e( 'Chưa có công cụ nào. Kéo file .zip đầu tiên vào ô ở trên.', 'lasan-static-apps' ); ?></p>
			<?php endif; ?>
			<div class="lsa-grid">
				<?php foreach ( $apps as $slug => $app ) : ?>
					<?php self::render_app( (string) $slug, $app ); ?>
				<?php endforeach; ?>
			</div>

			<?php if ( $bundled ) : ?>
				<details class="lsa-bundled">
					<summary><?php esc_html_e( 'Gói kèm plugin', 'lasan-static-apps' ); ?> <span><?php echo (int) count( $bundled ); ?></span></summary>
					<p><?php esc_html_e( 'Bản build trong thư mục apps/<slug>/ của plugin (có app.json ghi số phiên bản) đi theo code khi deploy. Bản mới ở đây được cài khi quản trị viên mở trang quản trị; nếu mới hơn bản đang dùng thì được dùng luôn.', 'lasan-static-apps' ); ?></p>
					<table class="lsa-table">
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
					<form method="post" action="<?php echo $action; // phpcs:ignore WordPress.Security.EscapeOutput ?>">
						<input type="hidden" name="action" value="lsa_sync">
						<?php wp_nonce_field( 'lsa_sync' ); ?>
						<button type="submit" class="lsa-btn lsa-btn--ghost lsa-btn--sm"><?php esc_html_e( 'Cài lại các bản chưa có', 'lasan-static-apps' ); ?></button>
					</form>
				</details>
			<?php endif; ?>
		</div>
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

	private static function render_app( string $slug, array $app ): void {
		$url      = Store::url( $slug );
		$used     = self::pages_using( $slug );
		$latest   = Store::latest( $slug );
		$active   = (string) ( $app['active'] ?? '' );
		$versions = Store::versions( $slug );
		$info     = $versions[ $active ] ?? array();
		$icons    = self::icons();
		$icon     = (string) ( $app['icon'] ?? 'compass' );
		$desc     = (string) ( $app['desc'] ?? '' );
		$live     = array_values( array_filter( $used, static fn( $id ) => 'publish' === get_post_status( $id ) ) );
		$tool     = self::tool_page( $slug );
		if ( '' === $desc && $tool ) {
			$desc = (string) get_post_field( 'post_excerpt', $tool ); // written on the page before the app had one
		}
		$open    = $tool && 'publish' === get_post_status( $tool ) ? (string) get_permalink( $tool ) : ( $live ? (string) get_permalink( $live[0] ) : $url );
		$warnings = Store::warnings( $slug );
		$routing  = Store::routing( $slug );
		$api      = Store::api( $slug );
		$routes   = (array) ( $info['routes'] ?? array() );
		$needs    = array(
			'nav' => Store::has_warning( $slug, 'nav' ),
			'api' => Store::has_warning( $slug, 'api' ) || ! empty( $info['prefixes'] ),
		);
		$action   = esc_url( admin_url( 'admin-post.php' ) );
		if ( $live ) {
			$state = array( 'is-live', __( 'Đang hiện trên web', 'lasan-static-apps' ) );
		} elseif ( $used ) {
			$state = array( 'is-draft', __( 'Trang còn nháp', 'lasan-static-apps' ) );
		} else {
			$state = array( 'is-off', __( 'Chưa lên web', 'lasan-static-apps' ) );
		}
		?>
		<article class="lsa-tool" id="<?php echo esc_attr( 'lsa-app-' . $slug ); ?>">
			<div class="lsa-tool__top">
				<span class="lsa-tool__icon" aria-hidden="true"><?php echo $icons[ $icon ] ?? ( $icons ? reset( $icons ) : '' ); // phpcs:ignore WordPress.Security.EscapeOutput ?></span>
				<div class="lsa-tool__name">
					<h3><?php echo esc_html( $app['title'] ); ?></h3>
					<code><?php echo esc_html( $slug ); ?></code>
				</div>
				<span class="lsa-pill <?php echo esc_attr( $state[0] ); ?>"><?php echo esc_html( $state[1] ); ?></span>
			</div>

			<p class="lsa-tool__desc"><?php echo '' !== $desc ? esc_html( $desc ) : '<em>' . esc_html__( 'Chưa có mô tả: thêm trong "Sửa thông tin" để thẻ công cụ và Google có chữ.', 'lasan-static-apps' ) . '</em>'; ?></p>

			<?php if ( $warnings ) : ?>
				<div class="lsa-warn"><strong><?php esc_html_e( 'Bản đang dùng có thể không chạy được trên website:', 'lasan-static-apps' ); ?></strong>
					<ul><?php foreach ( $warnings as $w ) : ?><li><?php echo esc_html( (string) $w ); ?></li><?php endforeach; ?></ul></div>
			<?php endif; ?>

			<?php if ( $routing || '' !== $api ) : ?>
				<p class="lsa-handled">
					<?php
					$parts = array();
					if ( $routing ) {
						/* translators: %s: a few of the app's paths, e.g. /login, /student */
						$parts[] = sprintf( __( 'Đường dẫn riêng của app (%s) chạy được trong website.', 'lasan-static-apps' ), $routes ? implode( ', ', array_map( static fn( $r ) => '/' . $r, array_slice( $routes, 0, 3 ) ) ) . ( count( $routes ) > 3 ? '…' : '' ) : '/' );
					}
					if ( '' !== $api ) {
						/* translators: %s: API server */
						$parts[] = sprintf( __( 'API gửi tới %s.', 'lasan-static-apps' ), $api );
					}
					echo esc_html( implode( ' ', $parts ) );
					?>
				</p>
			<?php endif; ?>

			<dl class="lsa-meta">
				<div><dt><?php esc_html_e( 'Phiên bản', 'lasan-static-apps' ); ?></dt><dd><code><?php echo esc_html( $active ?: '—' ); ?></code><?php echo $latest && $latest !== $active ? ' <span class="lsa-badge">' . esc_html( sprintf( /* translators: %s: version */ __( 'có %s', 'lasan-static-apps' ), $latest ) ) . '</span>' : ''; ?></dd></div>
				<div><dt><?php esc_html_e( 'Cập nhật', 'lasan-static-apps' ); ?></dt><dd><?php echo isset( $info['added'] ) ? esc_html( wp_date( 'd/m/Y', (int) $info['added'] ) ) : '—'; ?></dd></div>
				<div><dt><?php esc_html_e( 'Dung lượng', 'lasan-static-apps' ); ?></dt><dd><?php echo isset( $info['bytes'] ) ? esc_html( size_format( (int) $info['bytes'] ) ) : '—'; ?></dd></div>
				<div><dt><?php esc_html_e( 'Trang', 'lasan-static-apps' ); ?></dt><dd><?php echo (int) count( $used ); ?></dd></div>
			</dl>

			<div class="lsa-tool__actions">
				<?php if ( $open ) : ?>
					<a class="lsa-btn lsa-btn--ghost lsa-btn--sm" href="<?php echo esc_url( $open ); ?>" target="_blank" rel="noopener"><?php esc_html_e( 'Mở', 'lasan-static-apps' ); ?> <span aria-hidden="true">↗</span></a>
				<?php endif; ?>
				<button type="button" class="lsa-btn lsa-btn--ghost lsa-btn--sm" data-lsa-update="<?php echo esc_attr( $slug ); ?>"><?php esc_html_e( 'Tải bản mới', 'lasan-static-apps' ); ?></button>
				<?php if ( ! $used ) : ?>
					<form method="post" action="<?php echo $action; // phpcs:ignore WordPress.Security.EscapeOutput ?>">
						<input type="hidden" name="action" value="lsa_create_page">
						<input type="hidden" name="slug" value="<?php echo esc_attr( $slug ); ?>">
						<?php wp_nonce_field( 'lsa_create_page_' . $slug ); ?>
						<button type="submit" class="lsa-btn lsa-btn--primary lsa-btn--sm">
							<?php
							/* translators: %s: hub path */
							echo esc_html( sprintf( __( 'Đăng lên %s', 'lasan-static-apps' ), '/' . self::hub_path() . '/' ) );
							?>
						</button>
					</form>
				<?php endif; ?>
			</div>

			<details class="lsa-more">
				<summary><?php esc_html_e( 'Sửa thông tin', 'lasan-static-apps' ); ?></summary>
				<form method="post" action="<?php echo $action; // phpcs:ignore WordPress.Security.EscapeOutput ?>" class="lsa-rename" data-lsa-slug="<?php echo esc_attr( $slug ); ?>">
					<input type="hidden" name="action" value="lsa_rename">
					<input type="hidden" name="slug" value="<?php echo esc_attr( $slug ); ?>">
					<?php wp_nonce_field( 'lsa_rename_' . $slug ); ?>
					<div class="lsa-fields">
						<label class="lsa-field lsa-field--wide"><span><?php esc_html_e( 'Tên', 'lasan-static-apps' ); ?></span>
							<input type="text" name="title" value="<?php echo esc_attr( $app['title'] ); ?>"></label>
						<label class="lsa-field lsa-field--wide"><span><?php esc_html_e( 'Mô tả ngắn', 'lasan-static-apps' ); ?></span>
							<textarea name="desc" rows="2" maxlength="300"><?php echo esc_textarea( $desc ); ?></textarea></label>
						<?php self::icon_picker( 'icon', $icon, $slug ); ?>
						<label class="lsa-field"><span><?php esc_html_e( 'Mã (slug)', 'lasan-static-apps' ); ?></span>
							<input type="text" name="new_slug" value="<?php echo esc_attr( $slug ); ?>" class="code" pattern="[a-z0-9\-]+" required></label>
						<label class="lsa-check lsa-opt">
							<input type="checkbox" name="routing" value="1" <?php checked( $routing ); ?>>
							<span><strong><?php esc_html_e( 'App có đường dẫn riêng', 'lasan-static-apps' ); ?></strong>
								<?php
								echo esc_html(
									$needs['nav'] || $routes
										/* translators: %s: the app's paths */
										? sprintf( __( '(%s…). Cho app chạy trong khung như ở gốc tên miền, chuyển trang trong app thay vì ra trang 404.', 'lasan-static-apps' ), implode( ', ', array_map( static fn( $r ) => '/' . $r, array_slice( $routes ?: array( 'login' ), 0, 3 ) ) ) )
										: __( '(/login, /dashboard…). Bật khi app dùng React Router, Vue Router… theo đường dẫn mà mở ra bị trống hoặc lỗi 404.', 'lasan-static-apps' )
								);
								?>
							</span>
						</label>
						<?php if ( $needs['api'] || '' !== $api ) : ?>
							<label class="lsa-field lsa-field--wide"><span><?php esc_html_e( 'Máy chủ API', 'lasan-static-apps' ); ?> <em>
								<?php
								/* translators: %s: API path prefixes, e.g. /api */
								echo esc_html( sprintf( __( 'app gọi %s; điền địa chỉ máy chủ đang chạy API đó (máy chủ phải cho phép lasanmarine.com gọi, CORS)', 'lasan-static-apps' ), implode( ', ', (array) ( $info['prefixes'] ?? array() ) ?: array( '/api' ) ) ) );
								?>
							</em></span>
								<input type="url" name="api" value="<?php echo esc_attr( $api ); ?>" placeholder="https://api.example.com"></label>
						<?php else : ?>
							<input type="hidden" name="api" value="">
						<?php endif; ?>
					</div>
					<div class="lsa-row">
						<button type="submit" class="lsa-btn lsa-btn--primary lsa-btn--sm"><?php esc_html_e( 'Lưu', 'lasan-static-apps' ); ?></button>
						<?php if ( $tool ) : ?>
							<a href="<?php echo esc_url( (string) get_edit_post_link( $tool ) ); ?>"><?php esc_html_e( 'Sửa trang công cụ', 'lasan-static-apps' ); ?></a>
						<?php endif; ?>
					</div>
				</form>
				<?php if ( $used ) : ?>
					<p class="lsa-used"><?php esc_html_e( 'Trang dùng công cụ:', 'lasan-static-apps' ); ?>
						<?php foreach ( $used as $i => $post ) : ?>
							<?php echo $i ? ' · ' : ' '; ?><a href="<?php echo esc_url( (string) get_edit_post_link( $post ) ); ?>"><?php echo esc_html( get_the_title( $post ) ); ?></a><?php
							if ( 'publish' !== get_post_status( $post ) ) :
								?> <span class="lsa-badge"><?php echo esc_html( (string) get_post_status_object( (string) get_post_status( $post ) )->label ); ?></span><?php
							endif;
							?>
						<?php endforeach; ?>
					</p>
				<?php endif; ?>
				<?php
				$confirm = $used
					/* translators: %d: number of pages */
					? sprintf( __( 'Công cụ này đang được %d trang dùng; các trang đó sẽ không còn hiển thị công cụ. Xoá công cụ và mọi phiên bản?', 'lasan-static-apps' ), count( $used ) )
					: __( 'Xoá công cụ và mọi phiên bản?', 'lasan-static-apps' );
				self::action_button( 'delete_app', $slug, '', __( 'Xoá công cụ', 'lasan-static-apps' ), $confirm, 'lsa-link-delete' );
				?>
			</details>

			<details class="lsa-more">
				<summary><?php esc_html_e( 'Phiên bản', 'lasan-static-apps' ); ?> <span><?php echo (int) count( $versions ); ?></span></summary>
				<ol class="lsa-versions">
					<?php foreach ( $versions as $version => $v ) : ?>
						<?php
						$version = (string) $version;
						$current = $active === $version;
						?>
						<li class="<?php echo $current ? 'is-current' : ''; ?>">
							<div class="lsa-versions__head">
								<a href="<?php echo esc_url( Store::url( $slug, $version ) ); ?>" target="_blank" rel="noopener"><code><?php echo esc_html( $version ); ?></code></a>
								<?php if ( $current ) : ?><span class="lsa-badge is-active"><?php esc_html_e( 'đang dùng', 'lasan-static-apps' ); ?></span><?php endif; ?>
								<span class="lsa-versions__info"><?php echo esc_html( wp_date( 'd/m/Y H:i', (int) $v['added'] ) . ' · ' . size_format( (int) $v['bytes'] ) . ' · ' . (int) $v['files'] . ' file' ); ?></span>
								<?php if ( ! $current ) : ?>
									<span class="lsa-versions__act">
										<?php self::action_button( 'activate', $slug, $version, __( 'Dùng bản này', 'lasan-static-apps' ) ); ?>
										<?php self::action_button( 'delete_version', $slug, $version, __( 'Xoá', 'lasan-static-apps' ), __( 'Xoá phiên bản này?', 'lasan-static-apps' ), 'lsa-link-delete' ); ?>
									</span>
								<?php endif; ?>
							</div>
							<details class="lsa-notes">
								<summary><?php echo '' !== (string) ( $v['notes'] ?? '' ) ? esc_html( (string) $v['notes'] ) : '<em>' . esc_html__( 'Thêm ghi chú…', 'lasan-static-apps' ) . '</em>'; ?></summary>
								<form method="post" action="<?php echo $action; // phpcs:ignore WordPress.Security.EscapeOutput ?>">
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
			</details>
		</article>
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
				? self::back( 'success', sprintf( __( '%1$s đã lên phiên bản %2$s.', 'lasan-static-apps' ), $name, $result ) )
				/* translators: 1: tool name, 2: version */
				: self::back( 'success', sprintf( __( 'Đã cài %1$s %2$s nhưng chưa dùng. Mở bản đó trong "Phiên bản" để xem thử, rồi bấm "Dùng bản này".', 'lasan-static-apps' ), $name, $result ) );
		}
		Store::set_desc( $slug, sanitize_textarea_field( wp_unslash( $_POST['lsa_desc'] ?? '' ) ) );
		Store::set_icon( $slug, sanitize_key( wp_unslash( $_POST['lsa_icon'] ?? 'compass' ) ) );
		if ( empty( $_POST['lsa_publish'] ) ) {
			/* translators: 1: tool name, 2: version */
			self::back( 'success', sprintf( __( 'Đã cài %1$s (%2$s). Bấm "Đăng lên" trên thẻ khi muốn công cụ hiện trên web.', 'lasan-static-apps' ), $name, $result ) );
		}
		$page = self::create_page( $slug );
		if ( is_wp_error( $page ) ) {
			/* translators: 1: tool name, 2: error */
			self::back( 'error', sprintf( __( 'Đã cài %1$s nhưng chưa tạo được trang: %2$s', 'lasan-static-apps' ), $name, $page->get_error_message() ) );
		}
		self::back( ...self::page_message( $page ) );
	}

	public static function handle_activate(): void {
		[ $slug, $version ] = self::target( 'activate' );
		Store::activate( $slug, $version )
			/* translators: 1: app slug, 2: version */
			? self::back( 'success', sprintf( __( '%1$s đang dùng phiên bản %2$s.', 'lasan-static-apps' ), $slug, $version ) )
			: self::back( 'error', __( 'Không đổi được phiên bản.', 'lasan-static-apps' ) );
	}

	public static function handle_delete_version(): void {
		[ $slug, $version ] = self::target( 'delete_version' );
		Store::delete_version( $slug, $version )
			? self::back( 'success', __( 'Đã xoá phiên bản.', 'lasan-static-apps' ) )
			: self::back( 'error', __( 'Không xoá được (không xoá được bản đang dùng).', 'lasan-static-apps' ) );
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
		Store::set_handling( $slug, ! empty( $_POST['routing'] ), esc_url_raw( wp_unslash( $_POST['api'] ?? '' ) ) );
		self::sync_pages( $slug );
		$new = Store::sanitize_slug( sanitize_text_field( wp_unslash( $_POST['new_slug'] ?? '' ) ) );
		if ( '' === $new || $new === $slug ) {
			self::back( 'success', __( 'Đã lưu.', 'lasan-static-apps' ) );
		}
		$r = Store::change_slug( $slug, $new );
		is_wp_error( $r )
			? self::back( 'error', $r->get_error_message() )
			/* translators: 1: old slug, 2: new slug */
			: self::back( 'success', sprintf( __( 'Đã đổi mã %1$s → %2$s. Các trang đang dùng đã được cập nhật; mã cũ vẫn chạy.', 'lasan-static-apps' ), $slug, $new ) );
	}

	/** Hub page that lists the tools: /cong-cu/ unless filtered. */
	public static function hub_path(): string {
		return trim( (string) apply_filters( 'lasan_static_apps_hub_path', 'cong-cu' ), '/' );
	}

	public static function handle_create_page(): void {
		$slug = Store::sanitize_slug( sanitize_text_field( wp_unslash( $_POST['slug'] ?? '' ) ) );
		self::guard( 'lsa_create_page_' . $slug );
		$page = self::create_page( $slug );
		is_wp_error( $page ) ? self::back( 'error', $page->get_error_message() ) : self::back( ...self::page_message( $page ) );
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
			? self::back( 'success', __( 'Đã lưu ghi chú.', 'lasan-static-apps' ) )
			: self::back( 'error', __( 'Không lưu được ghi chú.', 'lasan-static-apps' ) );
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

	/** @return never */
	private static function back( string $type, string $message ): void {
		set_transient( 'lsa_notice_' . get_current_user_id(), array( $type, $message ), 60 );
		$url = admin_url( 'admin.php?page=' . self::SLUG );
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
		printf( '<div class="notice notice-%s is-dismissible lsa-notice"><p>%s</p></div>', esc_attr( 'success' === $notice[0] ? 'success' : 'error' ), make_clickable( esc_html( (string) $notice[1] ) ) ); // phpcs:ignore WordPress.Security.EscapeOutput
	}

	/** Pages whose content embeds this app (an App Embed block with it selected). */
	private static function pages_using( string $slug ): array {
		global $wpdb;
		$like = '%' . $wpdb->esc_like( '"app":"' . $slug . '"' ) . '%';
		$ids  = $wpdb->get_col( $wpdb->prepare( "SELECT ID FROM {$wpdb->posts} WHERE post_status IN ('publish','draft','pending','private','future') AND post_type IN ('page','post') AND post_content LIKE %s ORDER BY post_title", $like ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
		return array_map( 'intval', $ids );
	}
}
