<?php
/**
 * Shaft Diameter — indicative minimum propeller shaft diameter, by power, speed
 * and a K3 factor picked by vessel length, by material or typed in (formula in fe/src/lib/shaft.js). Rendered by the Svelte
 * island in assets/island.svelte; this builds its props.
 *
 * @package Starter_Flexible
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Starter_Flexible_Block_Shaft_Diameter extends Starter_Flexible_Abstract_Block {
	protected function defaults(): array {
		return array( 'custom_class' => '' );
	}

	protected function base_class(): string {
		// Shares the Power Converter's shell (`pc`); `sd` carries what is its own.
		return 'pc sd';
	}

	protected function prepare( array $data ): array {
		// `factor` normalises each choice back to the formula's own units — kW
		// for the power input, rpm for the speed input.
		$rpm_units = array(
			array( 'id' => 'rpm', 'label' => 'rpm', 'factor' => 1.0, 'is_default' => true ),
			array( 'id' => 'rps', 'label' => 'rps', 'factor' => 60.0, 'is_default' => false ),
		);

		$data['props'] = array(
			'moduleClass' => '',
			'ids'         => array(
				'power' => wp_unique_id( 'shaft-power-' ),
				'rpm'   => wp_unique_id( 'shaft-rpm-' ),
				'ratio' => wp_unique_id( 'shaft-ratio-' ),
			),
			'combos'      => array(
				array(
					'key'       => 'power',
					'label'     => __( 'Công suất máy chính', 'starter-flexible' ),
					'value'     => 750,
					'unitLabel' => __( 'Đơn vị công suất', 'starter-flexible' ),
					'units'     => array_values( starter_flexible_power_units() ),
				),
				array(
					'key'       => 'rpm',
					'label'     => __( 'Số vòng quay', 'starter-flexible' ),
					'value'     => 1800,
					'unitLabel' => __( 'Đơn vị vòng quay', 'starter-flexible' ),
					'units'     => $rpm_units,
				),
			),
			'materials'   => starter_flexible_shaft_k3_table(),
			'labels'      => array(
				'ratio'    => __( 'Tỉ số truyền', 'starter-flexible' ),
				'k3'         => __( 'Hệ số K3', 'starter-flexible' ),
				'byLength'   => __( 'Theo chiều dài tàu', 'starter-flexible' ),
				'byMaterial' => __( 'Theo vật liệu trục (QCVN 91:2025/BNNMT, Bảng 6/4)', 'starter-flexible' ),
				'custom'     => __( 'Hệ số tự nhập', 'starter-flexible' ),
				'add'        => __( 'Thêm hệ số K3', 'starter-flexible' ),
				'remove'     => __( 'Xoá hệ số tự nhập', 'starter-flexible' ),
				'yield'      => __( 'Chảy', 'starter-flexible' ),
				'tensile'    => __( 'Bền', 'starter-flexible' ),
				'from15'   => 'L ≥ 15 m',
				'under15'  => 'L < 15 m',
				'propRpm'  => __( 'Vòng quay chân vịt', 'starter-flexible' ),
				'result'   => __( 'Đường kính trục tối thiểu', 'starter-flexible' ),
				'results'  => __( 'Kết quả tính toán', 'starter-flexible' ),
				'reset'    => __( 'Đặt lại', 'starter-flexible' ),
				'copy'     => __( 'Sao chép kết quả', 'starter-flexible' ),
				'error'    => __( 'Nhập công suất, vòng quay và tỷ số truyền lớn hơn 0.', 'starter-flexible' ),
			),
			'icons'       => starter_flexible_island_icons(
				array(
					'arrow' => array( 'arrow', 17 ),
					'plus'  => array( 'plus', 16 ),
					'close' => array( 'close', 16 ),
					'copy'  => array( 'copy', 20, 'pc__copy-icon' ),
					'check' => array( 'check', 20, 'pc__copy-icon pc__copy-icon--done' ),
				)
			),
		);

		return $data;
	}
}

function starter_flexible_block_data_shaft_diameter( array $block ) {
	$data                       = ( new Starter_Flexible_Block_Shaft_Diameter( $block ) )->data();
	$data->props['moduleClass'] = $data->module_class;
	return $data;
}
