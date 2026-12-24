These suites came from another app (My Personal Tracker). They import files that do not exist in this project
(stepCounter.js, medicineNotify.js, waterNotify.js and others), so they cannot run here and were moved out of tests/suites
so that "npm test" only reports tests that really run. Keep them for reference when porting those features; do not expect them to pass.
