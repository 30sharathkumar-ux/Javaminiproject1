(() => {
  const state = {
    summary: null,
    items: [],
    patrons: [],
    activities: [],
    searchQuery: "",
    typeFilter: "ALL",
    statusFilter: "ALL",
    activeTab: "issue",
  };

  const els = {
    toast: document.getElementById("toastBanner"),
    persistenceText: document.getElementById("persistenceText"),
    statTotalItems: document.getElementById("statTotalItems"),
    statCapacity: document.getElementById("statCapacity"),
    statAvailable: document.getElementById("statAvailable"),
    statIssued: document.getElementById("statIssued"),
    statLost: document.getElementById("statLost"),
    statPatrons: document.getElementById("statPatrons"),
    searchInput: document.getElementById("searchInput"),
    catalogBody: document.getElementById("catalogBody"),
    patronsGrid: document.getElementById("patronsGrid"),
    activityList: document.getElementById("activityList"),
    issueItemSelect: document.getElementById("issueItemSelect"),
    issuePatronSelect: document.getElementById("issuePatronSelect"),
    returnItemSelect: document.getElementById("returnItemSelect"),
    returnPatronSelect: document.getElementById("returnPatronSelect"),
    returnDaysKept: document.getElementById("returnDaysKept"),
    finePreview: document.getElementById("finePreview"),
    lostItemSelect: document.getElementById("lostItemSelect"),
    lostPatronSelect: document.getElementById("lostPatronSelect"),
    lostFeeInput: document.getElementById("lostFeeInput"),
    newItemType: document.getElementById("newItemType"),
    authorFieldGroup: document.getElementById("authorFieldGroup"),
    issueNoFieldGroup: document.getElementById("issueNoFieldGroup"),
    durationFieldGroup: document.getElementById("durationFieldGroup"),
  };

  let toastTimer = null;

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showToast(message, level = "success") {
    els.toast.textContent = message;
    els.toast.className = `toast ${level}`;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.classList.add("hidden");
    }, 5500);
  }

  async function apiRequest(url, options = {}) {
    const response = await fetch(url, {
      headers: { "Content-Type": "application/json" },
      ...options,
    });
    const data = await response.json();
    if (!response.ok || data.success === false) {
      throw new Error(data.error || `Request failed (${response.status})`);
    }
    return data;
  }

  async function refreshState() {
    const data = await apiRequest("/api/state");
    applyState(data);
  }

  function applyState(data) {
    state.summary = data.summary;
    state.items = data.items || [];
    state.patrons = data.patrons || [];
    state.activities = data.activities || [];
    renderAll();
  }

  function renderAll() {
    renderStats();
    renderCatalog();
    renderPatrons();
    renderCirculationSelectors();
    renderFinePreview();
    renderActivities();
  }

  function renderStats() {
    const s = state.summary;
    if (!s) return;
    els.statTotalItems.textContent = s.totalItems;
    els.statCapacity.textContent = `Capacity: ${s.totalItems} / ${s.catalogCapacity}`;
    els.statAvailable.textContent = s.availableItems;
    els.statIssued.textContent = s.issuedItems;
    els.statLost.textContent = `${s.lostItems} marked lost`;
    els.statPatrons.textContent = s.totalPatrons;

    const files = [];
    if (s.catalogFileExists) files.push("catalog.txt");
    if (s.patronsFileExists) files.push("patrons.txt");
    els.persistenceText.textContent = files.length
      ? `Synced: ${files.join(" + ")}`
      : "In-memory (unsaved)";
  }

  function getFilteredItems() {
    const q = state.searchQuery.trim().toLowerCase();
    return state.items.filter((item) => {
      if (q && !item.title.toLowerCase().includes(q) && !item.id.toLowerCase().includes(q)) {
        return false;
      }
      if (state.typeFilter !== "ALL" && item.type !== state.typeFilter) {
        return false;
      }
      if (state.statusFilter !== "ALL" && item.status !== state.statusFilter) {
        return false;
      }
      return true;
    });
  }

  function renderCatalog() {
    const items = getFilteredItems();
    if (!items.length) {
      els.catalogBody.innerHTML =
        '<tr><td colspan="5" class="empty-cell">No catalog items match your search or filters.</td></tr>';
      return;
    }

    els.catalogBody.innerHTML = items
      .map((item) => {
        const statusBadge =
          item.status === "Available"
            ? '<span class="badge badge-available">Available</span>'
            : item.status === "Lost"
            ? '<span class="badge badge-lost">Lost</span>'
            : `<span class="badge badge-issued">Issued</span><div class="item-meta">${
                item.borrowerName
                  ? `${escapeHtml(item.borrowerName)} (${escapeHtml(item.borrowerId)})`
                  : "Borrower unlinked"
              }</div>`;

        let actionButtons = '<span class="item-meta">Archived (Lost)</span>';
        if (item.status === "Available") {
          actionButtons = `<button type="button" class="btn btn-primary btn-sm" data-action="quick-issue" data-item-id="${escapeHtml(
            item.id
          )}">Issue</button>`;
        } else if (item.status === "Issued") {
          actionButtons = `<div class="row-actions">
            <button type="button" class="btn btn-secondary btn-sm" data-action="quick-return" data-item-id="${escapeHtml(
              item.id
            )}" data-member-id="${escapeHtml(item.borrowerId || "")}">Return</button>
            <button type="button" class="btn btn-ghost btn-sm" data-action="quick-lost" data-item-id="${escapeHtml(
              item.id
            )}" data-member-id="${escapeHtml(item.borrowerId || "")}">Lost</button>
          </div>`;
        }

        return `<tr>
          <td>
            <div class="id-stack">
              <span class="mono">[${escapeHtml(item.id)}]</span>
              <span class="badge badge-type">${escapeHtml(item.type)}</span>
            </div>
          </td>
          <td>
            <div class="item-title">${escapeHtml(item.title)}</div>
            <div class="item-meta">${escapeHtml(item.metadataLabel)}: ${escapeHtml(item.metadataValue)}</div>
          </td>
          <td>
            <div>${escapeHtml(item.maxLoanDays)} days</div>
            <div class="item-meta">${escapeHtml(item.fineRule)}</div>
          </td>
          <td>${statusBadge}</td>
          <td class="actions-col">${actionButtons}</td>
        </tr>`;
      })
      .join("");
  }

  function renderPatrons() {
    if (!state.patrons.length) {
      els.patronsGrid.innerHTML = '<div class="empty-cell">No patrons registered yet.</div>';
      return;
    }

    els.patronsGrid.innerHTML = state.patrons
      .map((patron) => {
        const pct = Math.min(100, Math.round((patron.borrowedCount / patron.maxBorrowLimit) * 100));
        const fullClass = patron.canBorrow ? "" : "full";
        const borrowedHtml = patron.borrowedItems.length
          ? `<ul class="borrowed-list">${patron.borrowedItems
              .map(
                (item) => `<li class="borrowed-chip">
                  <span><span class="mono">[${escapeHtml(item.id)}]</span> ${escapeHtml(item.title)}</span>
                  <span class="borrowed-chip-actions">
                    <button type="button" class="btn btn-secondary btn-sm" data-action="quick-return" data-item-id="${escapeHtml(
                      item.id
                    )}" data-member-id="${escapeHtml(patron.memberId)}">Return</button>
                  </span>
                </li>`
              )
              .join("")}</ul>`
          : '<div class="item-meta">No active loans</div>';

        return `<article class="patron-card">
          <div class="patron-head">
            <div>
              <div class="patron-name">${escapeHtml(patron.name)}</div>
              <div class="mono item-meta">[${escapeHtml(patron.memberId)}]</div>
            </div>
            <span class="badge ${patron.canBorrow ? "badge-available" : "badge-issued"}">
              ${patron.borrowedCount} / ${patron.maxBorrowLimit} loans
            </span>
          </div>
          <div class="quota-bar"><div class="quota-fill ${fullClass}" style="width:${pct}%"></div></div>
          ${borrowedHtml}
        </article>`;
      })
      .join("");
  }

  function renderCirculationSelectors() {
    const prevIssueItem = els.issueItemSelect.value;
    const prevIssuePatron = els.issuePatronSelect.value;
    const prevReturnItem = els.returnItemSelect.value;
    const prevLostItem = els.lostItemSelect.value;

    const availableItems = state.items.filter((i) => i.status === "Available");
    const issuedItems = state.items.filter((i) => i.status === "Issued");

    populateSelect(
      els.issueItemSelect,
      availableItems.map((i) => ({ value: i.id, label: `[${i.id}] ${i.title} (${i.type})` })),
      "No available items",
      prevIssueItem
    );

    populateSelect(
      els.issuePatronSelect,
      state.patrons.map((p) => ({
        value: p.memberId,
        label: `[${p.memberId}] ${p.name} (${p.borrowedCount}/${p.maxBorrowLimit})`,
      })),
      "No registered patrons",
      prevIssuePatron
    );

    populateSelect(
      els.returnItemSelect,
      issuedItems.map((i) => ({ value: i.id, label: `[${i.id}] ${i.title} (${i.type})` })),
      "No issued items",
      prevReturnItem
    );

    populateSelect(
      els.lostItemSelect,
      issuedItems.map((i) => ({ value: i.id, label: `[${i.id}] ${i.title} (${i.type})` })),
      "No issued items",
      prevLostItem
    );

    const patronOpts = state.patrons.map((p) => ({
      value: p.memberId,
      label: `[${p.memberId}] ${p.name}`,
    }));
    populateSelect(els.returnPatronSelect, patronOpts, "No registered patrons");
    populateSelect(els.lostPatronSelect, patronOpts, "No registered patrons");

    syncBorrowerSelection(els.returnItemSelect, els.returnPatronSelect);
    syncBorrowerSelection(els.lostItemSelect, els.lostPatronSelect);
  }

  function populateSelect(selectEl, options, emptyText, preferredValue) {
    if (!options.length) {
      selectEl.innerHTML = `<option value="">${escapeHtml(emptyText)}</option>`;
      selectEl.disabled = true;
      return;
    }
    selectEl.disabled = false;
    selectEl.innerHTML = options
      .map((opt) => `<option value="${escapeHtml(opt.value)}">${escapeHtml(opt.label)}</option>`)
      .join("");
    if (preferredValue && options.some((o) => o.value === preferredValue)) {
      selectEl.value = preferredValue;
    }
  }

  function syncBorrowerSelection(itemSelect, patronSelect) {
    const item = state.items.find((i) => i.id === itemSelect.value);
    if (item && item.borrowerId) {
      patronSelect.value = item.borrowerId;
    }
  }

  function computeProjectedFine(item, daysKept) {
    const overdueDays = Math.max(0, daysKept - item.maxLoanDays);
    if (overdueDays === 0) return { overdueDays: 0, fine: 0 };
    if (item.type === "Book") return { overdueDays, fine: overdueDays * 5 };
    if (item.type === "Magazine") return { overdueDays, fine: overdueDays * 10 };
    if (item.type === "AudioBook") {
      return { overdueDays, fine: overdueDays * 2 + (overdueDays > 5 ? 25 : 0) };
    }
    return { overdueDays, fine: 0 };
  }

  function renderFinePreview() {
    const item = state.items.find((i) => i.id === els.returnItemSelect.value);
    if (!item) {
      els.finePreview.className = "fine-preview";
      els.finePreview.textContent = "No issued item selected for return.";
      return;
    }
    const daysKept = Math.max(0, parseInt(els.returnDaysKept.value || "0", 10) || 0);
    const { overdueDays, fine } = computeProjectedFine(item, daysKept);
    if (overdueDays > 0) {
      els.finePreview.className = "fine-preview overdue";
      els.finePreview.innerHTML = `<strong>Overdue by ${overdueDays} day(s)</strong> (limit: ${item.maxLoanDays} days)<br>Estimated Fine: <strong>&#8377;${fine}</strong> (${escapeHtml(
        item.fineRule
      )})`;
    } else {
      els.finePreview.className = "fine-preview";
      els.finePreview.innerHTML = `On-time return (allowed up to ${item.maxLoanDays} days). <strong>Fine: &#8377;0</strong>`;
    }
  }

  function renderActivities() {
    if (!state.activities.length) {
      els.activityList.innerHTML = '<li class="item-meta">No activity recorded yet.</li>';
      return;
    }
    els.activityList.innerHTML = state.activities
      .map(
        (entry) => `<li class="activity-item ${escapeHtml(entry.level)}">
          <div class="activity-head">
            <span>${escapeHtml(entry.action)}</span>
            <span class="activity-time">${escapeHtml(entry.time)}</span>
          </div>
          <div>${escapeHtml(entry.detail)}</div>
        </li>`
      )
      .join("");
  }

  function switchTab(tabName) {
    state.activeTab = tabName;
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      const isMatch = btn.dataset.tab === tabName;
      btn.classList.toggle("active", isMatch);
      btn.setAttribute("aria-selected", String(isMatch));
    });
    document.querySelectorAll("[data-tab-panel]").forEach((panel) => {
      panel.classList.toggle("hidden", panel.dataset.tabPanel !== tabName);
    });
  }

  function openModal(id) {
    document.getElementById(id).classList.remove("hidden");
  }

  function closeModal(id) {
    document.getElementById(id).classList.add("hidden");
  }

  function updateItemTypeFields() {
    const type = els.newItemType.value;
    els.authorFieldGroup.classList.toggle("hidden", type !== "BOOK");
    els.issueNoFieldGroup.classList.toggle("hidden", type !== "MAGAZINE");
    els.durationFieldGroup.classList.toggle("hidden", type !== "AUDIOBOOK");
  }

  function bindEvents() {
    els.searchInput.addEventListener("input", (e) => {
      state.searchQuery = e.target.value;
      renderCatalog();
    });

    document.getElementById("typeFilters").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-type]");
      if (!btn) return;
      state.typeFilter = btn.dataset.type;
      document.querySelectorAll("#typeFilters .chip").forEach((c) => c.classList.toggle("active", c === btn));
      renderCatalog();
    });

    document.getElementById("statusFilters").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-status]");
      if (!btn) return;
      state.statusFilter = btn.dataset.status;
      document.querySelectorAll("#statusFilters .chip").forEach((c) => c.classList.toggle("active", c === btn));
      renderCatalog();
    });

    document.querySelector(".tabs").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-tab]");
      if (btn) switchTab(btn.dataset.tab);
    });

    document.addEventListener("click", (e) => {
      const actionBtn = e.target.closest("[data-action]");
      if (actionBtn) {
        const { action, itemId, memberId } = actionBtn.dataset;
        if (action === "quick-issue") {
          switchTab("issue");
          els.issueItemSelect.value = itemId;
          els.issuePatronSelect.focus();
        } else if (action === "quick-return") {
          switchTab("return");
          els.returnItemSelect.value = itemId;
          if (memberId) els.returnPatronSelect.value = memberId;
          renderFinePreview();
          els.returnDaysKept.focus();
        } else if (action === "quick-lost") {
          switchTab("lost");
          els.lostItemSelect.value = itemId;
          if (memberId) els.lostPatronSelect.value = memberId;
          els.lostFeeInput.focus();
        }
      }

      const closeTarget = e.target.closest("[data-close-modal]");
      if (closeTarget) {
        closeModal(closeTarget.dataset.closeModal);
      }
      if (e.target.classList.contains("modal-backdrop")) {
        e.target.classList.add("hidden");
      }
    });

    els.returnItemSelect.addEventListener("change", () => {
      syncBorrowerSelection(els.returnItemSelect, els.returnPatronSelect);
      renderFinePreview();
    });
    els.returnDaysKept.addEventListener("input", renderFinePreview);
    els.lostItemSelect.addEventListener("change", () => {
      syncBorrowerSelection(els.lostItemSelect, els.lostPatronSelect);
    });

    document.getElementById("issueForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const res = await apiRequest("/api/loans/issue", {
          method: "POST",
          body: JSON.stringify({
            itemId: els.issueItemSelect.value,
            memberId: els.issuePatronSelect.value,
          }),
        });
        showToast(res.message, "success");
        await refreshState();
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    document.getElementById("returnForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const res = await apiRequest("/api/loans/return", {
          method: "POST",
          body: JSON.stringify({
            itemId: els.returnItemSelect.value,
            memberId: els.returnPatronSelect.value,
            daysKept: Number(els.returnDaysKept.value),
          }),
        });
        showToast(res.message, res.overdueDays > 0 ? "warn" : "success");
        await refreshState();
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    document.getElementById("lostForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const res = await apiRequest("/api/loans/lost", {
          method: "POST",
          body: JSON.stringify({
            itemId: els.lostItemSelect.value,
            memberId: els.lostPatronSelect.value,
            replacementFee: Number(els.lostFeeInput.value),
          }),
        });
        showToast(res.message, "warn");
        await refreshState();
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    document.getElementById("btnOpenItemModal").addEventListener("click", () => {
      updateItemTypeFields();
      openModal("itemModal");
    });
    document.getElementById("btnOpenPatronModal").addEventListener("click", () => openModal("patronModal"));
    els.newItemType.addEventListener("change", updateItemTypeFields);

    document.getElementById("addItemForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const type = els.newItemType.value;
      const payload = {
        type,
        id: document.getElementById("newItemId").value.trim(),
        title: document.getElementById("newItemTitle").value.trim(),
      };
      if (type === "BOOK") payload.author = document.getElementById("newItemAuthor").value.trim();
      if (type === "MAGAZINE") payload.issueNumber = Number(document.getElementById("newItemIssueNo").value);
      if (type === "AUDIOBOOK") payload.durationHours = Number(document.getElementById("newItemDuration").value);

      try {
        const res = await apiRequest("/api/items", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        e.target.reset();
        updateItemTypeFields();
        closeModal("itemModal");
        showToast(res.message, "success");
        await refreshState();
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    document.getElementById("addPatronForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const res = await apiRequest("/api/patrons", {
          method: "POST",
          body: JSON.stringify({
            memberId: document.getElementById("newPatronId").value.trim(),
            name: document.getElementById("newPatronName").value.trim(),
          }),
        });
        e.target.reset();
        closeModal("patronModal");
        showToast(res.message, "success");
        await refreshState();
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    document.getElementById("btnSaveDisk").addEventListener("click", async () => {
      try {
        const res = await apiRequest("/api/storage/save", { method: "POST", body: "{}" });
        showToast(res.message, "success");
        await refreshState();
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    document.getElementById("btnReloadDisk").addEventListener("click", async () => {
      try {
        const data = await apiRequest("/api/storage/reload", { method: "POST", body: "{}" });
        applyState(data);
        showToast("Reloaded catalog and patrons from disk.", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  }

  bindEvents();
  refreshState().catch((err) => {
    showToast(`Failed to connect to localhost server: ${err.message}`, "error");
  });
})();
