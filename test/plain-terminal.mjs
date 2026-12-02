// Loaded before the tests: drops colour settings, so FLOWIE runs inside the tests the same in any terminal.
// Node's test runner sets FORCE_COLOR=1 for each test file when it runs in a colour terminal, which made
// FLOWIE colour its output there and nowhere else. A test that wants colour, or no colour, sets it itself.
delete process.env.FORCE_COLOR
delete process.env.NO_COLOR
