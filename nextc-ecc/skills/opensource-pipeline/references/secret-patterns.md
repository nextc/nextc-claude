# Secret and Credential Patterns

Shared by `opensource-forker` and `opensource-sanitizer`, so a pattern added here applies to both. How each section is used:

| Section | `opensource-forker` | `opensource-sanitizer` |
|---|---|---|
| Patterns | strip | CRITICAL (FAIL) |
| Broad patterns | strip | WARNING |
| Heuristics | flag for manual review, never strip | WARNING |

Run each pattern on its own as `rg --pcre2 -n -e '<pattern>'` (the `-e` matters: some patterns start with `-`; PCRE2 is needed for `(?i)` and lookaheads). A search that exits above 1 errored and scanned nothing: report the pattern as unscanned, and for the sanitizer that makes the verdict FAIL.

The broad patterns catch more but also match harmless config (`PASS_THROUGH=...`, `postgres://localhost/db`, a public OAuth client id), so they would make the release gate fail on noise.

## Patterns (a match is a secret)

```
# API keys (strict: api key/secret names only, 16+ chars)
[A-Za-z0-9_]*(api[_-]?key|apikey|api[_-]?secret)[A-Za-z0-9_]*\s*[=:]\s*['"]?[A-Za-z0-9+/=_-]{16,}

# AWS credentials
AKIA[0-9A-Z]{16}
(?i)(aws_secret_access_key|aws_secret)\s*[=:]\s*['"]?[A-Za-z0-9+/=]{20,}

# Database connection strings (with embedded credentials)
(postgres(ql)?|mysql|mongodb(\+srv)?|rediss?|amqps?)://[^:/\s]+:[^@\s]+@[^\s'"]+

# JWT tokens (3-segment: header.payload.signature)
eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+
eyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]+

# Private keys
-----BEGIN (RSA |EC |DSA )?PRIVATE KEY-----
-----BEGIN\s+(RSA\s+|EC\s+|DSA\s+|OPENSSH\s+|ENCRYPTED\s+)?PRIVATE KEY-----

# GitHub tokens (personal, server, OAuth, user-to-server)
gh[pousr]_[A-Za-z0-9_]{36,}
github_pat_[A-Za-z0-9_]{22,}

# Google OAuth
GOCSPX-[A-Za-z0-9_-]+

# Slack webhooks
https://hooks\.slack\.com/services/T[A-Z0-9]+/B[A-Z0-9]+/[A-Za-z0-9]+

# SendGrid / Mailgun
SG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}
key-[A-Za-z0-9]{32}
```

## Broad patterns (the forker strips; the sanitizer warns)

```
# API keys and tokens (broad: includes PASS and AUTH, 8+ chars)
[A-Za-z0-9_]*(KEY|TOKEN|SECRET|PASSWORD|PASS|API_KEY|AUTH)[A-Za-z0-9_]*\s*[=:]\s*['\"]?[A-Za-z0-9+/=_-]{8,}

# Database connection strings (any URL)
(postgres(ql)?|mysql|mongodb(\+srv)?|rediss?|amqps?):\/\/[^\s'"]+

# Google OAuth client id (public, but internal to the project)
[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com
```

## Heuristics (manual review, never auto-strip, never an automatic FAIL)

```
# Generic env-file secrets: long values that are not obviously config
^[A-Z_]+=((?!true|false|yes|no|on|off|production|development|staging|test|debug|info|warn|error|localhost|0\.0\.0\.0|127\.0\.0\.1|\d+$).{16,})$

# Lowercase or quoted credential keys (YAML, JSON, code): too common in ordinary code to strip automatically
(?i)["']?[a-z0-9_]*(password|passwd|secret|token|api[_-]?key)["']?\s*[:=]\s*["']?[A-Za-z0-9+/=_!@#%^&*-]{12,}

# High-entropy strings in config files
^[A-Z_]+=[A-Za-z0-9+/=_-]{32,}$
```
