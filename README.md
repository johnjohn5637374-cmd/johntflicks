# JOHNT FLICKS

## Setup (about 20 minutes)
1. In Netlify, add the environment variable ADMIN_PASSWORD: a long unique password (your dashboard login).
2. Redeploy, then open https://YOUR-SITE.netlify.app/admin.html

Uploads are kept in Netlify storage. Optional variables:
- SESSION_SECRET: 40 or more random characters (created automatically if not set)
- CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET: set all three to send uploads to Cloudinary instead

Do not use Netlify drag-and-drop: it does not build the backend.

## Daily use
- Films tab: add, edit, replace, delete, reorder, and tick "Feature on homepage". The first featured film is shown largest.
- Website tab: text, contacts, links, logo and images. Press "Save website".
- Keep the tab open until you see the saved message.

## Videos
- Use MP4 (H.264). iPhone HEVC .mov files may not play in every browser.
- Files can be up to 2 GB. For long wedding films, compress the file or paste an unlisted YouTube or Vimeo link.

## Run on your computer
    npm install
    npx netlify-cli dev
Put the variables above in a .env file (never upload it). Local content is separate from the live site.

## Security
Change the password in Netlify and redeploy to sign out all sessions.
