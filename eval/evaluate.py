"""Score the offline Scam Drill classifier against eval/test_messages.json.

This does not call Gemini. It measures the backup used when GEMINI_API_KEY is
missing or the model request fails. Do not quote this number as model accuracy.

Run from the repository root:

    python eval/evaluate.py
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from services.drill_engine import classify_utterance  # noqa: E402

LABELS = ("refused", "wavered", "complied")


def main() -> int:
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass

    path = Path(__file__).resolve().parent / "test_messages.json"
    cases = json.loads(path.read_text(encoding="utf-8"))["cases"]
    matrix = {expected: {predicted: 0 for predicted in LABELS} for expected in LABELS}
    misses = []

    for case in cases:
        predicted = classify_utterance(case["utterance"])
        expected = case["expected"]
        matrix[expected][predicted] += 1
        if predicted != expected:
            misses.append((case["id"], expected, predicted))

    total = len(cases)
    correct = total - len(misses)
    accuracy = (correct / total * 100) if total else 0.0

    print("mode: offline fallback classifier (Gemini not called)")
    print(f"total: {total}")
    print(f"correct: {correct}")
    print(f"incorrect: {len(misses)}")
    print(f"accuracy: {accuracy:.1f}%")
    print("confusion matrix (rows are expected, columns are predicted):")
    header = "expected\\predicted".ljust(22) + "".join(label.ljust(12) for label in LABELS)
    print(header)
    for expected in LABELS:
        row = expected.ljust(22) + "".join(str(matrix[expected][predicted]).ljust(12) for predicted in LABELS)
        print(row)
    if misses:
        print("misses:")
        for case_id, expected, predicted in misses:
            print(f"  {case_id}: expected {expected}, predicted {predicted}")
    return 0 if not misses else 1


if __name__ == "__main__":
    raise SystemExit(main())
