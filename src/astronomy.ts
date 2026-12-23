/**
 * Equinox and solstice times, from Jean Meeus, "Astronomical Algorithms",
 * 2nd ed., chapter 27. Accurate to about a minute for recent years, and valid
 * for the years 1000 to 3000.
 */

/** 0 = March equinox, 1 = June solstice, 2 = September equinox, 3 = December solstice. */
export type SeasonIndex = 0 | 1 | 2 | 3;

/** Table 27.B: polynomial coefficients for the mean time of each event. */
const MEAN_EVENT = [
	[2451623.80984, 365242.37404, 0.05169, -0.00411, -0.00057],
	[2451716.56767, 365241.62603, 0.00325, 0.00888, -0.0003],
	[2451810.21715, 365242.01767, -0.11575, 0.00337, 0.00078],
	[2451900.05952, 365242.74049, -0.06223, -0.00823, 0.00032],
] as const;

/** Table 27.C: periodic terms [A, B, C]. */
const PERIODIC_TERMS = [
	[485, 324.96, 1934.136],
	[203, 337.23, 32964.467],
	[199, 342.08, 20.186],
	[182, 27.85, 445267.112],
	[156, 73.14, 45036.886],
	[136, 171.52, 22518.443],
	[77, 222.54, 65928.934],
	[74, 296.72, 3034.906],
	[70, 243.58, 9037.513],
	[58, 119.81, 33718.147],
	[52, 297.17, 150.678],
	[50, 21.02, 2281.226],
	[45, 247.54, 29929.562],
	[44, 325.15, 31555.956],
	[29, 60.93, 4443.417],
	[18, 155.12, 67555.328],
	[17, 288.79, 4562.452],
	[16, 198.04, 62894.029],
	[14, 199.76, 31436.921],
	[12, 95.39, 14577.848],
	[12, 287.11, 31931.756],
	[12, 320.81, 34777.259],
	[9, 227.73, 1222.114],
	[8, 15.45, 16859.074],
] as const;

const UNIX_EPOCH_JD = 2440587.5;
const MS_PER_DAY = 86_400_000;

function cosDegrees(degrees: number): number {
	return Math.cos((degrees * Math.PI) / 180);
}

/** Approximate difference between dynamical time and UTC, in seconds. */
function deltaT(year: number): number {
	if (year >= 1986 && year <= 2050) {
		const t = year - 2000;
		return 62.92 + 0.32217 * t + 0.005589 * t * t;
	}
	return -20 + 32 * ((year - 1820) / 100) ** 2;
}

/** The moment an equinox or solstice happens, as UTC milliseconds. */
export function equinoxOrSolstice(year: number, index: SeasonIndex): number {
	const y = (year - 2000) / 1000;
	const [a, b, c, d, e] = MEAN_EVENT[index];
	const mean = a + y * (b + y * (c + y * (d + y * e)));

	const t = (mean - 2451545) / 36525;
	const w = 35999.373 * t - 2.47;
	const lambda = 1 + 0.0334 * cosDegrees(w) + 0.0007 * cosDegrees(2 * w);
	const sum = PERIODIC_TERMS.reduce(
		(total, [amp, phase, rate]) => total + amp * cosDegrees(phase + rate * t),
		0,
	);

	const julianDay = mean + (0.00001 * sum) / lambda;
	return (julianDay - UNIX_EPOCH_JD) * MS_PER_DAY - deltaT(year) * 1000;
}
