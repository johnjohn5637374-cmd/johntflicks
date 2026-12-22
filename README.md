# JOHNT FLICKS

## Setup (about 20 minutes)
1. Create a free account at cloudinary.com. From the API Keys page copy the Cloud name, API Key and API Secret.
2. Create a GitHub account and a new repository. Upload everything inside this folder (netlify.toml must be at the top level).
3. In Netlify: Add new project > Import an existing project > choose the repository > Deploy.
4. In Netlify project configuration > Environment variables, add:
   - ADMIN_PASSWORD: a long unique password (your dashboard login)
   - SESSION_SECRET: 40 or more random characters
   - CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET
5. Deploys > Trigger deploy. Then open https://YOUR-SITE.netlify.app/admin.html

Do not use Netlify drag-and-drop: it does not build the backend.

## Daily use
- Films tab: add, edit, replace, delete, reorder, and tick "Feature on homepage". The first featured film is shown largest.
- Website tab: text, contacts, links, logo and images. Press "Save website".
- Keep the tab open until you see the saved message.

## Videos
- Use MP4 (H.264). iPhone HEVC .mov files may not play in every browser.
- Cloudinary limits file size and monthly bandwidth by plan (check current limits). For long wedding films, compress the file or paste an unlisted YouTube or Vimeo link.

## Run on your computer
    npm install
    npx netlify-cli dev
Put the variables above in a .env file (never upload it). Local content is separate from the live site.

## Security
Change the password in Netlify and redeploy to sign out all sessions.
