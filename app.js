(function () {
  const STORAGE_KEY = "sizheng-study-progress-v1";
  const questions = window.QUESTION_BANK || [];
  const chapterOrder = [];
  const questionsByChapter = new Map();

  questions.forEach((question, index) => {
    question.globalIndex = index;
    if (!questionsByChapter.has(question.chapter)) {
      questionsByChapter.set(question.chapter, []);
      chapterOrder.push(question.chapter);
    }
    questionsByChapter.get(question.chapter).push(question);
  });

  const elements = {
    headerProgress: document.getElementById("headerProgress"),
    progressCount: document.getElementById("progressCount"),
    progressPercent: document.getElementById("progressPercent"),
    progressBar: document.getElementById("progressBar"),
    progressNote: document.getElementById("progressNote"),
    wrongCount: document.getElementById("wrongCount"),
    chapterList: document.getElementById("chapterList"),
    breadcrumb: document.getElementById("breadcrumb"),
    contentKicker: document.getElementById("contentKicker"),
    questionIndex: document.getElementById("questionIndex"),
    questionPanel: document.getElementById("questionPanel"),
    normalModeButton: document.getElementById("normalModeButton"),
    reviewModeButton: document.getElementById("reviewModeButton"),
    resetButton: document.getElementById("resetButton"),
  };

  const defaultState = {
    mode: "normal",
    screen: "question",
    normalIndex: 0,
    reviewIndex: 0,
    resultChapter: null,
    answered: {},
    wrong: [],
    reviewSession: {},
  };

  let state = loadState();

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (!saved) return { ...defaultState };
      return {
        ...defaultState,
        ...saved,
        answered: saved.answered || {},
        wrong: Array.isArray(saved.wrong) ? saved.wrong : [],
        reviewSession: saved.reviewSession || {},
      };
    } catch {
      return { ...defaultState };
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function chapterLabel(chapter) {
    return chapter === "导论" ? "导论" : chapter;
  }

  function getReviewQuestions() {
    const wrongSet = new Set(state.wrong);
    return questions.filter((question) => wrongSet.has(question.globalIndex));
  }

  function getActiveQuestions() {
    return state.mode === "review" ? getReviewQuestions() : questions;
  }

  function getActiveIndex() {
    return state.mode === "review" ? state.reviewIndex : state.normalIndex;
  }

  function getActiveQuestion() {
    const activeQuestions = getActiveQuestions();
    const activeIndex = getActiveIndex();
    if (!activeQuestions.length || activeIndex >= activeQuestions.length) return null;
    return activeQuestions[activeIndex];
  }

  function getSelectedAnswer(question) {
    if (!question) return null;
    if (state.mode === "review") return state.reviewSession[question.globalIndex] || null;
    return state.answered[question.globalIndex] || null;
  }

  function getCompletedCount() {
    return Object.keys(state.answered).filter((index) => state.answered[index]).length;
  }

  function getChapterCompletedCount(chapter) {
    return (questionsByChapter.get(chapter) || []).filter((question) => state.answered[question.globalIndex]).length;
  }

  function renderProgress() {
    const completed = getCompletedCount();
    const percent = Math.round((completed / Math.max(questions.length, 1)) * 100);
    elements.progressCount.textContent = `${completed} / ${questions.length}`;
    elements.progressPercent.textContent = `${percent}%`;
    elements.progressBar.style.width = `${percent}%`;
    elements.wrongCount.textContent = state.wrong.length;
    elements.headerProgress.textContent = state.mode === "review" ? `${state.wrong.length} 道错题待重练` : `${percent}% 已完成`;
    elements.progressNote.textContent = state.mode === "review"
      ? (state.wrong.length ? "把错题再走一遍，巩固薄弱点" : "还没有错题，继续保持")
      : (completed ? "进度已保存在本机" : "按题库顺序开始复习");
  }

  function renderModeButtons() {
    elements.normalModeButton.classList.toggle("active", state.mode === "normal");
    elements.reviewModeButton.classList.toggle("active", state.mode === "review");
  }

  function renderChapterList() {
    const active = getActiveQuestion();
    const currentChapter = state.screen === "chapterResult" ? state.resultChapter : (active ? active.chapter : state.resultChapter);
    elements.chapterList.innerHTML = chapterOrder.map((chapter) => {
      const chapterQuestions = questionsByChapter.get(chapter) || [];
      const completed = getChapterCompletedCount(chapter);
      const current = currentChapter === chapter;
      return `<button type="button" class="chapter-row ${current ? "current" : ""} ${completed === chapterQuestions.length ? "done" : ""}" data-chapter="${chapter}" ${current ? 'aria-current="step"' : ""}>
        <span class="chapter-marker" aria-hidden="true"></span>
        <span class="chapter-name">${chapterLabel(chapter)}</span>
        <span class="chapter-progress">${completed}/${chapterQuestions.length}</span>
      </button>`;
    }).join("");
    elements.chapterList.querySelectorAll("[data-chapter]").forEach((button) => {
      button.addEventListener("click", () => jumpToChapter(button.dataset.chapter));
    });
  }

  function jumpToChapter(chapter) {
    const chapterQuestions = questionsByChapter.get(chapter) || [];
    if (!chapterQuestions.length) return;
    state.mode = "normal";
    state.screen = "question";
    state.resultChapter = null;
    state.normalIndex = chapterQuestions[0].globalIndex;
    saveState();
    renderQuestion();
    const mainContent = document.getElementById("mainContent");
    window.scrollTo({ top: Math.max(mainContent.getBoundingClientRect().top + window.scrollY - 20, 0), behavior: "smooth" });
  }

  function ensureQuestionPanel() {
    if (document.getElementById("questionPrompt")) return;
    elements.questionPanel.innerHTML = `<div class="question-panel-header"><span class="question-tag">单选题</span><span class="question-status" id="questionStatus">待作答</span></div><h2 id="questionPrompt"></h2><div class="options-list" id="optionsList"></div><div class="answer-feedback" id="answerFeedback" hidden></div><div class="question-actions" id="questionActions"></div>`;
  }

  function getQuestionElements() {
    return {
      prompt: document.getElementById("questionPrompt"),
      status: document.getElementById("questionStatus"),
      options: document.getElementById("optionsList"),
      feedback: document.getElementById("answerFeedback"),
      actions: document.getElementById("questionActions"),
    };
  }

  function renderQuestion() {
    renderModeButtons();
    renderProgress();
    renderChapterList();

    if (state.mode === "normal" && state.normalIndex >= questions.length) state.screen = "finished";
    if (state.screen === "chapterResult") return renderChapterResult();
    if (state.screen === "reviewResult") return renderReviewResult();
    if (state.screen === "finished") return renderFinished();

    const activeQuestions = getActiveQuestions();
    const question = getActiveQuestion();
    if (!question) return renderEmptyReview();
    ensureQuestionPanel();
    const { prompt, status, options, feedback, actions } = getQuestionElements();
    const selected = getSelectedAnswer(question);
    const hasAnswered = selected !== null;
    const questionPosition = getActiveIndex() + 1;
    elements.breadcrumb.textContent = `${chapterLabel(question.chapter)} · 第 ${question.number} 题`;
    elements.contentKicker.textContent = state.mode === "review" ? "错题重练" : "按题库顺序";
    elements.questionIndex.textContent = `${String(questionPosition).padStart(2, "0")} / ${activeQuestions.length}`;
    prompt.textContent = question.prompt;
    status.textContent = hasAnswered ? "已作答" : "待作答";
    status.classList.toggle("answered", hasAnswered);
    options.innerHTML = question.options.map((option) => {
      const isCorrect = hasAnswered && option.key === question.answer;
      const isSelected = selected === option.key;
      const isIncorrect = isSelected && option.key !== question.answer;
      let classes = "option-button";
      if (isSelected) classes += " selected";
      if (isCorrect) classes += " correct";
      if (isIncorrect) classes += " incorrect";
      return `<button type="button" class="${classes}" data-option="${option.key}" ${hasAnswered ? "disabled" : ""}>
        <span class="option-key">${option.key}</span>
        <span class="option-text">${option.text}</span>
      </button>`;
    }).join("");
    options.querySelectorAll("[data-option]").forEach((button) => {
      button.addEventListener("click", () => answerQuestion(button.dataset.option));
    });

    feedback.hidden = !hasAnswered;
    if (hasAnswered) {
      const isCorrect = selected === question.answer;
      const correctOption = question.options.find((option) => option.key === question.answer);
      const correctAnswerText = correctOption ? `${question.answer}．${correctOption.text}` : question.answer;
      feedback.className = `answer-feedback ${isCorrect ? "correct" : "incorrect"}`;
      feedback.innerHTML = isCorrect
        ? `<strong>回答正确</strong>正确答案是 ${correctAnswerText}，记住这个知识点后继续下一题。`
        : `<strong>回答错误</strong>正确答案是 ${correctAnswerText}，再看一遍选项后继续。`;
    }

    actions.innerHTML = hasAnswered
      ? `<button type="button" class="primary-button" id="nextButton">${state.mode === "review" && getActiveIndex() === activeQuestions.length - 1 ? "完成本轮" : "下一题"}</button>`
      : "";
    const nextButton = document.getElementById("nextButton");
    if (nextButton) nextButton.addEventListener("click", advanceQuestion);
  }

  function getChapterResult(chapter) {
    const chapterQuestions = questionsByChapter.get(chapter) || [];
    const correct = chapterQuestions.filter((question) => state.answered[question.globalIndex] === question.answer).length;
    return {
      chapter: chapterLabel(chapter),
      score: `${correct} / ${chapterQuestions.length}`,
      accuracy: Math.round((correct / Math.max(chapterQuestions.length, 1)) * 100),
    };
  }

  function renderChapterResult() {
    const result = getChapterResult(state.resultChapter);
    elements.breadcrumb.textContent = `${result.chapter} · 本章结果`;
    elements.contentKicker.textContent = "章节完成";
    elements.questionIndex.textContent = "完成";
    elements.questionPanel.innerHTML = `<div class="result-panel">
      <p class="result-kicker">章节完成</p>
      <h2>${result.chapter} 已完成</h2>
      <p>这一章的题目已经全部走完，保持节奏，继续下一章。</p>
      <div class="result-stats">
        <div class="result-stat"><span>得分</span><strong>${result.score}</strong></div>
        <div class="result-stat"><span>正确率</span><strong>${result.accuracy}%</strong></div>
      </div>
      <button type="button" class="primary-button" id="continueButton">${state.normalIndex >= questions.length - 1 ? "查看完成情况" : "继续下一章"}</button>
    </div>`;
    document.getElementById("continueButton").addEventListener("click", continueAfterChapter);
  }

  function renderReviewResult() {
    const keys = Object.keys(state.reviewSession);
    const correct = keys.filter((index) => state.reviewSession[index] === questions[Number(index)].answer).length;
    const total = keys.length;
    const accuracy = Math.round((correct / Math.max(total, 1)) * 100);
    elements.breadcrumb.textContent = "错题重练 · 本轮结果";
    elements.contentKicker.textContent = "错题重练";
    elements.questionIndex.textContent = "完成";
    elements.questionPanel.innerHTML = `<div class="result-panel">
      <p class="result-kicker">本轮完成</p>
      <h2>错题再走了一遍</h2>
      <p>继续按顺序复习，错题会保存在本机，方便反复巩固。</p>
      <div class="result-stats">
        <div class="result-stat"><span>得分</span><strong>${correct} / ${total}</strong></div>
        <div class="result-stat"><span>正确率</span><strong>${accuracy}%</strong></div>
      </div>
      <button type="button" class="primary-button" id="returnNormalButton">回到按顺序复习</button>
    </div>`;
    document.getElementById("returnNormalButton").addEventListener("click", () => switchMode("normal"));
  }

  function renderFinished() {
    const completed = getCompletedCount();
    elements.breadcrumb.textContent = "全部题目 · 已完成";
    elements.contentKicker.textContent = "复习完成";
    elements.questionIndex.textContent = `${questions.length} / ${questions.length}`;
    elements.questionPanel.innerHTML = `<div class="result-panel">
      <p class="result-kicker">题库完成</p>
      <h2>180 道题都走完了</h2>
      <p>当前进度已保存在本机。你可以继续重练错题，或者从头再复习一遍。</p>
      <div class="result-stats">
        <div class="result-stat"><span>已完成</span><strong>${completed} / ${questions.length}</strong></div>
        <div class="result-stat"><span>错题数</span><strong>${state.wrong.length}</strong></div>
      </div>
      <button type="button" class="primary-button" id="restartButton">从头再练</button>
    </div>`;
    document.getElementById("restartButton").addEventListener("click", () => {
      state.normalIndex = 0;
      state.screen = "question";
      state.resultChapter = null;
      saveState();
      renderQuestion();
    });
  }

  function renderEmptyReview() {
    elements.breadcrumb.textContent = "错题重练";
    elements.contentKicker.textContent = "当前没有错题";
    elements.questionIndex.textContent = "—";
    elements.questionPanel.innerHTML = `<div class="empty-state"><p class="result-kicker">错题本</p><h2>还没有需要重练的题目</h2><p>先按顺序完成题目，答错的题会自动出现在这里。</p></div>`;
  }

  function answerQuestion(answer) {
    const question = getActiveQuestion();
    if (!question || getSelectedAnswer(question) !== null) return;
    state.answered[question.globalIndex] = answer;
    if (state.mode === "review") state.reviewSession[question.globalIndex] = answer;
    if (answer !== question.answer && !state.wrong.includes(question.globalIndex)) state.wrong.push(question.globalIndex);
    saveState();
    renderQuestion();
  }

  function advanceQuestion() {
    const question = getActiveQuestion();
    if (!question) return;
    if (state.mode === "review") {
      const selected = getSelectedAnswer(question);
      if (selected === question.answer) state.wrong = state.wrong.filter((index) => index !== question.globalIndex);
      const remaining = getReviewQuestions();
      if (!remaining.length || state.reviewIndex >= remaining.length - 1) {
        state.screen = "reviewResult";
        saveState();
        renderQuestion();
        return;
      }
      state.reviewIndex += 1;
      saveState();
      renderQuestion();
      return;
    }

    const nextQuestion = questions[question.globalIndex + 1];
    if (!nextQuestion || nextQuestion.chapter !== question.chapter) {
      state.resultChapter = question.chapter;
      state.screen = "chapterResult";
      saveState();
      renderQuestion();
      return;
    }
    state.normalIndex += 1;
    saveState();
    renderQuestion();
  }

  function continueAfterChapter() {
    const chapterQuestions = questionsByChapter.get(state.resultChapter) || [];
    const lastQuestion = chapterQuestions[chapterQuestions.length - 1];
    if (!lastQuestion || lastQuestion.globalIndex >= questions.length - 1) {
      state.normalIndex = questions.length;
      state.screen = "finished";
    } else {
      state.normalIndex = lastQuestion.globalIndex + 1;
      state.screen = "question";
    }
    state.resultChapter = null;
    saveState();
    renderQuestion();
  }

  function switchMode(mode) {
    state.mode = mode;
    state.screen = "question";
    state.resultChapter = null;
    if (mode === "review") {
      state.reviewIndex = 0;
      state.reviewSession = {};
    }
    saveState();
    ensureQuestionPanel();
    renderQuestion();
  }

  function resetProgress() {
    if (!window.confirm("确定清除本机保存的答题进度吗？")) return;
    state = { ...defaultState, answered: {}, wrong: [], reviewSession: {} };
    saveState();
    ensureQuestionPanel();
    renderQuestion();
  }

  elements.normalModeButton.addEventListener("click", () => switchMode("normal"));
  elements.reviewModeButton.addEventListener("click", () => switchMode("review"));
  elements.resetButton.addEventListener("click", resetProgress);

  renderQuestion();
})();
