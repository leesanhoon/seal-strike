// Tuning values. Every number is {value,min,max,step}; read through tune.x
const CONFIG = {
  // detection
  scoreThreshold: { value: 0.55, min: 0.3, max: 0.95, step: 0.05 },
  stableFrames:   { value: 2, min: 1, max: 5, step: 1 },
  sealTimeout:    { value: 3.2, min: 1, max: 8, step: 0.2 },   // seconds before seal history clears
  // player
  playerHP:       { value: 150, min: 20, max: 300, step: 10 },
  chakraMax:      { value: 100, min: 50, max: 300, step: 10 },
  chakraPerKill:  { value: 9, min: 1, max: 50, step: 1 },
  chakraPerCast:  { value: 4, min: 0, max: 30, step: 1 },
  comboWindow:    { value: 7, min: 2, max: 20, step: 1 },
  // world
  spawnDepth:     { value: 26, min: 12, max: 40, step: 1 },
  attackRange:    { value: 3.2, min: 1.5, max: 6, step: 0.1 },
  waveGap:        { value: 3.5, min: 1, max: 10, step: 0.5 },
  difficulty:     { value: 0.85, min: 0.4, max: 2.5, step: 0.1 },
};
const tune = new Proxy({}, { get: (_, k) => CONFIG[k].value });
