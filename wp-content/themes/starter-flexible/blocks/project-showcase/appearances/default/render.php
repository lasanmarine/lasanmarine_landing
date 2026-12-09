<?php
/**
 * Project Showcase — default appearance.
 *
 * The projects as a stack of cards that pile up as the page scrolls.
 *
 * @var object $data
 * @var bool   $is_preview
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( empty( $data->should_render ) ) {
	if ( $is_preview ) {
		printf( '<div class="module-placeholder">%s</div>', esc_html__( 'Tích chọn dự án cho Showcase ở thanh bên.', 'starter-flexible' ) );
	}
	return;
}


?>
<section class="<?php echo esc_attr( $data->module_class ); ?>" data-reveal<?php if ( $data->anchor ) : ?> id="<?php echo esc_attr( $data->anchor ); ?>"<?php endif; ?>>
	<?php
	/*
	 * Heading on the left, the projects as a vertical stack on the right: each
	 * card sticks under the header a little lower than the one before, so as
	 * the page scrolls the next card slides up over the last and the earlier
	 * ones recede (style.scss). Each card carries only what tells projects
	 * apart — use, hull, the three headline numbers; the full sheet is one
	 * click away.
	 */
	$ps_en    = function_exists( 'pll_current_language' ) && 'en' === pll_current_language( 'slug' );
	$ps_count = count( $data->items );
	// Each card is the timeline that makes the card before it recede.
	$ps_scope = implode( ', ', array_map( static fn( $n ) => '--ps-' . $n, range( 1, max( 1, $ps_count ) ) ) );
	?>
	<div class="container ps ps--stack">
		<?php if ( $data->has_head ) : ?>
			<div class="ps__aside">
				<?php if ( '' !== $data->heading ) : ?>
					<h2 class="h3 ps__heading"><?php echo esc_html( $data->heading ); ?></h2>
				<?php endif; ?>
				<?php if ( '' !== $data->intro ) : ?>
					<p class="copy ps__intro"><?php echo esc_html( $data->intro ); ?></p>
				<?php endif; ?>
				<?php if ( '' !== $data->view_all_url ) : ?>
					<a class="btn btn--secondary ps__all" href="<?php echo esc_url( $data->view_all_url ); ?>">
						<?php echo esc_html( '' !== $data->view_all_label ? $data->view_all_label : __( 'Xem tất cả dự án', 'starter-flexible' ) ); ?>
						<?php echo starter_flexible_icon_swap( 'arrow', 18 ); // phpcs:ignore ?>
					</a>
				<?php endif; ?>
			</div>
		<?php endif; ?>

		<ol class="ps__stack" style="<?php echo esc_attr( 'timeline-scope: ' . $ps_scope . '; --ps-n: ' . $ps_count ); ?>">
			<?php foreach ( $data->items as $i => $item ) : ?>
				<?php
				$ps_tag   = '' !== (string) $item['url'] ? 'a' : 'div';
				$ps_kind  = implode( ' · ', array_filter( array( $item['uses_str'], $item['materials_str'] ) ) );
				$ps_foot  = implode( ' · ', array_filter( array( $item['location'], $item['year'] ) ) );
				$ps_stats = array_filter(
					array(
						$ps_en ? 'L×B×D' : 'Kích thước' => $item['dims'],
						$ps_en ? 'Tonnage' : 'Trọng tải' => $item['tonnage'],
						$ps_en ? 'Power' : 'Công suất' => $item['power'],
					),
					static fn( $v ): bool => '' !== trim( (string) $v )
				);
				$ps_style = '--i: ' . $i . '; view-timeline: --ps-' . ( $i + 1 ) . ' block;';
				if ( $i + 1 < $ps_count ) {
					$ps_style .= ' --ps-next: --ps-' . ( $i + 2 ) . ';';
				}
				?>
				<li class="ps__item<?php echo $i + 1 < $ps_count ? ' ps__item--covered' : ''; ?>" style="<?php echo esc_attr( $ps_style ); ?>">
					<<?php echo $ps_tag; // phpcs:ignore ?> class="ps__card"<?php echo 'a' === $ps_tag ? ' href="' . esc_url( (string) $item['url'] ) . '"' : ''; ?><?php echo $i + 1 < $ps_count ? ' style="' . esc_attr( 'animation-timeline: --ps-' . ( $i + 2 ) ) . '"' : ''; ?>>
						<span class="ps__media">
							<?php
							get_template_part(
								'template-parts/components/frame',
								null,
								array(
									'ratio'       => 'ratio-4-3',
									'class'       => 'frame--zoom',
									'src'         => $item['image_url'],
									'alt'         => $item['name'],
									'placeholder' => $item['placeholder'],
									'sizes'       => '(max-width: 1023px) 92vw, 460px',
								)
							);
							?>
						</span>
						<span class="ps__body">
							<span class="ps__index" aria-hidden="true"><?php echo esc_html( sprintf( '%02d / %02d', $i + 1, $ps_count ) ); ?></span>
							<?php if ( '' !== $ps_kind ) : ?>
								<span class="ps__kind"><?php echo esc_html( $ps_kind ); ?></span>
							<?php endif; ?>
							<span class="ps__name"><?php echo esc_html( $item['name'] ); ?></span>
							<?php if ( $ps_stats ) : ?>
								<span class="ps__stats">
									<?php foreach ( $ps_stats as $label => $value ) : ?>
										<span class="ps__stat"><b><?php echo esc_html( $value ); ?></b><small><?php echo esc_html( $label ); ?></small></span>
									<?php endforeach; ?>
								</span>
							<?php endif; ?>
							<span class="ps__foot">
								<span><?php echo esc_html( $ps_foot ); ?></span>
								<?php if ( 'a' === $ps_tag ) : ?>
									<span class="ps__more"><?php echo esc_html( $ps_en ? 'View project' : 'Xem dự án' ); ?><?php echo starter_flexible_icon_swap( 'arrow', 16 ); // phpcs:ignore ?></span>
								<?php endif; ?>
							</span>
						</span>
					</<?php echo $ps_tag; // phpcs:ignore ?>>
				</li>
			<?php endforeach; ?>
		</ol>
	</div>
</section>
