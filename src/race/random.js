// A small seeded random, the same one race.js uses, so races can be replayed in tests
export const random = (seed = 1) => { seed = seed*7919 % 2147483647 || 1; return () => (seed = seed*16807 % 2147483647)/2147483647; };
