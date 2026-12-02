"""
One-time script to OCR the boiler manual into a clean text file.
Uses pypdf for text-extractable pages, Claude Haiku vision for scanned pages.
"""

import os
import base64
import io
import time
from pathlib import Path
from anthropic import Anthropic
from dotenv import load_dotenv
from pypdf import PdfReader

load_dotenv()

client = Anthropic(api_key=os.getenv("ANTHROPIC_API_KEY"))

PDF_PATH = "manual.pdf"
OUTPUT_PATH = "manual.txt"
MIN_TEXT_LENGTH = 50  # Pages with less text than this go to vision OCR

OCR_PROMPT = """Extract all text from this page of an industrial boiler manual.

Rules:
- Preserve the original structure (headings, tables, lists)
- Use plain text formatting (no markdown)
- Include section numbers and page references when visible
- For tables, format as: column1 | column2 | column3
- Skip page numbers, headers, footers
- If the page is blank or contains only images with no text, return: [BLANK PAGE]

Return only the extracted text, no commentary."""


def page_to_image_b64(page, pdf_reader, page_num):
    """Render a PDF page to a base64-encoded image using pypdf's image extraction."""
    # pypdf can extract embedded images; for full page rendering we need pdf2image normally
    # But Claude can read PDFs directly via the documents API too
    # Simpler: use Claude's PDF support directly, one page at a time
    return None  # We'll use a different approach below


def extract_with_vision(pdf_bytes, page_num):
    """Send a single PDF page to Claude as a document for OCR."""
    response = client.messages.create(
        model="claude-haiku-4-5-20251001",
        max_tokens=2000,
        messages=[
            {
                "role": "user",
                "content": [
                    {
                        "type": "document",
                        "source": {
                            "type": "base64",
                            "media_type": "application/pdf",
                            "data": base64.standard_b64encode(pdf_bytes).decode("utf-8"),
                        },
                    },
                    {"type": "text", "text": OCR_PROMPT},
                ],
            }
        ],
    )
    return response.content[0].text.strip()


def extract_single_page_pdf(reader, page_num):
    """Create a single-page PDF in memory containing just the given page."""
    from pypdf import PdfWriter
    writer = PdfWriter()
    writer.add_page(reader.pages[page_num])
    buffer = io.BytesIO()
    writer.write(buffer)
    return buffer.getvalue()


def main():
    if not Path(PDF_PATH).exists():
        print(f"ERROR: {PDF_PATH} not found in {os.getcwd()}")
        return

    reader = PdfReader(PDF_PATH)
    total_pages = len(reader.pages)
    print(f"Loaded manual: {total_pages} pages")

    output_lines = []
    text_pages = 0
    vision_pages = 0
    blank_pages = 0
    failed_pages = []

    for i in range(total_pages):
        try:
            # Try direct text extraction first
            text = reader.pages[i].extract_text().strip()

            if len(text) >= MIN_TEXT_LENGTH:
                # Direct extraction worked
                output_lines.append(f"\n\n=== PAGE {i+1} ===\n{text}")
                text_pages += 1
                print(f"Page {i+1}/{total_pages}: text-extracted ({len(text)} chars)")
            else:
                # Need vision OCR
                print(f"Page {i+1}/{total_pages}: sending to vision OCR...", end=" ", flush=True)
                pdf_bytes = extract_single_page_pdf(reader, i)
                vision_text = extract_with_vision(pdf_bytes, i)

                if "[BLANK PAGE]" in vision_text:
                    blank_pages += 1
                    print("blank")
                else:
                    output_lines.append(f"\n\n=== PAGE {i+1} ===\n{vision_text}")
                    vision_pages += 1
                    print(f"done ({len(vision_text)} chars)")

                time.sleep(0.5)  # Gentle on the API

        except Exception as e:
            print(f"Page {i+1}: FAILED - {str(e)[:100]}")
            failed_pages.append(i + 1)

    # Save the result
    full_text = "".join(output_lines)
    with open(OUTPUT_PATH, "w", encoding="utf-8") as f:
        f.write(full_text)

    print(f"\n--- DONE ---")
    print(f"Text-extracted pages: {text_pages}")
    print(f"Vision-OCR pages:     {vision_pages}")
    print(f"Blank pages:          {blank_pages}")
    print(f"Failed pages:         {len(failed_pages)} {failed_pages if failed_pages else ''}")
    print(f"Total characters:     {len(full_text):,}")
    print(f"Output saved to:      {OUTPUT_PATH}")


if __name__ == "__main__":
    main()