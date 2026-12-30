# Troubleshooting Black Screen

## The app shows a black screen - here's how to fix it:

### Step 1: Open Developer Tools
- Press **F12** or **Ctrl+Shift+I**
- Or click **View** → **Toggle Developer Tools**

### Step 2: Check Console Tab
Look for RED error messages. Common issues:

#### Error: "callMovieBoxApi is not a function"
**Fix**: The IPC bridge isn't working
1. Close the app
2. Delete `node_modules` folder
3. Run `npm install`
4. Run `npm start`

#### Error: "Cannot read property 'data' of null"
**Fix**: MovieBox API isn't returning data
1. Test the backend: `node test-moviebox-v4.js`
2. If test fails, check internet connection
3. If test passes, check IPC bridge in preload.js

#### Error: "ContentItem is not a constructor"
**Fix**: Import issue in App.jsx
1. Check line: `import { movieboxApi, ContentItem } from "./utils/movieboxApi";`
2. Verify ContentItem is exported in movieboxApi.js

#### Error: Network request failed
**Fix**: No internet or API blocked
1. Check internet connection
2. Try VPN if API is blocked in your region
3. Check firewall settings

### Step 3: Check Network Tab
1. Click **Network** tab in DevTools
2. Look for failed requests to `api6.aoneroom.com`
3. If you see 403/401 errors, token issue
4. If you see timeout, network issue

### Step 4: Check Main Process Logs
Look at the terminal where you ran `npm start`:

**Good logs:**
```
[moviebox] Loaded MovieBox API V4
[MovieBox-V4] Token obtained successfully
```

**Bad logs:**
```
[moviebox] Failed to load moviebox_api_v4.cjs
Error: Cannot find module
```

### Step 5: Test Backend API
Run this in a separate terminal:
```bash
node test-moviebox-v4.js
```

**If this fails**, the backend API has issues:
- Check `moviebox_api_v4.cjs` exists
- Check internet connection
- Check API hosts aren't blocked

**If this passes**, the frontend bridge has issues:
- Check `preload.js` has `callMovieBoxApi`
- Check `moviebox.js` has `moviebox-call-api` handler
- Rebuild: `npm start`

### Step 6: Clear Cache
Sometimes old cache causes issues:
1. Close app
2. Delete: `%APPDATA%\cineflix` folder (Windows)
3. Delete: `dist` folder in project
4. Run: `npm start`

### Step 7: Common Fixes

**Black screen with no errors:**
```bash
# Rebuild everything
rd /s /q node_modules dist
npm install
npm start
```

**API calls fail:**
```bash
# Test backend directly
node test-moviebox-v4.js

# If fails, check network
ping api6.aoneroom.com
```

**App loads but no content:**
- Check console: `[MovieBox] Loaded: { movies: 0, tv: 0 }`
- API returned no data
- Try different search or wait (API might be rate-limited)

### Step 8: Enable Verbose Logging

Add this to the top of `src/App.jsx`:
```javascript
window.DEBUG_MOVIEBOX = true;
```

This will log every API call and response.

### Emergency Reset

If nothing works, reset everything:
```bash
# Stop app
# Delete everything
rd /s /q node_modules dist build
del package-lock.json

# Reinstall
npm install
npm start
```

## Still Not Working?

1. Take a screenshot of DevTools Console (F12)
2. Copy error messages
3. Check if `test-moviebox-v4.js` works
4. Provide:
   - Console errors
   - Network tab (any failed requests?)
   - Terminal output from `npm start`

The app is working if you see:
✅ Window opens
✅ No console errors
✅ Content loads (even if empty)

The app has issues if:
❌ Black screen
❌ Console shows errors
❌ API calls fail in Network tab
