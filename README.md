<div align="center">

# الحقيقة — صانع الخبر
### Alhakea News Maker

**Arabic-first visual news-card editor**  
**محرر بصري لإنشاء بطاقات إخبارية عربية جاهزة للتصدير.**

[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![License](https://img.shields.io/badge/License-Not%20Specified-lightgrey)](#license)

</div>

---

## Overview

Alhakea News Maker is a browser-based editor for composing Arabic news graphics. It combines article text, headline layout, image placement, and canvas-based rendering in a fixed portrait news-card format.

The interface and default content are Arabic-first, with typography and text-layout helpers designed for Arabic headlines and right-to-left composition.

## Features implemented in the source

- **Article input and headline composition:** work with an article body and split headline text into three visual lines.
- **Local heuristic summarization:** selects salient sentences using word-frequency scoring; it is a lightweight extractive heuristic, not an AI-generated factual summary.
- **Arabic typography:** custom AlQabas font assets and a Kashida/Tatweel justification helper for balancing Arabic headline lines.
- **Image composition:** load images into canvas slots, reposition and zoom them, and choose layout modes.
- **Image filters:** normal, portrait, darker, landscape, faded, warm, and black-and-white presets.
- **Text styling:** configurable headline colors and line styling.
- **Editing workflow:** undo/redo history and canvas editing controls.
- **Export:** download the composed card as PNG or JPG.

## Technology stack

| Layer | Technology |
| --- | --- |
| UI | React 19 |
| Language | TypeScript |
| Build tool | Vite 6 |
| Styling | Tailwind CSS 4 via Vite plugin |
| Icons | Lucide React |
| Motion | Motion |
| Canvas | Browser Canvas 2D API |
| Typography | Bundled AlQabas Arabic font files |

The package manifest also declares `@google/genai`; the current `src/App.tsx` implementation inspected for this documentation uses a local heuristic summarizer. Do not assume a live Gemini-powered summarization flow is active unless it is separately implemented and configured.

## Requirements

- Node.js (use a current LTS release).
- npm.

## Run locally

```bash
git clone https://github.com/vantom-404/alhakea-news-maker.git
cd alhakea-news-maker
npm install
npm run dev
```

Vite starts the development server on port `3000` as configured in `package.json`.

## Available scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite development server on port 3000 |
| `npm run build` | Build the production bundle |
| `npm run preview` | Preview the production build |
| `npm run lint` | Run TypeScript type-checking with `tsc --noEmit` |

## Project structure

```text
public/
  brand/                 # Brand image assets
  fonts/                 # Arabic font files
src/
  App.tsx                # Main editor and canvas workflow
  index.css              # Global styles
  main.tsx               # Application entry point
index.html
package.json
vite.config.ts
```

## Deployment

The repository includes a Netlify configuration and a GitHub Actions deployment workflow. Review `.github/workflows/deploy.yml` and `netlify.toml` and configure the required hosting secrets/environment before relying on automated deployment.

## Current limitations

- The summarizer in the inspected app source is heuristic and extractive; review the output before publishing a headline.
- The editor's visual output depends on browser canvas and font loading.
- Do not store API keys in client-side source or commit secrets to the repository.
- Confirm the deployment provider settings and secrets in your own hosting account.

## License

No explicit license file was identified in the repository at the time this README was updated. Unless a license is added, do not assume others have permission to reuse, modify, or redistribute the source.

---

<div align="center">

[← Back to VANTOM-404 profile](https://github.com/vantom-404)

</div>
