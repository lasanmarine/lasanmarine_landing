// Propeller shaft. Shared by the Shaft Diameter tool and the Design Brief so
// they never differ.
//   n = n_e / i          propeller rpm from engine rpm over the gearbox ratio
//   D = k3 · ∛(P / n)    minimum diameter in mm, P in kW, to 0.01 mm
// k3 is 100 for a vessel under 15 m (QCVN 92:2025/BNNMT); from 15 m it follows
// the shaft's material (QCVN 91:2025/BNNMT, Table 6/4), listed in PHP by
// starter_flexible_shaft_k3_table().
import { round } from './format';

export const K3_UNDER_15M = 100;

/** The company's usual k3 from 15 m, where no material is given: that of 316 stainless. */
export const K3_FROM_15M = 98.8;

/** k3 for a vessel's length in metres and its shaft material's k3; null while either is missing. */
export function k3For(length, materialK3) {
	if (!(length > 0)) return null;
	return length < 15 ? K3_UNDER_15M : (materialK3 ?? null);
}

export function propellerRpm(engineRpm, ratio) {
	return engineRpm > 0 && ratio > 0 ? engineRpm / ratio : null;
}

/** Pass the propeller rpm unrounded: only the diameter itself is rounded. */
export function shaftDiameter(powerKw, propRpm, k3) {
	return powerKw > 0 && propRpm > 0 && k3 > 0 ? round(k3 * Math.cbrt(powerKw / propRpm), 2) : null;
}
