# Just the Recipe

## Deploy on Render

1. Extract the ZIP and put its files at the root of a GitHub repository. The repository can be private.
2. In the [Render dashboard](https://dashboard.render.com/), choose **New → Blueprint**, connect that repository, and deploy. The provided `render.yaml` selects the free Node web service.
3. Open the service's `onrender.com` URL on your phone. Search for **chocolate crinkle cookies** to confirm Sally's recipe loads. Bookmark the URL or add it to the home screen.

Render's free service sleeps after 15 minutes of inactivity, so the next visit can take about a minute to load. The web address is publicly reachable even when the source repository is private.

## Run on this computer

1. Extract the ZIP into a folder.
2. On Windows, double-click **Start Recipe Finder.cmd**. On macOS or Linux, run `npm run build`, then `npm start` from this folder.
3. Open [Just the Recipe](http://127.0.0.1:8787) in your browser. Keep the launcher window open while using the app.

The app requires Node.js 22 or newer and internet access. It uses no npm dependencies or API keys.

Type what you want to make. The default order is Sally’s Baking, Preppy Kitchen, The Loopy Whisk, Budget Bytes, then Kroll’s Korner. Open **Change search order** and use **Up** or **Down** to set your order. The browser saves it for future searches on that device. **Reset to default** restores the default order.

The first matching recipe card shows ingredients, directions, times and yield when available, and a link to the original. If automatic lookup fails, the app offers links to search the publishers directly.

For gluten-free or dairy-free recipes, include the dietary terms in your search and check the ingredients and original recipe notes before baking.
