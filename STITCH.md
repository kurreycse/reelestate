# Stitch assets for the Instagram importer

## 1. Retrieval

Use Stitch v1 get_screen with projects/PROJECT_ID/screens/SCREEN_ID. Copy the
htmlCode.downloadUrl and screenshot.downloadUrl into HTML_URL and PNG_URL.
Keep signed URLs and credentials out of Git. From the repository root, use
Bash, curl and Node or Python 3. Export STITCH_API_KEY from your secret
manager for authenticated Stitch v1 :download endpoints.

```bash
bash scripts/fetch-stitch.sh "${HTML_URL:?}" .stitch/designs/connect.html &&
bash scripts/fetch-stitch.sh "${PNG_URL:?}" .stitch/designs/connect.png &&
file .stitch/designs/connect.{html,png}
```

Repeat for each screen with its own basename. Skip absent screenshots.
The script accepts HTTPS and overwrites its destination. It unwraps v1
dataString responses and decodes image data. Inspect the files for login
pages or errors. Refresh expired URLs with get_screen. With v2 use canvas_list
and file_get for sourceUri paths directly, since these paths aren't HTTPS URLs.

## 2. Mapping

Compare each screenshot with its HTML at mobile and desktop widths.
Record the screen ID, basename, controls and corresponding action.

| Screen | Application behavior |
| --- | --- |
| connect | Instagram OAuth and reel fetch |
| select | Filter, preview and select media IDs |
| map | Pair each caption with a listing title and description |
| import | Upsert instagram_reel_drafts by media ID |
| details | Validate location, price, property and phone |
| review | Check selected listings and posting role |
| submit | Call save-instagram-listing with pending_review |

## 3. Generation

Translate the mapped controls into React in app/components/InstagramReelImporter.tsx
and the Studio cards in app/Portal.tsx. Reuse app/globals.css and existing handlers.
Keep downloaded scripts out of the app. Run npm test and npm run dev,
compare the wizard with the screenshots and test Back, draft recovery and
partial failure with a test account before submitting any real listings.
