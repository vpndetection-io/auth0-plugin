# [<img src="https://s3.vpndetection.io/vpndetection-public/brand/mark.svg" alt="VPNDetection" height="28"/>](https://vpndetection.io/?utm_source=readme&utm_medium=referral&utm_campaign=auth0-plugin) VPNDetection for Auth0

[![license](https://img.shields.io/github/license/vpndetection-io/auth0-plugin)](LICENSE)

Two [Auth0](https://auth0.com) Actions: one refuses sign-ups through a VPN, Tor or a proxy, the other can ask for MFA when a login's address hides something. Both look the person's IP address up with [VPNDetection](https://vpndetection.io/?utm_source=readme&utm_medium=referral&utm_campaign=auth0-plugin).

## Getting Started

Somebody fills in your sign-up form with a VPN on. No user is created, and the form tells them:

> Sign-ups through a VPN aren't accepted here. Try again without it.

That's the first Action. The second one lets the same person log in, and puts a note for your app in their ID token:

```json
{
  "https://vpndetection.io/signals": { "vpn": true, "tor": false, "relay": false }
}
```

A key whose answers cover more adds `proxy`, `hosting` and the VPN's name, as `vpn_provider`.

| | The sign-up check | The login check |
| --- | --- | --- |
| Runs | before Auth0 creates a user with a password or a passwordless code | after each login |
| Sees "Continue with Google" | no | yes, a person's first time included |
| Can | refuse | allow, ask for a second factor, refuse, tell your app |
| Refuses until you change it | a VPN, Tor, a proxy | Tor |
| Trigger | Pre User Registration | Login / Post Login |
| Code | [`integration.action.js`](pre-user-registration/integration/integration.action.js) | [`integration.action.js`](post-login/integration/integration.action.js) |

If you can't choose, take the login check and set `SAVE_TO_PROFILE` to `on`. It refuses almost nobody, and after a week a search of your users for `app_metadata.vpndetection.vpn:true` shows whose last login came over a VPN. Then you know whether you need the other one.

## Add it to your tenant

Try this on a test tenant first, because once it's in the flow it judges everybody.

1. In the Auth0 Dashboard, open **Actions** > **Library** and choose **Create Action** > **Create Custom Action**, with the trigger from the table.
2. Replace the code in the editor with the file's.
3. Under the key icon, add a secret named `VPNDETECTION_API_KEY` that holds a key from [your console](https://app.vpndetection.io/api/keys?utm_source=readme&utm_medium=referral&utm_campaign=auth0-plugin). A second one, `DEBUG_LOGGING` set to `on`, has the Action write down each decision while you try it.
4. Press **Deploy**.
5. Open **Actions** > **Triggers**, pick `pre-user-registration` or `post-login`, drag the Action into the flow, and press **Apply**.

Now open **Monitoring** > **Actions Logs**, turn a VPN on, and log in (or sign up, if that's the Action you added). The login check writes:

```text
VPNDetection: the login goes through; this key doesn't answer PROXY, HOSTING
```

The end of that line names what your key's answers don't cover. Those settings do nothing, and the note in the token leaves them out. Which keys cover them is in [the API reference](https://docs.vpndetection.io/api?utm_source=readme&utm_medium=referral&utm_campaign=auth0-plugin).

## Ask when it matters, and not at the door

A freelancer who logs in from a hotel with a VPN on is no problem. Somebody who logs in the same way and goes straight to the page that says which bank account gets the money might be. So let the login pass, and have that page read the note:

```js
// claims: the ID token's, such as req.oidc.idTokenClaims in express-openid-connect
function onNewBankAccount(claims) {
    const seen = claims['https://vpndetection.io/signals'];
    if (!seen) {
        return 'ask'; // nobody checked this login
    }
    if (seen.relay) {
        return 'allow';
    }
    return seen.tor || seen.vpn || seen.proxy ? 'ask' : 'allow'; // ask: a code to the email you know
}
```

The note is as old as the login. When a refresh token is exchanged there is nobody to ask, so the Action checks nothing then. With `SAVE_TO_PROFILE` on, the new token gets the note of the last login that was checked. Without it, the new token has none, and an API that reads the note from the access token loses it the first time that token is renewed.

To have Auth0 itself ask, turn on a factor under **Security** > **Multi-factor Auth**, leave the policy there on **Never**, and set `VPN` to `mfa`. Then only a login over a VPN is asked, once a session. Auth0 has a person without a second factor set one up on the spot, though, and a thief with the password can do that as well. Get people enrolled before you count on it.

## Settings

Each is a secret on the Action, as the key is.

| Setting | Sign-up check | Login check |
| --- | --- | --- |
| `VPN` | `refuse` | `allow` |
| `TOR` | `refuse` | `deny` |
| `PROXY` | `refuse` | `allow` |
| `PHONE_PROXY`, for a proxy on a phone network | `allow` | |
| `RELAY`, for iCloud Private Relay and company gateways | `allow` | `allow` |
| `HOSTING`, for servers and cloud desktops | `allow` | `allow` |
| `ADD_CLAIM` | | where the note goes: `id_token` (until you set it), `access_token`, `both` or `none` |
| `SAVE_TO_PROFILE` | | `on` also keeps it in the user's `app_metadata`, under `vpndetection`, with the time |
| `NEVER_CHECK` | addresses to leave alone, separated by commas | the same |
| `DEBUG_LOGGING` | `on` logs every decision | the same |
| `VPNDETECTION_API_KEY` | without it nobody is checked | the same |

The first six show what happens until you set them. The sign-up check knows `refuse` and `allow`, the login check `allow`, `mfa` and `deny`, and each takes the other's word for a refusal. With any other word, such as `block`, you get what the table shows, and the Action's log names the setting.

`NEVER_CHECK` is for your own servers. When your backend signs people up or logs them in through Auth0's API, the address Auth0 sees is the backend's.

## Leave iPhones out of it

`RELAY` decides about people on iCloud Private Relay or behind a company gateway. Many of those addresses belong to hosting networks and some turn up in proxy networks, and neither `HOSTING` nor `PROXY` counts that against them. A few company gateways share an address with a VPN service, and there `VPN` still counts. On a phone network, one phone with a proxy app, or one public proxy, marks an address that thousands of people share, so at sign-up `PROXY` lets a residential, mobile or public proxy there through, and still refuses a datacenter or ISP one. Real proxies on a phone network get through that way too. If you see more of them than you can take, set `PHONE_PROXY` to `refuse`, and some people on their phone's own network go with them. The token has every fact as it is, so in your own code [look at the relay first](https://docs.vpndetection.io/guides/relays?utm_source=readme&utm_medium=referral&utm_campaign=auth0-plugin).

## Show a refused login

A refused sign-up explains itself on the form, and the tenant's log gets `vpndetection_vpn` as the reason. A refused login is yours to explain. Auth0 sends the person back to your callback URL with `error=access_denied` and `Logins through Tor aren't allowed here. Try again without it.` in `error_description`. Show them that text, since "Something went wrong" only makes them try the same thing again.

## When no answer comes

The Actions wait three seconds. If there's still nothing, or an error, they let the person by, and the token has no note. The Actions Logs say why, even with debugging off:

```text
VPNDetection: the API answered 401: invalid API key, so the login goes through
```

That panel shows only what happens while you have it open. So count the logins that arrive without a note. On the day [your quota](https://docs.vpndetection.io/api/rate-limits?utm_source=readme&utm_medium=referral&utm_campaign=auth0-plugin) runs out or somebody rotates the key, that's all of them.

Each check is a lookup. With both Actions in place, somebody who signs up and is logged in right after takes two, and the login check takes one more each time your app renews a login silently (`prompt=none`).

## What it sends

Each lookup sends `https://api.vpndetection.io` one address, your key and the name `vpndetection-auth0/<version>`. Nothing else about the person leaves your tenant, and the Actions keep the address out of the log. What we do with it is in [our privacy policy](https://vpndetection.io/privacy?utm_source=readme&utm_medium=referral&utm_campaign=auth0-plugin). For anything else, write to support@vpndetection.io.

## Development

`make test` runs each Action's specs in Auth0's own Docker image, `make lint` its linters, and `make zip` builds the two packages.

## Other Libraries

There are official VPNDetection client libraries available for many languages including PHP, Python, Go, Java, Ruby, and many popular frameworks such as Django, Rails, and Laravel. See our GitHub at https://github.com/vpndetection-io for more.

## About VPNDetection

VPN Detection API: Accurate anonymity detection identifying VPNs, residential proxies, hosting servers, Tor nodes, CDNs, relays and more.

[<picture><source media="(prefers-color-scheme: dark)" srcset="https://s3.vpndetection.io/vpndetection-public/brand/logo-dark.svg"><img src="https://s3.vpndetection.io/vpndetection-public/brand/logo.svg" alt="VPNDetection" height="40"/></picture>](https://vpndetection.io/?utm_source=readme&utm_medium=referral&utm_campaign=auth0-plugin)

## License

This project is licensed under the [MIT License](LICENSE).
