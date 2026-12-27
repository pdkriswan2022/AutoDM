# AutoDM on Netlify

1. Meta setup: Professional public Instagram account; Meta app with "API setup with Instagram login";
   generate the access token and copy the Instagram app secret.
2. In this folder run:
   npm install
   npx netlify-cli login
   npx netlify-cli init        (create a new site)
3. In Netlify, Site configuration > Environment variables, add:
   IG_TOKEN, APP_SECRET, VERIFY_TOKEN (any random string), ADMIN_PASSWORD
4. npx netlify-cli deploy --prod
   (Do not drag and drop the folder: that skips the functions.)
5. In Meta, set the webhook URL to https://YOUR-SITE.netlify.app/webhook with your VERIFY_TOKEN,
   and subscribe to comments and messages.
6. Open your site (any username, password = ADMIN_PASSWORD) once, then add a rule.

Limits: no send queue, so sends Meta rejects (for example over its hourly limit) show as failed and are not retried.
Meta App Review is likely needed before real followers can trigger it.
