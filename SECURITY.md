# Security and privacy

Do not post real images, original EXIF/GPS values, secrets or exploit payloads containing personal data in public issues.

Report vulnerabilities using this repository's **Security → Report a vulnerability** private reporting flow. Include a minimal synthetic reproducer, affected version, browser and expected versus actual behavior. If the private reporting option is unavailable, open a public issue requesting a private contact without disclosing the vulnerability or sensitive files.

## Scope

The application processes untrusted image containers in browser workers. Relevant vulnerabilities include metadata leakage, unintended networking, unsafe rendering, parser resource exhaustion, and processed downloads that bypass verification. Keep browser decoders and dependencies patched.

The site is static. C2PA manifests are read locally; remote-manifest and online certificate fetching are disabled. The only saved browser preference is the chosen theme. Downloaded files and user-exported reports remain under the user's control.

Generated development reports, traces, screenshots and fixtures are ignored by Git and must not be committed or uploaded as CI artifacts. Public CI logs use synthetic/public samples and may show test names and dependency findings; they do not contain user photographs or personal metadata.

Dependency checks and test passes do not constitute a comprehensive independent security audit. Currently supported development targets the latest default-branch code; no long-term support policy or response-time guarantee is offered.
