# OfferCraft — Standalone

AI-powered sales offer generator. Requires a server-side OpenAI API key.

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Copy the env file
cp .env.example .env

# 3. Add your OpenAI key to .env
# OPENAI_API_KEY=sk-...

# 4. Start the server
npm start
```

Then open http://localhost:3000 in your browser.

## File Structure

```
offercraft-standalone/
├── server.js          ← Express backend (AI generation logic)
├── package.json
├── .env.example       ← Copy to .env and add your OPENAI_API_KEY
├── .gitignore
└── public/
    ├── index.html     ← Main app page
    ├── style.css      ← All styles
    ├── script.js      ← Frontend logic
    ├── privacy.html   ← Privacy Policy page
    └── terms.html     ← Terms of Service page
```

## How It Works

This app requires `OPENAI_API_KEY` to be set and uses GPT-4o-mini to generate real, customized sales copy.

If OpenAI is unavailable or the key is missing, the app returns an error instead of a fallback template.

A simple health check endpoint is available at `/health` for monitoring and deployment checks.

## Inputs

| Field    | Description                                              |
|----------|----------------------------------------------------------|
| Product  | Name of your product or service                         |
| Audience | Who you're selling to                                    |
| Price    | Your price point (e.g. `$97`, `$997/mo`)                |
| Tone     | Bold, Urgent, Professional, Inspirational, or Casual     |

## Output Sections

1. Headline
2. Core Offer
3. Pain Points
4. Transformation (before/after)
5. Bonuses
6. Guarantee
7. Urgency
8. Call to Action
9. Ad Copy (2 social media ads)
10. DM Sales Script
# OfferCraft
# OfferCraft
