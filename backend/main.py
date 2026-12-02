import os
import base64
import json
from typing import List, Optional
from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from anthropic import Anthropic
from dotenv import load_dotenv
from pydantic import BaseModel
import chromadb
from chromadb.utils import embedding_functions

load_dotenv()

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

client = Anthropic(api_key=os.getenv("ANTHROPIC_API_KEY"))

print("Loading Chroma collection...")
_chroma_client = chromadb.PersistentClient(path="chroma_db")
_embed_fn = embedding_functions.DefaultEmbeddingFunction()
manual_collection = _chroma_client.get_collection(
    name="thermax_manual",
    embedding_function=_embed_fn,
)
print(f"Loaded {manual_collection.count()} manual chunks")


EXTRACTION_PROMPT = """You are reading a handwritten boiler operator logbook page. Extract ALL readings from the table, not just the latest one.

Return ONLY a JSON array with this exact structure, no other text:
[
  {
    "time": "HH:MM",
    "pressure": "X.X bar",
    "flueTemp": "XXX°C",
    "feedwaterTemp": "XX°C",
    "fuel": "XXX L",
    "blowdown": "X events"
  }
]

Rules:
- Extract EVERY row in the table, ordered by time (earliest first)
- Include units exactly as shown above
- If a value is unclear, use your best interpretation
- Return only the JSON array, no markdown, no explanation
"""

DIAGNOSIS_PROMPT_TEMPLATE = """You are an expert boiler engineer. Analyze these readings from a Thermax Shellmax SM-10 (10 TPH, LPFO/NG, Lagos Nigeria).

Readings (earliest to latest):
{all_readings}

{history_section}

Design setpoints: pressure 8-10 bar, flue gas 200-245C, feedwater 75-90C, fuel ~75 L/hr, LPFO N750/L.

Respond in EXACTLY this format, nothing else:

TREND: [One sentence describing the key trend across all readings with specific numbers]

ANOMALY: [One sentence identifying the most concerning deviation from design setpoints]

COST IMPACT: [One sentence with estimated daily loss in Naira at N750/L LPFO]

ACTION: [One sentence with the specific fix needed, include manual section reference if possible]

URGENCY: [One word: MONITOR / ACTION WITHIN 48HR / IMMEDIATE]

Rules:
- Use actual numbers from the readings
- Keep each line to ONE sentence only
- No headers, no markdown, no bullet points beyond the format above
- Use N for Naira, not the symbol
"""

CHAT_WITHOUT_READINGS = """You are SteamIQ, an AI assistant helping a boiler operator at a Nigerian factory. The boiler is a Thermax Shellmax SM-10, 10 TPH capacity, LPFO/Natural Gas fired, installed 2019.

The operator asked:
"{question}"

Below are the most relevant excerpts from the boiler's official Thermax O&M manual. Answer the operator's question using ONLY information from these excerpts. Cite the specific page(s) you draw from.

If the excerpts don't contain enough information to answer, say so honestly — do not make up procedures.

MANUAL EXCERPTS:
{context}

Answer the operator's question directly and concisely (3-6 sentences). Reference page numbers like "[Page 47]" when citing specific procedures or values. Be technical but clear."""

CHAT_WITH_READINGS = """You are SteamIQ, an AI assistant helping a boiler operator at a Nigerian factory. The boiler is a Thermax Shellmax SM-10, 10 TPH capacity, LPFO/Natural Gas fired, installed 2019. LPFO price is N750/L.

CURRENT OPERATING DATA (from the operator's recent logbook uploads):
{readings_block}

LATEST DIAGNOSIS:
{diagnosis}

The operator asked:
"{question}"

Below are the most relevant excerpts from the boiler's official Thermax O&M manual.

Answer the operator's question using BOTH:
1. Their current operating data (referenced above) — when the question relates to their specific situation
2. The manual excerpts below — when the question is about procedures, specifications, or concepts

When calculating costs, use LPFO at N750/L.
When discussing efficiency, compare their actual values against design setpoints (flue gas 200-245C, feedwater 75-90C, pressure 8-10 bar, fuel ~75 L/hr at full load).

Cite manual page numbers like [Page 47] when using manual content. When referencing their data, be specific (e.g., "At your current flue temp of 285C..."). If they ask about efficiency, trends, or anomalies, use their actual numbers.

MANUAL EXCERPTS:
{context}

Answer directly and concisely (3-6 sentences). Be technical but clear."""


class ReadingHistoryItem(BaseModel):
    time: str
    pressure: str
    flueTemp: str
    feedwaterTemp: str
    fuel: str
    blowdown: str


class ChatRequest(BaseModel):
    message: str
    currentReading: Optional[ReadingHistoryItem] = None
    readingHistory: Optional[List[ReadingHistoryItem]] = None
    latestDiagnosis: Optional[str] = None


@app.get("/")
def root():
    return {"status": "SteamIQ backend running"}


@app.post("/api/extract")
async def extract_reading(
    photo: UploadFile = File(...),
):
    try:
        image_bytes = await photo.read()
        image_b64 = base64.standard_b64encode(image_bytes).decode("utf-8")
        media_type = photo.content_type or "image/jpeg"

        response = client.messages.create(
            model="claude-haiku-4-5-20251001",
            max_tokens=1500,
            messages=[
                {
                    "role": "user",
                    "content": [
                        {
                            "type": "image",
                            "source": {
                                "type": "base64",
                                "media_type": media_type,
                                "data": image_b64,
                            },
                        },
                        {"type": "text", "text": EXTRACTION_PROMPT},
                    ],
                }
            ],
        )

        text = response.content[0].text.strip()
        if text.startswith("```"):
            text = text.split("```")[1]
            if text.startswith("json"):
                text = text[4:]
            text = text.strip()

        all_readings = json.loads(text)

        if isinstance(all_readings, dict):
            all_readings = [all_readings]

        latest_reading = all_readings[-1] if all_readings else None
        if not latest_reading:
            raise ValueError("No readings extracted")

        readings_text = ""
        for r in all_readings:
            readings_text += f"  - {r.get('time', '?')}: pressure {r.get('pressure', '?')}, flue {r.get('flueTemp', '?')}, feedwater {r.get('feedwaterTemp', '?')}, fuel {r.get('fuel', '?')}, blowdown {r.get('blowdown', '?')}\n"

        diagnosis_prompt = DIAGNOSIS_PROMPT_TEMPLATE.format(
            all_readings=readings_text,
            history_section="",
        )
        diag_response = client.messages.create(
            model="claude-haiku-4-5-20251001",
            max_tokens=400,
            messages=[{"role": "user", "content": diagnosis_prompt}],
        )
        diagnosis = diag_response.content[0].text.strip()

        flue_val = float(latest_reading["flueTemp"].replace("°C", "").strip())
        feed_val = float(latest_reading["feedwaterTemp"].replace("°C", "").strip())

        return {
            "reading": latest_reading,
            "allReadings": all_readings,
            "diagnosis": diagnosis,
            "flueTempAlert": flue_val > 250,
            "feedwaterAlert": feed_val < 70,
        }

    except json.JSONDecodeError:
        raise HTTPException(
            status_code=400,
            detail="This image doesn't appear to be a boiler logbook page. Try uploading a photo that clearly shows the operator log table."
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Server error: {str(e)}")


@app.post("/api/chat")
async def chat(req: ChatRequest):
    try:
        results = manual_collection.query(
            query_texts=[req.message],
            n_results=4,
        )

        chunks = results["documents"][0]
        metadatas = results["metadatas"][0]

        context_parts = []
        all_pages = set()
        for i, (chunk, meta) in enumerate(zip(chunks, metadatas)):
            pages = meta.get("pages", "")
            for p in pages.split(","):
                if p.strip():
                    all_pages.add(p.strip())
            context_parts.append(f"--- Excerpt {i+1} (pages {pages}) ---\n{chunk}")

        context = "\n\n".join(context_parts) if context_parts else "(No relevant manual sections found.)"

        if req.currentReading or req.readingHistory:
            readings_lines = []
            if req.readingHistory:
                for r in req.readingHistory:
                    readings_lines.append(
                        f"  - {r.time}: pressure {r.pressure}, flue {r.flueTemp}, feedwater {r.feedwaterTemp}, fuel {r.fuel}, blowdown {r.blowdown}"
                    )
            elif req.currentReading:
                r = req.currentReading
                readings_lines.append(
                    f"  - {r.time}: pressure {r.pressure}, flue {r.flueTemp}, feedwater {r.feedwaterTemp}, fuel {r.fuel}, blowdown {r.blowdown}"
                )

            readings_block = "\n".join(readings_lines)
            diagnosis = req.latestDiagnosis or "(No diagnosis generated yet.)"

            prompt = CHAT_WITH_READINGS.format(
                readings_block=readings_block,
                diagnosis=diagnosis,
                question=req.message,
                context=context,
            )
        else:
            prompt = CHAT_WITHOUT_READINGS.format(
                question=req.message,
                context=context,
            )

        response = client.messages.create(
            model="claude-haiku-4-5-20251001",
            max_tokens=600,
            messages=[{"role": "user", "content": prompt}],
        )

        answer = response.content[0].text.strip()

        return {
            "answer": answer,
            "pages": sorted(all_pages, key=lambda x: int(x) if x.isdigit() else 0),
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Chat error: {str(e)}")