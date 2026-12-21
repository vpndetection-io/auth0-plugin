# [<img src="https://s3.vpndetection.io/vpndetection-public/brand/mark.svg" alt="VPNDetection" height="28"/>](https://vpndetection.io/?utm_source=readme&utm_medium=referral&utm_campaign=auth0-plugin) VPNDetection for Auth0

[![license](https://img.shields.io/github/license/vpndetection-io/auth0-plugin)](LICENSE)

Two [Auth0](https://auth0.com) Actions that look up the address a user comes from with the [VPNDetection](https://vpndetection.io/?utm_source=readme&utm_medium=referral&utm_campaign=auth0-plugin) API. The sign-up check refuses sign-ups through a VPN, Tor or a proxy before Auth0 creates the user. The login check lets each login through, requires MFA or denies it, signal by signal, and adds what it found to the user's tokens.

## Getting Started

Get a key at [app.vpndetection.io/api/keys](https://app.vpndetection.io/api/keys?utm_source=readme&utm_medium=referral&utm_campaign=auth0-plugin). Until the Actions are on the Auth0 Marketplace, add either one to your tenant as a custom Action:

1. In the Auth0 Dashboard, open **Actions** > **Library** and create an Action from scratch, on the **Pre User Registration** trigger for the sign-up check or **Login / Post Login** for the login check.
2. Replace its code with [`pre-user-registration/integration/integration.action.js`](pre-user-registration/integration/integration.action.js) or [`post-login/integration/integration.action.js`](post-login/integration/integration.action.js).
3. Add the secret `VPNDETECTION_API_KEY` with your key, and any setting below that you want to change, also as a secret.
4. Deploy it, then drag it into its flow under **Actions** > **Triggers**.

Each folder's [`installation_guide.md`](post-login/integration/installation_guide.md) walks through the same steps for the Marketplace version.

## Settings

| Setting | What it does |
|---|---|
| `VPNDETECTION_API_KEY` | Your VPNDetection key. Without it, every sign-up and login goes through unchecked. |
| `VPN`, `TOR`, `PROXY`, `RELAY`, `HOSTING` | What each signal does. The sign-up check takes `refuse` or `allow`, refusing a VPN, Tor and a proxy by default. The login check takes `allow`, `mfa` or `deny`, denying Tor and letting the rest through by default; `mfa` needs MFA turned on for the tenant. |
| `ADD_CLAIM` | The login check's claim, `https://vpndetection.io/signals`, goes in the ID token (`id_token`, the default), the access token (`access_token`), `both` or `none`. |
| `SAVE_TO_PROFILE` | `on` makes the login check also save the signals to the user's `app_metadata`, under `vpndetection`. |
| `NEVER_CHECK` | IP addresses never looked up, separated by commas, or `none`: your own servers', whose sign-ups and password-grant logins carry their address. |
| `DEBUG_LOGGING` | `on` writes each decision to the Action's logs while you set it up. |

## How it decides

- A relay, like iCloud Private Relay, is a privacy feature rather than a way around a ban, and offices and cloud desktops come from hosting networks, so both go through unless you change them.
- When the API doesn't answer within 3 seconds, or answers with an error, the sign-up or login goes through: a lookup never locks people out.
- A signal your key's answers don't cover refuses nothing and is left out of the claim. A private or reserved address raises nothing.
- The login check asks for MFA once per session, and skips refresh token exchanges, where no one is there to complete it.

## What it sends

For each sign-up or login, the address it came from, with your key, to https://api.vpndetection.io, naming `vpndetection-auth0/<version>` in the User-Agent. Nothing about the user, such as their email, leaves your tenant. Our privacy policy is at [vpndetection.io/privacy](https://vpndetection.io/privacy?utm_source=readme&utm_medium=referral&utm_campaign=auth0-plugin), and questions go to support@vpndetection.io.

## Development

`make test` runs each Action's specs in Auth0's own tooling image, `make lint` its linters, and `make zip` builds the two packages a Marketplace submission takes. All of it runs in Docker.

## Other Libraries

There are official VPNDetection client libraries available for many languages including PHP, Python, Go, Java, and Ruby. See our GitHub at https://github.com/vpndetection-io for more.

## About VPNDetection

VPN Detection API: Accurate anonymity detection identifying VPNs, residential proxies, hosting servers, Tor nodes, CDNs, relays and more.

[<picture><source media="(prefers-color-scheme: dark)" srcset="https://s3.vpndetection.io/vpndetection-public/brand/logo-dark.svg"><img src="https://s3.vpndetection.io/vpndetection-public/brand/logo.svg" alt="VPNDetection" height="40"/></picture>](https://vpndetection.io/?utm_source=readme&utm_medium=referral&utm_campaign=auth0-plugin)

## License

This project is licensed under the [MIT License](LICENSE).
