// Thousand Hills circuit. [x, height, z] in metres, for track() in race.js
// Checked: 1752 m long, tightest bend about 25 m radius, steepest climb 7.6 %, steepest drop 11.1 %
// NEST: the lake is gone, so the dip that ran under the water (metres 1000 to 1250, heights 2, -.25, -.25, .6, 3)
// is raised into a smooth road at normal height through the new Village
export const POINTS = [
  [-120, 0, -180], [0, 0, -180], [120, 0, -180], [210, 3, -160], [262, 8, -95], [244, 14, -15],
  [272, 19, 65], [235, 23, 145], [155, 23, 165], [95, 21, 122], [45, 17, 104], [8, 13, 130],
  [4, 8, 185], [-35, 5, 226], [-85, 3.6, 234], [-145, 3.2, 234], [-205, 3.2, 224],
  [-265, 3.6, 170], [-280, 4, 80], [-270, 3, -20], [-240, 0, -130], [-190, 0, -175],
];
// from and to are metres along the lap. grip is a handling multiplier: 1 is normal, lower slides more easily
export const ZONES = [
  { name: 'City start', from: 0, to: 300, surface: 'asphalt', grip: 1 },
  { name: 'Hill climb', from: 300, to: 630, surface: 'asphalt', grip: 1 },
  { name: 'Tea fields', from: 630, to: 980, surface: 'dirt', grip: .7 },
  { name: 'Village', from: 980, to: 1260, surface: 'asphalt', grip: 1 },
  { name: 'Eucalyptus run', from: 1260, to: 1395, surface: 'asphalt', grip: 1 },
  { name: 'Tunnel', from: 1395, to: 1505, surface: 'asphalt', grip: 1 },
  { name: 'Final bends', from: 1505, to: 1752, surface: 'asphalt', grip: 1 },
];
