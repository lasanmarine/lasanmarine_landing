<?php
/**
 * SE Grid — cards: a mono tag, a title, a few lines, points and a link.
 *
 * @package Starter_Flexible
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Starter_Flexible_Block_Se_Grid extends Starter_Flexible_Abstract_Block {
	protected function defaults(): array {
		return array( 'label' => '', 'heading' => '', 'intro' => '', 'columns' => '3', 'layout' => 'grid', 'items' => array(), 'custom_class' => '' );
	}

	protected function base_class(): string {
		return 'se-sec se-grid';
	}

	protected function prepare( array $data ): array {
		$items = array();
		foreach ( (array) $data['items'] as $item ) {
			$title = trim( (string) ( $item['title'] ?? '' ) );
			if ( '' === $title ) {
				continue;
			}
			$items[] = array(
				'tag'       => trim( (string) ( $item['tag'] ?? '' ) ),
				'icon'      => trim( (string) ( $item['icon'] ?? '' ) ),
				'title'     => $title,
				'desc'      => trim( (string) ( $item['desc'] ?? '' ) ),
				'points'    => starter_flexible_se_lines( $item['points'] ?? '' ),
				'link_html' => starter_flexible_se_button( $item['link'] ?? array(), 'link' ),
			);
		}
		$data['items']         = $items;
		$data['columns']       = '2' === (string) $data['columns'] ? 2 : 3;
		$data['layout']        = 'stack' === $data['layout'] ? 'stack' : 'grid';
		$data['should_render'] = ! empty( $items );
		return $data;
	}
}

function starter_flexible_block_data_se_grid( array $block ) {
	return ( new Starter_Flexible_Block_Se_Grid( $block ) )->data();
}
