# SteamIQ

**AI-powered boiler diagnostics for Nigerian manufacturing.**

SteamIQ turns a photo of a handwritten boiler logbook into a structured engineering diagnosis in seconds. Operators snap the day's log sheet, and SteamIQ extracts every reading, spots trends and deviations from design setpoints, estimates the cost of inefficiency in Naira, and recommends a fix. A built-in assistant answers operating and maintenance questions from the boiler's own O&M manual, with page citations.

Built for the **UNILAG Claude Builders Hackathon 1.0**.

**[Watch the demo video](https://drive.google.com/file/d/14BRN10tVu0SiA4t0Wod__JkCMgp3qPrX/view?usp=drivesdk)**

---

## The problem

Many Nigerian factories still run their boilers on paper logbooks. Readings are written down every hour but rarely analysed, so slow-building problems such as scaling, poor combustion and heat loss go unnoticed until they show up as high fuel bills or downtime. With LPFO at around N750 per litre, a boiler running even slightly out of spec wastes a significant amount of money every day.

## What SteamIQ does

1. **Reads the logbook with AI vision.** Upload a photo of a log page and Claude extracts every row: time, steam pressure, flue gas temperature, feedwater temperature, fuel consumed and blowdown events.
2. **Diagnoses the boiler.** Readings are checked against the design setpoints of the unit (pressure 8 to 10 bar, flue gas 200 to 245 °C, feedwater 75 to 90 °C) and returned in a fixed five-line format:
   - **TREND:** the key movement across the readings, with numbers
   - **ANOMALY:** the most concerning deviation from setpoint
   - **COST IMPACT:** estimated daily loss in Naira
   - **ACTION:** the specific fix, with a manual reference where possible
   - **URGENCY:** MONITOR, ACTION WITHIN 48HR, or IMMEDIATE
3. **Tracks the session.** Readings build up across uploads, and SteamIQ flags trends such as rising flue temperature or fuel use over the shift.
4. **Answers questions from the manual.** "Ask Your Boiler" is a retrieval-augmented chat over the O&M manual. It cites page numbers and, once readings are loaded, grounds its answers in the operator's actual data.
5. **Generates a PDF report.** One click produces a dated report with the boiler profile, readings table, trend summary and AI diagnosis.

The demo is configured for a Thermax Shellmax SM-10 (10 TPH, LPFO / natural gas) operating in Lagos.

## How it works

```
Logbook photo ──► FastAPI /api/extract ──► Claude Haiku (vision) ──► readings JSON
                                                   │
                                                   └─► Claude Haiku ──► 5-line diagnosis

Operator question ──► FastAPI /api/chat ──► ChromaDB (manual chunks) ──► Claude Haiku ──► answer + page citations
```

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 16, React 19, Tailwind CSS v4, jsPDF, react-markdown |
| Backend | FastAPI, Uvicorn |
| AI | Claude Haiku 4.5 (Anthropic) for vision extraction, diagnosis and chat |
| Retrieval | ChromaDB with its default embedding model |
| Manual processing | pypdf plus Claude vision OCR for scanned pages |

## Project structure

```
steamiq/
├── app/                  # Next.js frontend (single-page UI)
│   ├── page.js
│   ├── layout.js
│   └── globals.css
├── backend/
│   ├── main.py           # FastAPI app: /api/extract and /api/chat
│   ├── ocr_manual.py     # One-time: converts manual.pdf to manual.txt
│   ├── build_index.py    # One-time: builds the ChromaDB index from manual.txt
│   ├── requirements.txt
│   └── .env.example
├── .env.example          # Frontend config (backend URL)
└── package.json
```

## Running it locally

### Prerequisites

- Node.js 20 or newer
- Python 3.11 or newer
- An Anthropic API key
- A PDF of your boiler's O&M manual (not included in this repository, as it is the manufacturer's copyrighted document)

### 1. Backend

```bash
cd backend
python -m venv venv
venv\Scripts\activate          # Windows
# source venv/bin/activate     # macOS / Linux
pip install -r requirements.txt
```

Copy `.env.example` to `.env` and add your Anthropic API key.

Place your manual at `backend/manual.pdf`, then build the search index (one time only):

```bash
python ocr_manual.py
python build_index.py
```

Start the server:

```bash
uvicorn main:app --reload --port 8000
```

### 2. Frontend

From the project root:

```bash
npm install
```

Copy `.env.example` to `.env.local`. The default points to `http://localhost:8000`.

```bash
npm run dev
```

Open http://localhost:3000.

### Sharing a live demo

To let others use your local build, expose the backend with a Cloudflare Quick Tunnel (`cloudflared tunnel --url http://localhost:8000`) and set `NEXT_PUBLIC_API_URL` in `.env.local` to the tunnel URL.

## Privacy

Readings are analysed per session and are not stored by the backend. Logbook photos are sent to the Anthropic API for extraction and are not saved.

## Team

- **Praise Obiora**: Full-stack development and AI integration ([@praisejay69](https://github.com/praisejay69))
- **Akinwunmi Wiqoyah**: Product Strategy
- **Opeyemi Oduniyi**: UI/UX Design

## Acknowledgements

Built with [Claude](https://www.anthropic.com/claude) by Anthropic for the UNILAG Claude Builders Hackathon 1.0.
