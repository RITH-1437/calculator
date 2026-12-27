(() => {
  "use strict";

  const MAX_INPUT_DIGITS = 15;
  const MAX_HISTORY_ITEMS = 6;
  const THEME_STORAGE_KEY = "calc-theme";

  const OPERATOR_SYMBOLS = {
    "+": "+",
    "-": "−",
    "*": "×",
    "/": "÷",
  };

  const state = {
    current: "0",
    previous: null,
    operator: null,
    lastOperand: null,
    lastOperator: null,
    waitingForNext: false,
    expression: "",
    error: null,
    history: [],
  };

  const elements = {
    expression: document.getElementById("expression"),
    result: document.getElementById("result"),
    keypad: document.getElementById("keypad"),
    historyList: document.getElementById("history-list"),
    historyClear: document.getElementById("history-clear"),
    themeToggle: document.getElementById("theme-toggle"),
    themeIcon: document.getElementById("theme-icon"),
    themeLabel: document.getElementById("theme-label"),
  };

  function formatNumber(value) {
    if (!Number.isFinite(value)) {
      return null;
    }

    if (Object.is(value, -0) || value === 0) {
      return "0";
    }

    const rounded = Number(value.toPrecision(12));
    const abs = Math.abs(rounded);

    if (abs >= 1e12 || (abs > 0 && abs < 1e-9)) {
      return rounded.toExponential(6).replace(/\.?0+e/, "e");
    }

    return String(rounded);
  }

  function formatDisplayValue(raw) {
    if (raw.includes("e") || raw.includes("E")) {
      return raw;
    }

    const isNegative = raw.startsWith("-");
    const unsigned = isNegative ? raw.slice(1) : raw;
    const [integerPart, decimalPart] = unsigned.split(".");
    const formattedInt = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

    if (decimalPart !== undefined) {
      return `${isNegative ? "-" : ""}${formattedInt}.${decimalPart}`;
    }

    return `${isNegative ? "-" : ""}${formattedInt}`;
  }

  function compute(left, operator, right) {
    switch (operator) {
      case "+":
        return { value: left + right };
      case "-":
        return { value: left - right };
      case "*":
        return { value: left * right };
      case "/":
        if (right === 0) {
          return { error: "Cannot divide by zero" };
        }
        return { value: left / right };
      default:
        return { error: "Invalid operation" };
    }
  }

  function clearAll() {
    state.current = "0";
    state.previous = null;
    state.operator = null;
    state.lastOperand = null;
    state.lastOperator = null;
    state.waitingForNext = false;
    state.expression = "";
    state.error = null;
  }

  function resetFromError() {
    if (state.error !== null) {
      clearAll();
    }
  }

  function countDigits(str) {
    return str.replace(/[^0-9]/g, "").length;
  }

  function handleDigit(digit) {
    resetFromError();

    if (state.waitingForNext) {
      state.current = digit;
      state.waitingForNext = false;
      if (state.operator === null) {
        state.expression = "";
      }
      return;
    }

    if (countDigits(state.current) >= MAX_INPUT_DIGITS) {
      return;
    }

    if (state.current === "0") {
      state.current = digit;
    } else if (state.current === "-0") {
      state.current = `-${digit}`;
    } else {
      state.current += digit;
    }
  }

  function handleDecimal() {
    resetFromError();

    if (state.waitingForNext) {
      state.current = "0.";
      state.waitingForNext = false;
      if (state.operator === null) {
        state.expression = "";
      }
      return;
    }

    if (!state.current.includes(".")) {
      state.current += ".";
    }
  }

  function handleBackspace() {
    if (state.error !== null) {
      clearAll();
      return;
    }

    if (state.waitingForNext) {
      return;
    }

    if (state.current.length <= 1 || (state.current.length === 2 && state.current.startsWith("-"))) {
      state.current = "0";
    } else {
      state.current = state.current.slice(0, -1);
      if (state.current === "-") {
        state.current = "0";
      }
    }
  }

  function handleSignToggle() {
    resetFromError();

    if (state.current === "0" || state.current === "0.") {
      return;
    }

    if (state.current.startsWith("-")) {
      state.current = state.current.slice(1);
    } else {
      state.current = `-${state.current}`;
    }
  }

  function handlePercent() {
    resetFromError();

    const currentVal = Number(state.current);
    if (!Number.isFinite(currentVal)) {
      return;
    }

    let nextVal;
    if (state.previous !== null && (state.operator === "+" || state.operator === "-")) {
      nextVal = (state.previous * currentVal) / 100;
    } else {
      nextVal = currentVal / 100;
    }

    const formatted = formatNumber(nextVal);
    if (formatted === null) {
      state.error = "Result out of range";
      return;
    }

    state.current = formatted;
    state.waitingForNext = false;
  }

  function pushHistory(expressionText, resultRaw) {
    state.history.unshift({
      expression: expressionText,
      result: resultRaw,
    });

    if (state.history.length > MAX_HISTORY_ITEMS) {
      state.history.length = MAX_HISTORY_ITEMS;
    }
  }

  function handleOperator(nextOp) {
    resetFromError();

    const currentVal = Number(state.current);
    if (!Number.isFinite(currentVal)) {
      state.error = "Result out of range";
      return;
    }

    if (state.operator !== null && !state.waitingForNext) {
      const outcome = compute(state.previous, state.operator, currentVal);
      if (outcome.error) {
        state.error = outcome.error;
        state.expression = `${formatDisplayValue(String(state.previous))} ${OPERATOR_SYMBOLS[state.operator]} ${formatDisplayValue(state.current)} =`;
        state.previous = null;
        state.operator = null;
        return;
      }

      const formatted = formatNumber(outcome.value);
      if (formatted === null) {
        state.error = "Result out of range";
        state.previous = null;
        state.operator = null;
        return;
      }

      state.previous = Number(formatted);
      state.current = formatted;
    } else {
      state.previous = currentVal;
    }

    state.operator = nextOp;
    state.waitingForNext = true;
    state.expression = `${formatDisplayValue(formatNumber(state.previous) ?? "0")} ${OPERATOR_SYMBOLS[nextOp]}`;
  }

  function handleEquals() {
    if (state.error !== null) {
      clearAll();
      return;
    }

    let left;
    let operator;
    let right;

    if (state.operator !== null) {
      left = state.previous;
      operator = state.operator;
      right = Number(state.current);
      state.lastOperand = right;
      state.lastOperator = operator;
    } else if (state.lastOperator !== null && state.lastOperand !== null) {
      left = Number(state.current);
      operator = state.lastOperator;
      right = state.lastOperand;
    } else {
      return;
    }

    const leftText = formatDisplayValue(formatNumber(left) ?? "0");
    const rightText = formatDisplayValue(formatNumber(right) ?? "0");
    const exprText = `${leftText} ${OPERATOR_SYMBOLS[operator]} ${rightText} =`;

    const outcome = compute(left, operator, right);
    if (outcome.error) {
      state.error = outcome.error;
      state.expression = exprText;
      state.previous = null;
      state.operator = null;
      state.waitingForNext = true;
      return;
    }

    const formatted = formatNumber(outcome.value);
    if (formatted === null) {
      state.error = "Result out of range";
      state.expression = exprText;
      state.previous = null;
      state.operator = null;
      state.waitingForNext = true;
      return;
    }

    state.current = formatted;
    state.previous = null;
    state.operator = null;
    state.waitingForNext = true;
    state.expression = exprText;

    pushHistory(`${leftText} ${OPERATOR_SYMBOLS[operator]} ${rightText}`, formatted);
  }

  function renderHistory() {
    elements.historyList.textContent = "";

    if (state.history.length === 0) {
      const empty = document.createElement("span");
      empty.className = "history-empty";
      empty.textContent = "No recent calculations";
      elements.historyList.appendChild(empty);
      elements.historyClear.hidden = true;
      return;
    }

    elements.historyClear.hidden = false;

    for (const item of state.history) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "history-chip";
      btn.setAttribute("role", "listitem");
      btn.title = `Use ${formatDisplayValue(item.result)}`;
      btn.textContent = `${item.expression} = ${formatDisplayValue(item.result)}`;
      btn.addEventListener("click", () => {
        resetFromError();
        state.current = item.result;
        state.waitingForNext = false;
        render();
      });
      elements.historyList.appendChild(btn);
    }
  }

  function updateOperatorHighlight() {
    const opButtons = elements.keypad.querySelectorAll(".key-op");
    for (const btn of opButtons) {
      const isActive = state.operator === btn.dataset.value && state.waitingForNext && state.error === null;
      btn.classList.toggle("is-active", isActive);
    }
  }

  function render() {
    elements.expression.textContent = state.expression || "\u00A0";

    const resultEl = elements.result;
    resultEl.classList.remove("is-medium", "is-small", "is-error");

    if (state.error !== null) {
      resultEl.textContent = state.error;
      resultEl.classList.add("is-error");
    } else {
      const displayText = formatDisplayValue(state.current);
      resultEl.textContent = displayText;

      if (displayText.length > 14) {
        resultEl.classList.add("is-small");
      } else if (displayText.length > 10) {
        resultEl.classList.add("is-medium");
      }
    }

    updateOperatorHighlight();
    renderHistory();
  }

  function flashButton(keyMatch) {
    const btn = elements.keypad.querySelector(`[data-key="${CSS.escape(keyMatch)}"]`);
    if (!btn) {
      return;
    }
    btn.classList.add("is-pressed");
    window.setTimeout(() => btn.classList.remove("is-pressed"), 110);
  }

  elements.keypad.addEventListener("click", (event) => {
    const button = event.target.closest("button.key");
    if (!button) {
      return;
    }

    const { action, value } = button.dataset;

    switch (action) {
      case "digit":
        handleDigit(value);
        break;
      case "decimal":
        handleDecimal();
        break;
      case "operator":
        handleOperator(value);
        break;
      case "equals":
        handleEquals();
        break;
      case "clear":
        clearAll();
        break;
      case "backspace":
        handleBackspace();
        break;
      case "percent":
        handlePercent();
        break;
      case "sign":
        handleSignToggle();
        break;
      default:
        return;
    }

    render();
  });

  elements.historyClear.addEventListener("click", () => {
    state.history = [];
    render();
  });

  document.addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }

    const { key } = event;

    if (key >= "0" && key <= "9") {
      event.preventDefault();
      handleDigit(key);
      flashButton(key);
      render();
      return;
    }

    if (key === "." || key === ",") {
      event.preventDefault();
      handleDecimal();
      flashButton(".");
      render();
      return;
    }

    if (key === "+" || key === "-" || key === "*" || key === "/") {
      event.preventDefault();
      handleOperator(key);
      flashButton(key);
      render();
      return;
    }

    if (key === "x" || key === "X") {
      event.preventDefault();
      handleOperator("*");
      flashButton("*");
      render();
      return;
    }

    if (key === "Enter" || key === "=") {
      event.preventDefault();
      handleEquals();
      flashButton("Enter");
      render();
      return;
    }

    if (key === "Backspace") {
      event.preventDefault();
      handleBackspace();
      flashButton("Backspace");
      render();
      return;
    }

    if (key === "Escape" || key === "Delete" || key === "c" || key === "C") {
      event.preventDefault();
      clearAll();
      flashButton("Escape");
      render();
      return;
    }

    if (key === "%") {
      event.preventDefault();
      handlePercent();
      flashButton("%");
      render();
    }
  });

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    const isDark = theme === "dark";
    elements.themeIcon.textContent = isDark ? "☾" : "☀";
    elements.themeLabel.textContent = isDark ? "Dark" : "Light";
    elements.themeToggle.setAttribute("aria-pressed", String(isDark));
  }

  function initTheme() {
    let saved = null;
    try {
      saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    } catch {
      saved = null;
    }

    const prefersDark =
      window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    applyTheme(saved === "dark" || saved === "light" ? saved : prefersDark ? "dark" : "light");
  }

  elements.themeToggle.addEventListener("click", () => {
    const currentTheme = document.documentElement.getAttribute("data-theme");
    const nextTheme = currentTheme === "dark" ? "light" : "dark";
    applyTheme(nextTheme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
      // Ignore storage errors in restricted browsing modes.
    }
  });

  initTheme();
  render();
})();
