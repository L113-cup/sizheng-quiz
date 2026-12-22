import json
import re
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path


SOURCE = Path("答案-新思想慕课测验(1).docx")
OUTPUT = Path("question-bank.js")
W_NS = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
SECTION_RE = re.compile(r"^(导论|第[一二三四五六七八九十百]+章)$")
QUESTION_RE = re.compile(r"^(\d+)[．.、](.+)$")
OPTION_RE = re.compile(r"^([ABCD])[．.、](.+)$")
ANSWER_RE = re.compile(r"^【答案：([ABCD])】$")


def paragraphs_from_docx(path):
    with zipfile.ZipFile(path) as archive:
        root = ET.fromstring(archive.read("word/document.xml"))
    for paragraph in root.findall(".//w:body/w:p", W_NS):
        text = "".join(node.text or "" for node in paragraph.findall(".//w:t", W_NS))
        yield text.strip()


def parse_questions(paragraphs):
    chapter = None
    current = None
    questions = []
    for paragraph in paragraphs:
        if not paragraph:
            continue
        if chapter and paragraph.startswith("附录A"):
            break
        if SECTION_RE.match(paragraph):
            chapter = paragraph
            continue
        question_match = QUESTION_RE.match(paragraph)
        if question_match and chapter:
            if current:
                raise ValueError(f"Question without answer before {paragraph}")
            current = {
                "chapter": chapter,
                "number": int(question_match.group(1)),
                "prompt": question_match.group(2),
                "options": [],
            }
            continue
        option_match = OPTION_RE.match(paragraph)
        if option_match and current:
            current["options"].append({"key": option_match.group(1), "text": option_match.group(2)})
            continue
        answer_match = ANSWER_RE.match(paragraph)
        if answer_match and current:
            current["answer"] = answer_match.group(1)
            if len(current["options"]) != 4:
                raise ValueError(f"Expected 4 options for {current['chapter']} {current['number']}")
            questions.append(current)
            current = None
            continue
        if current:
            # Word may split the prompt or an option into several paragraphs.
            if current["options"]:
                current["options"][-1]["text"] += "\n" + paragraph
            else:
                current["prompt"] += "\n" + paragraph
    if current:
        raise ValueError("Last question has no answer")
    return questions


def main():
    questions = parse_questions(paragraphs_from_docx(SOURCE))
    if len(questions) != 180:
        raise ValueError(f"Expected 180 questions, found {len(questions)}")
    payload = json.dumps(questions, ensure_ascii=False, separators=(",", ":"))
    OUTPUT.write_text("window.QUESTION_BANK = " + payload + ";\n", encoding="utf-8")
    print(f"Wrote {len(questions)} questions to {OUTPUT}")


if __name__ == "__main__":
    main()
