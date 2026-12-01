# Examples

`settings-report.json` is sample data for the report page: a made-up settings page with two failed checks. It was written by hand to show what a report looks like, not produced by a run.

`settings-both-report.json` is the same made-up page after one run that used both the code checks and the AI review. Also written by hand.

`pages/` holds made-up pages the code checks can be run on:

- `pages/menu-order.html`: a menu that lists its sections in a different order than the page.
- `pages/empty-links.html`: links with no address, and one that points at a part of the page that is not there.
- `pages/rendered.html`: tabs built by a script. As a file it has nothing to check; served and opened as a URL, two tabs do not match what they open.
