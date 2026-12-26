# Security Policy

## Supported Versions

`@randsum/notation-spec` ships the RANDSUM Dice Notation specification, its conformance vectors and claim tests, and the `rdn-conformance` runner. Only the latest release receives fixes: a fix ships as a new patch or minor release, and older releases are not patched.

| Package                  | Supported version |
| ------------------------ | ----------------- |
| `@randsum/notation-spec` | latest 0.x        |

The runner starts the adapter command you give it and exchanges JSON with it; it runs no other program and makes no network requests. A flaw in the specification text itself, such as a limit too weak to keep evaluation finite (Sections 9 and 13), is in scope too.

## Reporting a Vulnerability

Report it privately through GitHub's private vulnerability reporting: open https://github.com/RANDSUM/notation-spec/security/advisories/new, or use **Report a vulnerability** on the repository's **Security** tab. Please do not open a public issue, pull request or discussion with the details.

If that form is unavailable, open an issue that asks for a private channel and says nothing about the problem itself.

Expect an acknowledgement within 7 days. A confirmed problem is fixed in the next release, and the advisory is published once that release is on npm.

Vulnerabilities in `@randsum/roller` or another RANDSUM package belong to [RANDSUM/randsum](https://github.com/RANDSUM/randsum/security/policy).
