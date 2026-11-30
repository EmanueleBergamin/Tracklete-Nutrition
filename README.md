# Tracklete AI Nutrition & Macro Logger

A lightweight Chrome & Edge extension for `rowing.tracklete.io` that lets you log meals in natural language, calculates calories and macronutrients using Google Gemini AI, and inserts the daily summary directly into your Tracklete **Bodystats** comments.

## Features
- **Natural Language Meal Logging:** Type meals normally (e.g., *"90g oats, 30g whey, 1 banana"*) and let AI break down calories, protein, carbs, and fat.
- **Floating Collapsible Widget:** Stays tucked cleanly in the bottom-right corner with live daily macro progress without shifting Tracklete's layout.
- **1-Click Bodystats Comment Insert:** Formats your daily intake (`Nutrition: X kcal | P: Yg | C: Zg | F: Wg`) and inserts it straight into the Bodystats comment box or copies it to your clipboard.
- **Local & Private:** All meal logs, targets, and your API key stay in your browser's `localStorage`.

---

## Installation (Chrome & Edge)

1. Click the green **`<> Code`** button at the top of this page and select **Download ZIP**.
2. Extract (unzip) the downloaded folder into a permanent folder on your computer (for example, `Documents/Extensions/tracklete-ai-nutrition`). *Do not delete this folder after installing.*
3. Open your browser and navigate to:
   - **Microsoft Edge:** `edge://extensions`
   - **Google Chrome:** `chrome://extensions`
4. Enable **Developer mode** (toggle switch in the top-right or bottom-left corner).
5. Click **Load unpacked** and select the extracted `tracklete-ai-nutrition` folder.

---

## First-Time Setup (Free Gemini API Key)

Each user uses their own free Google Gemini API key:

1. Go to [Google AI Studio](https://aistudio.google.com/apikey) and sign in with your Google account.
2. Click **Create API key** and copy the key.
3. Open **Bodystats** in Tracklete (`rowing.tracklete.io`), click **Open** on the bottom-right **Nutrition** widget, click **⚙️**, paste your API key, customize your daily calorie/macro targets, and click **Save Settings**.

---

## Privacy
Your meal history, daily targets, and Gemini API key are stored exclusively in your browser's `localStorage`. Food descriptions are sent directly from your browser to Google's Gemini API using your personal API key solely to calculate nutritional estimates. No data is collected or transmitted anywhere else.