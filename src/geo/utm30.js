const A = 6378137;
const F = 1 / 298.257222101;
const E2 = F * (2 - F);
const EP2 = E2 / (1 - E2);
const K0 = 0.9996;
const LON0 = -3 * Math.PI / 180;
const FALSE_EASTING = 500000;

function finite(value, name) {
  if (!Number.isFinite(value)) throw new TypeError(name + ' debe ser finito');
  return value;
}

/** Convierte ETRS89 geográfico a ETRS89 / UTM zona 30N (EPSG:25830). */
export function geographicToUtm30(longitudeDegrees, latitudeDegrees) {
  const lon = finite(longitudeDegrees, 'Longitud') * Math.PI / 180;
  const lat = finite(latitudeDegrees, 'Latitud') * Math.PI / 180;
  if (latitudeDegrees < 0 || latitudeDegrees > 84) throw new RangeError('Latitud fuera de UTM hemisferio norte');
  if (longitudeDegrees < -6 || longitudeDegrees < -6 || longitudeDegrees >= 0) {
    throw new RangeError('La longitud está fuera de la zona UTM 30N');
  }

  const sin = Math.sin(lat), cos = Math.cos(lat), tan = Math.tan(lat);
  const n = A / Math.sqrt(1 - E2 * sin * sin);
  const t = tan * tan;
  const c = EP2 * cos * cos;
  const aa = cos * (lon - LON0);
  const e4 = E2 * E2, e6 = e4 * E2;
  const m = A * (
    (1 - E2/4 - 3*e4/64 - 5*e6/256) * lat
    - (3*E2/8 + 3*e4/32 + 45*e6/1024) * Math.sin(2*lat)
    + (15*e4/256 + 45*e6/1024) * Math.sin(4*lat)
    - (35*e6/3072) * Math.sin(6*lat)
  );
  const easting = FALSE_EASTING + K0 * n * (
    aa + (1-t+c)*aa**3/6
    + (5-18*t+t*t+72*c-58*EP2)*aa**5/120
  );
  const northing = K0 * (
    m + n*tan * (
      aa*aa/2
      + (5-t+9*c+4*c*c)*aa**4/24
      + (61-58*t+t*t+600*c-330*EP2)*aa**6/720
    )
  );
  return Object.freeze({ easting, northing, zone: 30, hemisphere: 'N', epsg: 25830 });
}

/** Convierte ETRS89 / UTM zona 30N (EPSG:25830) a grados geográficos. */
export function utm30ToGeographic(easting, northing) {
  const x = finite(easting, 'Este') - FALSE_EASTING;
  const y = finite(northing, 'Norte');
  if (easting < 100000 || easting > 900000 || northing < 0 || northing > 9400000) {
    throw new RangeError('Coordenadas fuera de UTM 30N');
  }
  const e4 = E2 * E2, e6 = e4 * E2;
  const m = y / K0;
  const mu = m / (A * (1 - E2/4 - 3*e4/64 - 5*e6/256));
  const e1 = (1 - Math.sqrt(1-E2)) / (1 + Math.sqrt(1-E2));
  const j1 = 3*e1/2 - 27*e1**3/32;
  const j2 = 21*e1**2/16 - 55*e1**4/32;
  const j3 = 151*e1**3/96;
  const j4 = 1097*e1**4/512;
  const phi1 = mu + j1*Math.sin(2*mu) + j2*Math.sin(4*mu)
    + j3*Math.sin(6*mu) + j4*Math.sin(8*mu);
  const sin = Math.sin(phi1), cos = Math.cos(phi1), tan = Math.tan(phi1);
  const n1 = A / Math.sqrt(1-E2*sin*sin);
  const t1 = tan*tan;
  const c1 = EP2*cos*cos;
  const r1 = A*(1-E2) / Math.pow(1-E2*sin*sin, 1.5);
  const d = x / (n1*K0);
  const lat = phi1 - (n1*tan/r1) * (
    d*d/2
    - (5+3*t1+10*c1-4*c1*c1-9*EP2)*d**4/24
    + (61+90*t1+298*c1+45*t1*t1-252*EP2-3*c1*c1)*d**6/720
  );
  const lon = LON0 + (
    d - (1+2*t1+c1)*d**3/6
    + (5-2*c1+28*t1-3*c1*c1+8*EP2+24*t1*t1)*d**5/120
  ) / cos;
  return Object.freeze({ longitudeDegrees: lon*180/Math.PI, latitudeDegrees: lat*180/Math.PI });
}
