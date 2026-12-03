// Loaded before the tests: drops colour and agent settings, so FLOWIE runs inside the tests the same in any terminal.
// Node's test runner sets FORCE_COLOR=1 for each test file when it runs in a colour terminal, which made
// FLOWIE colour its output there and nowhere else. A test that wants colour, or no colour, sets it itself.
delete process.env.FORCE_COLOR
delete process.env.NO_COLOR
// The same for the agent: an AI agent running the tests sets AI_AGENT, and a person may have FLOWIE_AGENT
// set. A test that wants either sets it itself.
delete process.env.AI_AGENT
delete process.env.AGENT
delete process.env.FLOWIE_AGENT
