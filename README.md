
# Solana OpenGuard

### Understand blockchain. Build with confidence.

Open-source Solana token transparency, blockchain education and developer onboarding platform.

**Built with Africa in mind. Accessible to the world.**

## About

Solana OpenGuard is an independent public-good initiative designed to make blockchain technology more accessible, transparent and understandable.

Our mission is to reduce technical barriers to Solana adoption through practical education, understandable on-chain information and reusable developer tools.

## Project Status

- Version: 0.1.0 (planned)
- Stage: Pre-MVP
- Status: Initial development; read-only inspector prototype present
- Licence: MIT
- Initial focus: African technology communities
- Accessibility: Global

## Planned Features

### Token Inspector

- Token supply inspection
- Mint authority verification
- Freeze authority verification
- Holder concentration analysis
- Understandable on-chain risk indicators

### Learning Hub

- Solana fundamentals
- Wallet security
- SPL Token education
- Token-2022 fundamentals
- Responsible blockchain participation

### Devnet Laboratory

- Interactive blockchain exercises
- Test token creation
- Transaction demonstrations
- Learning without risking real financial assets

### Developer Toolkit

- Reusable open-source components
- Solana RPC integration examples
- Technical documentation
- Beginner-friendly development guides

## Proposed Technology Stack

- HTML5
- CSS3
- JavaScript
- Solana RPC API
- SPL Token
- Token-2022
- Solana Devnet
- GitHub Pages

## Proposed Development Roadmap

### Phase 1: Foundation

- [x] Establish public repository
- [x] Establish MIT software licence
- [ ] Publish project website
- [x] Develop token inspection prototype
- [ ] Publish initial educational resources

### Phase 2: Product Development

- [ ] Release token transparency dashboard
- [ ] Develop interactive Devnet laboratory
- [ ] Publish developer toolkit
- [ ] Expand educational resources

### Phase 3: Community Adoption

- [ ] Release publicly accessible MVP
- [ ] Recruit genuine beta testers
- [ ] Collect community feedback
- [ ] Conduct technical testing
- [ ] Publish ecosystem impact report

## Public Good Commitment

The core platform will be free to access.

Grant-funded core software will be released under the MIT License. Original educational materials are intended to be released under the Creative Commons Attribution 4.0 licence.

Access will not require purchasing a proprietary token or paying a subscription.

## Funding

Solana OpenGuard is currently preparing an ecosystem funding application to support its proposed development roadmap.

Funding has not yet been secured.

## Security and Disclaimer

Solana OpenGuard is an educational and informational initiative.

On-chain indicators do not guarantee the safety or legitimacy of a token. Nothing provided by the platform constitutes financial advice.

The platform will never request private keys or wallet recovery phrases.

Solana OpenGuard is an independent initiative and is not affiliated with or endorsed by the Solana Foundation.

## Token Inspector evidence integrity

The read-only inspector validates the mint address and parsed mint account, including
the canonical SPL Token or Token-2022 program owner, initialization, exact u64 supply,
decimal precision and RPC context slot. It does not connect a wallet or submit transactions.

Mint and freeze authority each have three distinct statuses:

| Status | Meaning |
| --- | --- |
| Active | The RPC returned a syntactically valid authority address. This describes capability, not activity or identity. |
| Absent | The authority field explicitly returned null; there is no current authority for that field. This does not establish historical revocation. |
| Unknown | The authority field was missing or malformed. Do not treat this as evidence of absence. |

A successful inspection can export a versioned JSON observation with the requested
network, public RPC endpoint, requested confirmed commitment, context slot, UTC
retrieval time, owner, exact supply and the two authority findings. The
`authorityEvidenceStatus` field indicates completeness of those **two fields only**.
A partially observed authority is marked incomplete in the UI and export. Rejected
mint/account data and RPC failures generate no evidence report.

This is a single-provider, point-in-time observation, not cryptographic authentication,
a finality guarantee or a security audit. Token-2022 extensions, holder concentration,
account-specific restrictions and liquidity are not assessed by this prototype. It does not
make a token safety or investment recommendation.

References: [Solana getAccountInfo](https://solana.com/developers/docs/rpc/http/getaccountinfo),
[authority roles](https://solana.com/developers/docs/tokens/basics/set-authority),
[Token-2022 extensions](https://solana.com/developers/docs/tokens/extensions).

### Run locally and contribute

Serve the static files over HTTP (the inspector uses an ES module):

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000`. Use Load Example or enter a valid mint address.
Inspection queries the selected public RPC. No API key, paid service or wallet is required.

Run dependency-free deterministic tests with Node.js 20 or later:

```sh
node --test tests/inspector-evidence.test.mjs tests/inspector-ui.test.mjs
```

These use synthetic RPC fixtures, including malformed responses and HTTP errors; UI tests
execute the page's actual script against a small DOM test double. They do not measure
live RPC availability or real-browser rendering.

Optional native-browser smoke test (requires Playwright and Chromium, uses synthetic
intercepted RPC fixtures and a local HTTP server):

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node --test tests/browser-smoke.cjs
```

For an already installed browser, use `CHROMIUM_PATH=/path/to/chromium node --test tests/browser-smoke.cjs`
instead of downloading Chromium. Review screenshots/layout on both desktop and mobile before merging.
Do not submit credentials or production records in fixtures.

## Contributing

Community contributions, technical feedback and educational improvements are welcome.

## Licence

Released under the MIT License.

---

**Solana OpenGuard | Transparency. Education. Accessibility.**
