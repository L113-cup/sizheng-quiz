import unittest

from generate_bank import QUESTION_RE, SECTION_RE, SOURCE, paragraphs_from_docx, parse_questions


class ParseQuestionsTests(unittest.TestCase):
    def parse_question(self, prompt_lines, option_lines=None):
        return parse_questions([
            "第一章",
            *prompt_lines,
            *(option_lines or ["A．①", "B．②", "C．③", "D．④"]),
            "【答案：B】",
        ])[0]

    def test_prompt_continuation_paragraphs_are_preserved(self):
        question = self.parse_question([
            "6．题干（　）。", "①第一条", "②第二条", "③第三条",
            "④第四条", "⑤第五条。",
        ])
        self.assertEqual(
            question["prompt"],
            "题干（　）。\n①第一条\n②第二条\n③第三条\n④第四条\n⑤第五条。",
        )
        self.assertEqual(question["answer"], "B")
        self.assertEqual(len(question["options"]), 4)

    def test_option_continuation_is_attached_to_the_option(self):
        question = self.parse_question(
            ["1．题干"],
            ["A．第一行", "第二行", "B．乙", "C．丙", "D．丁"],
        )
        self.assertEqual(question["prompt"], "题干")
        self.assertEqual(question["options"][0]["text"], "第一行\n第二行")

    def test_blank_paragraphs_do_not_add_empty_lines(self):
        question = self.parse_question(["1．题干", "", "①说明", ""])
        self.assertEqual(question["prompt"], "题干\n①说明")

    def test_question_boundary_does_not_mix_prompts(self):
        questions = parse_questions([
            "第一章", "1．第一题", "①说明",
            "A．甲", "B．乙", "C．丙", "D．丁", "【答案：B】",
            "2．第二题", "②说明",
            "A．甲", "B．乙", "C．丙", "D．丁", "【答案：A】",
        ])
        self.assertEqual([q["prompt"] for q in questions], ["第一题\n①说明", "第二题\n②说明"])

    @unittest.skipUnless(SOURCE.exists(), "Original Word file is only stored locally")
    def test_first_chapter_continuations_match_the_word_file(self):
        questions = parse_questions(paragraphs_from_docx(SOURCE))
        self.assertEqual(len(questions), 180)
        chapter = [q for q in questions if q["chapter"] == "第一章"]
        self.assertEqual(len(chapter), 10)
        self.assertEqual([len(q["prompt"].splitlines()) for q in chapter], [1, 1, 1, 1, 1, 6, 5, 5, 5, 5])
        self.assertIn("⑤在对中华文明5000多年的传承发展中得来的。", chapter[5]["prompt"])
        self.assertEqual([q["answer"] for q in chapter], list("BAAACBCCDD"))

    @unittest.skipUnless(SOURCE.exists(), "Original Word file is only stored locally")
    def test_all_question_text_matches_the_word_file(self):
        paragraphs = list(paragraphs_from_docx(SOURCE))
        source_blocks = []
        chapter = None
        block = None
        for paragraph in paragraphs:
            if chapter and paragraph.startswith("附录A"):
                break
            if SECTION_RE.match(paragraph):
                chapter = paragraph
                block = None
                continue
            match = QUESTION_RE.match(paragraph)
            if chapter and match:
                block = [match.group(2)]
                source_blocks.append(block)
            elif block is not None and paragraph:
                block.append(paragraph)

        questions = parse_questions(paragraphs)
        self.assertEqual(len(source_blocks), len(questions))
        for question, source_lines in zip(questions, source_blocks):
            with self.subTest(chapter=question["chapter"], number=question["number"]):
                text = "\n".join([
                    question["prompt"],
                    *(f"{option['key']}．{option['text']}" for option in question["options"]),
                    f"【答案：{question['answer']}】",
                ])
                self.assertEqual(text, "\n".join(source_lines))


if __name__ == "__main__":
    unittest.main()
