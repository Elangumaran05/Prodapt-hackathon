document.addEventListener("DOMContentLoaded", () => {
  const transcriptInput = document.getElementById("transcriptInput");
  const analyzeBtn = document.getElementById("analyzeBtn");
  const inputError = document.getElementById("inputError");
  const loadingIndicator = document.getElementById("loadingIndicator");
  const errorMessage = document.getElementById("errorMessage");
  const errorText = document.getElementById("errorText");
  const resultsSection = document.getElementById("resultsSection");

  const summaryText = document.getElementById("summaryText");
  const toneBadge = document.getElementById("toneBadge");
  const toneValue = document.getElementById("toneValue");
  const keyDecisionsList = document.getElementById("keyDecisionsList");
  const actionItemsTableBody = document.getElementById("actionItemsTableBody");
  const emailTextarea = document.getElementById("emailTextarea");
  const copyEmailBtn = document.getElementById("copyEmailBtn");

  analyzeBtn.addEventListener("click", async () => {
    const transcript = transcriptInput.value.trim();

    // Reset previous states
    inputError.classList.add("hidden");
    errorMessage.classList.add("hidden");
    resultsSection.classList.add("hidden");

    // Validate input
    if (!transcript) {
      inputError.classList.remove("hidden");
      return;
    }

    // Show loading state
    loadingIndicator.classList.remove("hidden");
    analyzeBtn.disabled = true;

    try {
      const response = await fetch("http://localhost:3000/analyze", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ transcript }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || `Server responded with status ${response.status}`);
      }

      // Render Results
      renderResults(data);

      // Show results
      resultsSection.classList.remove("hidden");
    } catch (err) {
      console.error("Analysis failed:", err);
      errorText.textContent = err.message || "Failed to analyze transcript. Please try again.";
      errorMessage.classList.remove("hidden");
    } finally {
      loadingIndicator.classList.add("hidden");
      analyzeBtn.disabled = false;
    }
  });

  // Render parsed data into HTML sections
  function renderResults(data) {
    // 1. Summary
    summaryText.textContent = data.summary || "No summary provided.";

    // Overall Tone
    if (data.overall_tone) {
      toneValue.textContent = data.overall_tone;
      toneBadge.className = `badge badge-${data.overall_tone.toLowerCase()}`;
      toneBadge.classList.remove("hidden");
    } else {
      toneBadge.classList.add("hidden");
    }

    // 2. Key Decisions
    keyDecisionsList.innerHTML = "";
    if (Array.isArray(data.key_decisions) && data.key_decisions.length > 0) {
      data.key_decisions.forEach((decision) => {
        const li = document.createElement("li");
        li.textContent = decision;
        keyDecisionsList.appendChild(li);
      });
    } else {
      const li = document.createElement("li");
      li.textContent = "No key decisions recorded.";
      keyDecisionsList.appendChild(li);
    }

    // 3. Action Items Table
    actionItemsTableBody.innerHTML = "";
    if (Array.isArray(data.action_items) && data.action_items.length > 0) {
      data.action_items.forEach((item) => {
        const tr = document.createElement("tr");

        const tdTask = document.createElement("td");
        tdTask.textContent = item.task || "not specified";

        const tdOwner = document.createElement("td");
        tdOwner.textContent = item.owner || "not specified";

        const tdDeadline = document.createElement("td");
        tdDeadline.textContent = item.deadline || "not specified";

        const tdPriority = document.createElement("td");
        tdPriority.textContent = item.priority || "not specified";
        if (item.priority) {
          tdPriority.className = `priority-${item.priority.toLowerCase()}`;
        }

        tr.appendChild(tdTask);
        tr.appendChild(tdOwner);
        tr.appendChild(tdDeadline);
        tr.appendChild(tdPriority);

        actionItemsTableBody.appendChild(tr);
      });
    } else {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 4;
      td.textContent = "No action items recorded.";
      tr.appendChild(td);
      actionItemsTableBody.appendChild(tr);
    }

    // 4. Follow-up Email
    emailTextarea.value = data.follow_up_email || "";
  }

  // Copy to Clipboard logic
  copyEmailBtn.addEventListener("click", () => {
    const textToCopy = emailTextarea.value;
    if (!textToCopy) return;

    navigator.clipboard.writeText(textToCopy).then(
      () => {
        const originalText = copyEmailBtn.textContent;
        copyEmailBtn.textContent = "Copied!";
        copyEmailBtn.disabled = true;

        setTimeout(() => {
          copyEmailBtn.textContent = originalText;
          copyEmailBtn.disabled = false;
        }, 1500);
      },
      (err) => {
        console.error("Failed to copy text: ", err);
      }
    );
  });
});
