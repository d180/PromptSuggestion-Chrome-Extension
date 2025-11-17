// ====== CONFIG ======
const MCP_ENDPOINT = "http://localhost:3333/dev/analyze";
const MESSAGE_WINDOW = 4; // last ~4 turns (user+assistant pairs)

// ====== UTIL: watch DOM for new messages ======
const observer = new MutationObserver(() => {
  try {
    injectButtonsIntoAssistantMessages();
  } catch (e) {
    console.error("[SmartDislike] Error in mutation observer:", e);
  }
});

observer.observe(document.documentElement, {
  childList: true,
  subtree: true,
});

// Initial run after a short delay
setTimeout(() => {
  injectButtonsIntoAssistantMessages();
}, 3000);

// ====== MAIN: inject Smart Dislike buttons ======
function injectButtonsIntoAssistantMessages() {
  // ChatGPT messages usually have data-message-author-role
  const assistantBlocks = document.querySelectorAll(
    '[data-message-author-role="assistant"]'
  );

  assistantBlocks.forEach((block) => {
    if (block.querySelector(".smart-dislike-btn")) return; // already added

    // Try to find a footer/actions row; fall back to block itself
    const footer =
      block.querySelector("footer") ||
      block.querySelector('[data-testid*="feedback"]') ||
      block;

    const btn = document.createElement("button");
    btn.textContent = "💡 Smart Dislike";
    btn.className =
      "smart-dislike-btn text-xs px-2 py-1 rounded border border-gray-400 ml-2";
    btn.style.cursor = "pointer";

    btn.addEventListener("click", () => {
      handleSmartDislikeClick(block);
    });

    footer.appendChild(btn);
  });
}

// ====== Gather recent messages from the DOM ======
function getRecentMessages() {
  const nodes = Array.from(
    document.querySelectorAll('[data-message-author-role]')
  );

  const messages = nodes.map((el) => {
    const role = el.getAttribute("data-message-author-role");
    const text = extractPlainTextFromMessage(el);
    return {
      role,
      content: text,
    };
  });

  // Keep a small sliding window (roughly last N turns)
  const trimmed = messages.slice(-MESSAGE_WINDOW * 2);
  return trimmed;
}

function extractPlainTextFromMessage(el) {
  const clone = el.cloneNode(true);
  // Remove buttons/footers to avoid polluting text
  clone.querySelectorAll("button, footer").forEach((n) => n.remove());
  return clone.innerText.trim();
}

// ====== Handle Smart Dislike click ======
async function handleSmartDislikeClick(assistantBlock) {
  try {
    const messages = getRecentMessages();

    const userComment = prompt(
      "Optional: Why didn't you like this answer? (press Cancel to skip)"
    );

    showOverlay("Analyzing dislike...");

    const payload = {
      messages,
      user_comment: userComment || undefined,
    };

    const res = await fetch(MCP_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      throw new Error(`Server error: ${res.status}`);
    }

    const data = await res.json();
    console.log("[SmartDislike] MCP response:", data);

    const suggested = data.suggested_prompt || "(No suggestion returned)";
    const alternatives = data.alternatives || [];

    showSuggestionUI({ suggested, alternatives });
  } catch (err) {
    console.error("[SmartDislike] Error:", err);
    showOverlay("Error analyzing dislike. Check console for details.", true);
  }
}

// ====== UI: overlay with suggested prompt ======
let overlayEl = null;

function showOverlay(message, isError = false) {
  if (!overlayEl) {
    overlayEl = document.createElement("div");
    overlayEl.style.position = "fixed";
    overlayEl.style.bottom = "16px";
    overlayEl.style.right = "16px";
    overlayEl.style.zIndex = "999999";
    overlayEl.style.maxWidth = "320px";
    overlayEl.style.padding = "10px 12px";
    overlayEl.style.borderRadius = "8px";
    overlayEl.style.boxShadow = "0 2px 8px rgba(0,0,0,0.2)";
    overlayEl.style.fontSize = "12px";
    overlayEl.style.background = "#ffffff";
    overlayEl.style.color = "#111827";
    overlayEl.style.border = "1px solid #d1d5db";
    document.body.appendChild(overlayEl);
  }
  overlayEl.innerHTML = "";
  const msg = document.createElement("div");
  msg.textContent = message;
  msg.style.color = isError ? "#b91c1c" : "#111827";
  overlayEl.appendChild(msg);
}

function showSuggestionUI({ suggested, alternatives }) {
  if (!overlayEl) {
    showOverlay("");
  }
  overlayEl.innerHTML = "";

  const title = document.createElement("div");
  title.textContent = "Smart Dislike suggestion:";
  title.style.fontWeight = "600";
  title.style.marginBottom = "6px";

  const textarea = document.createElement("textarea");
  textarea.value = suggested;
  textarea.style.width = "100%";
  textarea.style.height = "80px";
  textarea.style.fontSize = "12px";
  textarea.style.marginBottom = "6px";

  const btnRow = document.createElement("div");
  btnRow.style.display = "flex";
  btnRow.style.gap = "6px";

  const useBtn = document.createElement("button");
  useBtn.textContent = "Use as prompt";
  useBtn.style.flex = "1";
  useBtn.style.padding = "4px 6px";
  useBtn.style.fontSize = "12px";
  useBtn.style.borderRadius = "6px";
  useBtn.style.border = "1px solid #4b5563";
  useBtn.style.cursor = "pointer";
  useBtn.addEventListener("click", () => {
    insertPromptIntoChat(textarea.value);

    // 🔥 Auto-close overlay after using the prompt
    if (overlayEl) {
      overlayEl.remove();
      overlayEl = null;
    }
  });

  const closeBtn = document.createElement("button");
  closeBtn.textContent = "Close";
  closeBtn.style.padding = "4px 6px";
  closeBtn.style.fontSize = "12px";
  closeBtn.style.borderRadius = "6px";
  closeBtn.style.border = "1px solid #d1d5db";
  closeBtn.style.cursor = "pointer";
  closeBtn.addEventListener("click", () => {
    overlayEl.remove();
    overlayEl = null;
  });

  btnRow.appendChild(useBtn);
  btnRow.appendChild(closeBtn);

  overlayEl.appendChild(title);
  overlayEl.appendChild(textarea);

  if (alternatives && alternatives.length > 0) {
    const altTitle = document.createElement("div");
    altTitle.textContent = "Other ideas:";
    altTitle.style.fontWeight = "500";
    altTitle.style.margin = "4px 0 2px 0";
    overlayEl.appendChild(altTitle);

    const altList = document.createElement("ul");
    altList.style.paddingLeft = "16px";
    altList.style.margin = "0";
    alternatives.forEach((alt) => {
      const li = document.createElement("li");
      li.textContent = alt;
      li.style.fontSize = "11px";
      li.style.cursor = "pointer";
      li.addEventListener("click", () => {
        textarea.value = alt;
      });
      altList.appendChild(li);
    });
    overlayEl.appendChild(altList);
  }

  overlayEl.appendChild(btnRow);
}

// ====== Insert prompt into ChatGPT input ======
function insertPromptIntoChat(promptText) {
  if (!promptText) return;
  const text = promptText.trim();
  if (!text) return;

  // Collect candidate inputs in the page
  const candidates = [];

  // 1) Common ChatGPT textarea selectors
  candidates.push(
    ...document.querySelectorAll('textarea[placeholder*="Send a message"]')
  );
  candidates.push(
    ...document.querySelectorAll('textarea[placeholder*="Message ChatGPT"]')
  );
  candidates.push(...document.querySelectorAll('textarea[name="prompt"]'));
  candidates.push(...document.querySelectorAll('textarea:not([disabled])'));

  // 2) Contenteditable composer-style divs
  candidates.push(
    ...document.querySelectorAll(
      'div[contenteditable="true"][data-testid*="composer"]'
    )
  );
  candidates.push(
    ...document.querySelectorAll(
      'div[contenteditable="true"][data-placeholder*="Send a message"]'
    )
  );
  candidates.push(...document.querySelectorAll('div[contenteditable="true"]'));

  // Filter to only visible ones (not display:none or hidden ancestors)
  const visibleCandidates = candidates.filter((el) => {
    const style = window.getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    return (
      style.display !== "none" &&
      style.visibility !== "hidden" &&
      rect.width > 0 &&
      rect.height > 0
    );
  });

  if (visibleCandidates.length === 0) {
    console.warn("[SmartDislike] No visible chat input found.");
    alert("Could not find ChatGPT input box. The UI may have changed.");
    return;
  }

  // Heuristic: the bottom-most visible candidate is likely the composer
  visibleCandidates.sort((a, b) => {
    const ra = a.getBoundingClientRect();
    const rb = b.getBoundingClientRect();
    return ra.top - rb.top;
  });

  const inputEl = visibleCandidates[visibleCandidates.length - 1];

  console.log("[SmartDislike] Using input element:", inputEl);

  // DEBUG: visually highlight the target element for a second
  const oldOutline = inputEl.style.outline;
  inputEl.style.outline = "2px solid #22c55e";
  setTimeout(() => {
    inputEl.style.outline = oldOutline;
  }, 1000);

  // Write the text
  if (inputEl.tagName.toLowerCase() === "textarea") {
    inputEl.value = text;
  } else {
    inputEl.innerText = text;
  }

  // Fire both generic Event and InputEvent so React notices
  try {
    inputEl.dispatchEvent(new Event("input", { bubbles: true }));
  } catch {}
  try {
    inputEl.dispatchEvent(
      new InputEvent("input", { bubbles: true, data: text })
    );
  } catch {}

  // Focus so user can press Enter or edit
  inputEl.focus();

  console.log("[SmartDislike] Inserted prompt into chat input.", {
    value:
      inputEl.tagName.toLowerCase() === "textarea"
        ? inputEl.value
        : inputEl.innerText,
  });
}
