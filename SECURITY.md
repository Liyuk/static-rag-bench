# Security Policy

## Supported Versions

| Version | Supported          |
| ------- | ------------------ |
| 1.2.x   | :white_check_mark: |
| 1.1.x   | :white_check_mark: |
| < 1.1   | :x:                |

## Threat Model & Built-In Safeguards

`static-rag-bench` and its Cloudflare Pages edge adapter (`adapters/cloudflare-pages/chat.ts`) are designed around strict static-site boundaries:

- **Browser-Local BYO-Markdown**: Files dropped or selected in the web playground are processed 100% locally in memory (`File.text()`, `CompressionStream`, Web/TS tokenizer and BM25/RRF engine). Nothing is uploaded to any server.
- **Same-Origin & Payload Bounds**: `adapters/cloudflare-pages/chat.ts` rejects non-POST methods (`405`), cross-origin requests (`403`), and oversized request bodies (`> 8 KB`).
- **Server-Side Context Loading & Hash Verification**: Current-page pinning loads `/chat-context/*.json` only from same-origin static `ASSETS`, and vector matches verify build-time SHA-256 `contentHash` digests to prevent stale or poisoned passage injection.
- **Abstention Gate**: Out-of-scope queries below the cosine threshold return empty `sources` rather than forwarding irrelevant passages to an LLM.

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities, origin-bypass issues, or credential-handling bugs.

Instead:
1. Use GitHub's private **Security Advisories** feature on `https://github.com/Liyuk/static-rag-bench/security/advisories/new`, or contact the maintainer via [https://liyuk.com](https://liyuk.com).
2. Include a minimal reproduction, affected version, and expected vs actual behavior.
3. You can expect an acknowledgment within 72 hours and a coordinated fix before public disclosure.
