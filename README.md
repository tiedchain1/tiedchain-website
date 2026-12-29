# TiedChain for Cloudflare Workers

This is the source of the TiedChain members’ site. The package uses the original TiedChain artwork and the five tools from the private trial. Cloudflare hosts the application. Visitors can try five separate sample-only demos without signing in. Users access the full workspace, personal files and exports after verified sign-in and role selection.

## Release status

- The Google Web Client ID supplied by the owner is configured. It is a public identifier, not a secret. The Google project must still permit the intended test accounts and origins. The owner approved replacing the public tiedchain.com site on 27 December 2026; verify the deployed sign-in and contact delivery.
- The Cloudflare D1 database named tiedchain-members is initialized in the EU. It already has the schema represented by migrations 0001 through 0003. Never replay the column rename in 0002 on this live database.
- The configured sending domain is notify.tiedchain.com. The app allows verified members to submit enquiries to tiedchain1@gmail.com. Cloudflare must confirm a message identifier before the interface acknowledges a submission. Inbox delivery still needs a live test.
- The trial plans do not collect payment data, charge money or renew. Visitors can try every tool. File reading and calculations take place in the browser.

## Google account setup

1. Open [Google Auth Platform](https://console.cloud.google.com/auth/clients). Use the TiedChain project. If the project is new, configure branding, support email, external audience and contact details. Review the Google terms before continuing.
2. Select **Create client** and choose **Web application**. Register the JavaScript origin `https://tiedchain.com`. The www domain redirects to the main site. This button uses a JavaScript callback and needs no redirect URI.
3. The **public** client ID is now in `vars.GOOGLE_CLIENT_ID` in `wrangler.jsonc`. Keep OAuth client secrets and Google credentials out of the project. Verify that Google allows access for the intended audience before launch.
4. Sign-in requires Gmail or Google Workspace with a verified address. TiedChain validates the signed token, recipient, issuer, expiration, email and single-use nonce before creating a session. The session expires after eight hours. New users select Merchant or Student to open Home. Returning users keep their role and selected trial plan.

## Build and verification

Use Node 22.13 or later. Run `npm ci`, `npm run check` and `npm test` from the package root. The tests use an in-memory database and simulated identity and email services. The tests are never included in the live application. Run `npx wrangler deploy --dry-run` to validate the Worker and its bindings without changing production. Do not serve the dist directory separately. The Worker enforces access control.

The target is the existing Cloudflare Worker tiedchain-website. Its GitHub integration deploys the main branch automatically. Cloudflare was inspected on 27 December 2026: non-production branch builds are enabled and both Deploy command and Version command are `npx wrangler deploy`. The owner approved publishing directly on main. Do not push future preview changes to non-production branches without first resolving their deployment configuration. The connected GitHub repository is public; do not commit secrets. Keep the previous Worker version for rollback. Review the privacy notice and support contact with the owner before launch.

After deployment, check the sign-in button on the primary domain and the www redirect. Test both roles, returning sign-in, sign-out, all three sample PDFs and the contact form through the site. Check that the verified inbox receives the expected message. Check the owner-only activity page and confirm that a signed-out request for a workspace file returns 401.

## References

- [Google Identity Services setup](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid)
- [Google Auth Platform branding and audience](https://developers.google.com/workspace/guides/configure-oauth-consent)
- [Cloudflare Email Service](https://developers.cloudflare.com/email-service/)

## Optional email/password access

Keep the existing Google login. Enable Firebase Authentication Email/Password in the Firebase project on the free Spark plan. Register a Web app, then set the public Firebase Web API key and exact Firebase project ID in `FIREBASE_API_KEY` and `FIREBASE_PROJECT_ID` in the Worker environment. Do not send Firebase service-account credentials or private keys. Authorize tiedchain.com, use the verification and password-reset templates (customize when available), and configure a minimum password length of 6. The Worker calls Firebase directly over HTTPS. Users must verify their address before a TiedChain account is created. Passwords and Firebase tokens are not stored by TiedChain. The feature remains hidden until both environment values are configured. Existing Google accounts keep their existing sign-in method; accounts are not automatically merged. Test registration, verification, returning sign-in, password reset and sign-out using a non-Google email before enabling for visitors.
