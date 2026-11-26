"""Try the AI advert reader from the command line, without the API.

    cd backend
    python ../pipeline/extract_rules.py                 # uses the built-in sample advert
    python ../pipeline/extract_rules.py my_advert.txt   # or your own advert text file

Needs Ollama running with the model in OLLAMA_MODEL (default llama3.2:3b).
The real logic lives in backend/app/extraction.py; the API uses it at POST /admin/extract.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))
from app.extraction import ExtractionError, extract, ollama_llm  # noqa: E402

SAMPLE = """Lumo Bank (fictional) IT Graduate Programme 2027, Johannesburg, Gauteng.
Open to unemployed graduates with a degree in IT, Computer Science or Information Systems and an
average of 65% or above. Applicants must be under 30 and must not have been on a graduate programme
before. Attach your CV, a certified ID copy and your academic record.
Closing date: 20 November 2026."""


def main() -> None:
    advert = Path(sys.argv[1]).read_text(encoding="utf-8") if len(sys.argv) > 1 else SAMPLE
    print("Reading the advert with the local AI (the first run can take 30 seconds)...\n")
    try:
        ex, rules, warnings = extract(advert, ollama_llm)
    except ExtractionError as exc:
        print("Error:", exc)
        sys.exit(1)
    print(f"{ex.title} | {ex.organisation} | {ex.type} | closes {ex.closes_on}")
    print("\nRules:")
    for r in rules:
        print(f"  {r['field']:32} {r['operator']:8} {json.dumps(r['value']):40} confidence {r['confidence']}")
    print("\nDocuments:", ", ".join(ex.documents) or "none")
    print("Asks for a fee:", ex.asks_for_fee)
    if warnings:
        print("\nCheck these:")
        for w in warnings:
            print("  -", w)


if __name__ == "__main__":
    main()
