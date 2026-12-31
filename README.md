# Karakoram Sky website (Netlify version)

The Karakoram Sky website as ready-made pages: tours and prices, the trip planner, the 3D map and flight, the gallery, booking and contact forms. It needs no server and no database. Every booking and question is sent to Karakoram Sky by email.

## Put it online

1. On [Netlify](https://app.netlify.com), choose **Add new project**, then **Import an existing project**, then GitHub, and pick this repository. Change nothing in the settings and press **Deploy**.
2. Make the website public. A new project can start as **Private**, and then only you can open it. Open **Project visibility** (type "visibility" in **Find a setting**), press **Edit visibility** and set **Production visibility** to **Public**.
3. Open **Forms** and press **Enable form detection**.
4. Open **Deploys**, then **Trigger deploy**. Pushing any change to GitHub does the same. The forms work from this second publish on.
5. Open **Forms** and find **Form notifications** (or **Submission notifications**). Choose **Add notification**, then **Email notification**. Pick **New form submission**, write the email address that should get the bookings, and choose **Any form**. If Netlify sends that address a confirmation email, open it and press **Confirm**, because no bookings are sent there before that.
6. Open your new website in a private window, send yourself one test booking, and check that the email arrives. Look in the spam folder too, and mark it as "not spam".

Every booking also stays in **Forms** on Netlify. Look there from time to time, also under **Spam submissions**, because Netlify does not email the ones it takes for spam.

If a form cannot be sent, the visitor sees that at once, keeps what they typed, and can send it by WhatsApp or by their own email instead.

## Look at it on your own computer

You need [Node.js](https://nodejs.org) 22 or newer. Then:

```powershell
node tools/preview.mjs
```

Open <http://localhost:8020>. Test bookings are only written in that window. No email is sent.

## Change prices, tours or texts

There is no admin area here. Change the first website (the one with the admin area), then make these pages again. With both folders side by side, run this inside this folder:

```powershell
& "..\KarakoramSky Claude\.venv\Scripts\python.exe" tools\export.py
```

It only reads the first website. Then commit and push, and Netlify publishes the new pages by itself.

## What is where

| Folder or file | What it is |
| --- | --- |
| `site/` | The finished website. This is what visitors see. Do not edit it by hand, because the next export replaces it. |
| `tools/export.py` | Makes `site/` from the first website. |
| `tools/js/` | The browser code that does what the server did: planner, compare, search, sending forms. |
| `tools/address.mjs` | Netlify runs it: writes the website's address into the pages and makes the sitemap. |
| `tools/preview.mjs` | Shows the website on your own computer. |
| `netlify.toml` | Tells Netlify what to do. |

## Rights

The logo, texts and founder's portrait belong to Karakoram Sky. All rights reserved. The landscape photographs belong to their photographers and are used under open licences. Each one is named, with its licence, on the website's Photo credits page. [Three.js](https://threejs.org) is used under the MIT licence.
