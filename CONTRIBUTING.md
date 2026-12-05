# Contributing

Thank you for trying FLOWIE. The most useful help right now is telling me where it's wrong.

## Report what you find

[Open an issue](https://github.com/LinzLos/FLOWIE/issues/new/choose) and pick the form that fits:

- **Flagged something that's fine:** a false alarm.
- **Missed a real problem:** something a person would run into that FLOWIE didn't report.
- **Didn't run:** an error, or it didn't start.

Issues are public, so please don't paste a private page, real names or anything from behind a sign-in. A few lines of made-up HTML that show the same thing are best.

Security problems go privately instead: see [SECURITY.md](SECURITY.md).

## What happens to a report

Every report is read. A real miss may become a regression case in [`cases/`](cases/) (a made-up page with a known right answer), and some become new rules. Which ones, and when, is decided case by case, because each rule has to give the same answer every time and no false alarms.

## Code

Code changes aren't accepted yet, while the rules settle. If you want to try something, open an issue first.

To run FLOWIE from this repository:

```bash
npm ci
npm run check    # typecheck, lint, format, build and every test
node dist/cli.js --help
```

Taking part here means following the [code of conduct](CODE_OF_CONDUCT.md).
