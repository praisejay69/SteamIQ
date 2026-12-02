"""
One-time script to chunk manual.txt and embed into Chroma.
Run after ocr_manual.py succeeds.
"""

import os
import re
from pathlib import Path
import chromadb
from chromadb.utils import embedding_functions

MANUAL_PATH = "manual.txt"
DB_PATH = "chroma_db"
COLLECTION_NAME = "thermax_manual"
CHUNK_SIZE = 800  # approx tokens, using char-based estimate (1 token ~= 4 chars)
CHUNK_OVERLAP = 100
CHARS_PER_TOKEN = 4


def chunk_text(text, chunk_size_chars, overlap_chars):
    """Split text into overlapping chunks, respecting page boundaries when possible."""
    chunks = []
    pages = re.split(r"=== PAGE (\d+) ===", text)

    current_chunk = ""
    current_pages = []

    for i in range(1, len(pages), 2):
        page_num = pages[i]
        page_content = pages[i + 1].strip() if i + 1 < len(pages) else ""

        if len(current_chunk) + len(page_content) > chunk_size_chars and current_chunk:
            chunks.append({
                "text": current_chunk.strip(),
                "pages": ",".join(current_pages),
            })
            overlap = current_chunk[-overlap_chars:] if len(current_chunk) > overlap_chars else current_chunk
            current_chunk = overlap + "\n\n"
            current_pages = []

        current_chunk += f"\n[Page {page_num}]\n{page_content}\n"
        current_pages.append(page_num)

        while len(current_chunk) > chunk_size_chars * 1.5:
            cut = current_chunk[:chunk_size_chars]
            chunks.append({
                "text": cut.strip(),
                "pages": ",".join(current_pages),
            })
            current_chunk = current_chunk[chunk_size_chars - overlap_chars:]

    if current_chunk.strip():
        chunks.append({
            "text": current_chunk.strip(),
            "pages": ",".join(current_pages),
        })

    return chunks


def main():
    if not Path(MANUAL_PATH).exists():
        print(f"ERROR: {MANUAL_PATH} not found")
        return

    print("Loading manual text...")
    with open(MANUAL_PATH, "r", encoding="utf-8") as f:
        text = f.read()

    chunk_size_chars = CHUNK_SIZE * CHARS_PER_TOKEN
    overlap_chars = CHUNK_OVERLAP * CHARS_PER_TOKEN

    print(f"Chunking ({CHUNK_SIZE} tokens, {CHUNK_OVERLAP} overlap)...")
    chunks = chunk_text(text, chunk_size_chars, overlap_chars)
    print(f"Created {len(chunks)} chunks")
    print(f"Avg chunk size: {sum(len(c['text']) for c in chunks) // len(chunks)} chars")

    print("\nLoading Chroma's default embedding model (downloads ~80MB from AWS S3)...")
    embed_fn = embedding_functions.DefaultEmbeddingFunction()

    print("Initializing Chroma...")
    chroma_client = chromadb.PersistentClient(path=DB_PATH)

    try:
        chroma_client.delete_collection(COLLECTION_NAME)
        print("Deleted existing collection")
    except Exception:
        pass

    collection = chroma_client.create_collection(
        name=COLLECTION_NAME,
        embedding_function=embed_fn,
    )

    print(f"Embedding {len(chunks)} chunks (this takes 1-3 minutes)...")
    collection.add(
        ids=[f"chunk_{i}" for i in range(len(chunks))],
        documents=[c["text"] for c in chunks],
        metadatas=[{"pages": c["pages"]} for c in chunks],
    )

    print(f"\n--- DONE ---")
    print(f"Indexed {collection.count()} chunks into Chroma")
    print(f"Database stored at: {DB_PATH}/")


if __name__ == "__main__":
    main()