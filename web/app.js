(() => {
  const STORAGE_KEY = "lms_static_state_v1";
  const MAX_CAPACITY = 100;
  const MAX_BORROW_LIMIT = 3;
  const MAX_ACTIVITIES = 40;

  const state = {
    mode: "server",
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

  function nowTimeStr() {
    return new Date().toTimeString().slice(0, 8);
  }

  function formatMoney(amount) {
    return Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
  }

  function createSeedBrowserData() {
    return {
      items: [
        {
          id: "B101",
          type: "Book",
          title: "Clean Code",
          metadataLabel: "Author",
          metadataValue: "Robert C. Martin",
          maxLoanDays: 14,
          fineRule: "₹5/day overdue",
          isIssued: false,
          isLost: false,
          status: "Available",
          borrowerId: null,
          borrowerName: null,
        },
        {
          id: "B102",
          type: "Book",
          title: "Effective Java",
          metadataLabel: "Author",
          metadataValue: "Joshua Bloch",
          maxLoanDays: 14,
          fineRule: "₹5/day overdue",
          isIssued: false,
          isLost: false,
          status: "Available",
          borrowerId: null,
          borrowerName: null,
        },
        {
          id: "M201",
          type: "Magazine",
          title: "Wired Tech Magazine",
          metadataLabel: "Issue No",
          metadataValue: "#342",
          maxLoanDays: 3,
          fineRule: "₹10/day overdue",
          isIssued: false,
          isLost: false,
          status: "Available",
          borrowerId: null,
          borrowerName: null,
        },
        {
          id: "A301",
          type: "AudioBook",
          title: "Atomic Habits",
          metadataLabel: "Duration",
          metadataValue: "5.5 hrs",
          maxLoanDays: 7,
          fineRule: "₹2/day + ₹25 if > 5 days",
          isIssued: false,
          isLost: false,
          status: "Available",
          borrowerId: null,
          borrowerName: null,
        },
      ],
      patrons: [
        { memberId: "P101", name: "Aarav Sharma", borrowedItemIds: [] },
        { memberId: "P102", name: "Vanshu Jain", borrowedItemIds: [] },
      ],
      activities: [
        {
          time: nowTimeStr(),
          level: "info",
          action: "Cloud Mode Ready",
          detail: "Running in static browser mode with localStorage persistence.",
        },
      ],
    };
  }

  function loadRawBrowserStore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.items) && Array.isArray(parsed.patrons)) {
          return parsed;
        }
      }
    } catch (_) {
      // Fallback to seeded data if localStorage is malformed or restricted
    }
    const seeded = createSeedBrowserData();
    saveRawBrowserStore(seeded);
    return seeded;
  }

  function saveRawBrowserStore(store) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch (_) {
      // Ignore quota errors in private browsing
    }
  }

  function buildBrowserStateSnapshot(store) {
    const itemMap = new Map(store.items.map((item) => [item.id.toLowerCase(), item]));
    let availableItems = 0;
    let issuedItems = 0;
    let lostItems = 0;

    const items = store.items.map((item) => {
      const status = item.isLost ? "Lost" : item.isIssued ? "Issued" : "Available";
      if (status === "Lost") lostItems++;
      else if (status === "Issued") issuedItems++;
      else availableItems++;
      return { ...item, status };
    });

    const patrons = store.patrons.map((patron) => {
      const borrowedItems = (patron.borrowedItemIds || [])
        .map((id) => itemMap.get(String(id).toLowerCase()))
        .filter((item) => item && !item.isLost)
        .map((item) => ({
          id: item.id,
          title: item.title,
          type: item.type,
          maxLoanDays: item.maxLoanDays,
        }));

      return {
        memberId: patron.memberId,
        name: patron.name,
        borrowedCount: borrowedItems.length,
        maxBorrowLimit: MAX_BORROW_LIMIT,
        canBorrow: borrowedItems.length < MAX_BORROW_LIMIT,
        borrowedItems,
      };
    });

    return {
      summary: {
        totalItems: items.length,
        availableItems,
        issuedItems,
        lostItems,
        catalogCapacity: MAX_CAPACITY,
        totalPatrons: patrons.length,
        memberCapacity: MAX_CAPACITY,
        catalogFileExists: false,
        patronsFileExists: false,
      },
      items,
      patrons,
      activities: store.activities || [],
    };
  }

  function pushBrowserActivity(store, level, action, detail) {
    const next = Array.isArray(store.activities) ? store.activities : [];
    next.unshift({ time: nowTimeStr(), level, action, detail });
    store.activities = next.slice(0, MAX_ACTIVITIES);
  }

  function handleBrowserApi(url, options = {}) {
    const store = loadRawBrowserStore();
    const payload = options.body ? JSON.parse(options.body) : {};

    if (url === "/api/state") {
      return buildBrowserStateSnapshot(store);
    }

    if (url === "/api/items") {
      const type = String(payload.type || "").trim().toUpperCase();
      const id = String(payload.id || "").trim();
      const title = String(payload.title || "").trim();
      if (!type || !id || !title) throw new Error("Type, ID, and Title are required.");
      if (store.items.some((i) => i.id.toLowerCase() === id.toLowerCase())) {
        throw new Error(`An item with ID '${id}' already exists.`);
      }
      if (store.items.length >= MAX_CAPACITY) {
        throw new Error(`Catalog capacity (${MAX_CAPACITY}) is full.`);
      }

      let newItem;
      if (type === "BOOK") {
        const author = String(payload.author || "").trim();
        if (!author) throw new Error("Author is required for a Book.");
        newItem = {
          id,
          type: "Book",
          title,
          metadataLabel: "Author",
          metadataValue: author,
          maxLoanDays: 14,
          fineRule: "₹5/day overdue",
        };
      } else if (type === "MAGAZINE") {
        const issueNumber = Number(payload.issueNumber);
        if (!Number.isInteger(issueNumber) || issueNumber <= 0) {
          throw new Error("Issue number must be a positive integer.");
        }
        newItem = {
          id,
          type: "Magazine",
          title,
          metadataLabel: "Issue No",
          metadataValue: `#${issueNumber}`,
          maxLoanDays: 3,
          fineRule: "₹10/day overdue",
        };
      } else if (type === "AUDIOBOOK") {
        const durationHours = Number(payload.durationHours);
        if (!Number.isFinite(durationHours) || durationHours <= 0) {
          throw new Error("Duration hours must be greater than 0.");
        }
        newItem = {
          id,
          type: "AudioBook",
          title,
          metadataLabel: "Duration",
          metadataValue: `${durationHours} hrs`,
          maxLoanDays: 7,
          fineRule: "₹2/day + ₹25 if > 5 days",
        };
      } else {
        throw new Error("Unsupported item type.");
      }

      Object.assign(newItem, {
        isIssued: false,
        isLost: false,
        status: "Available",
        borrowerId: null,
        borrowerName: null,
      });
      store.items.push(newItem);
      pushBrowserActivity(
        store,
        "success",
        "Catalog Item Added",
        `[${newItem.id}] (${newItem.type}) "${newItem.title}"`
      );
      saveRawBrowserStore(store);
      return { success: true, message: `Added ${newItem.type} "${newItem.title}".`, item: newItem };
    }

    if (url === "/api/patrons") {
      const memberId = String(payload.memberId || "").trim();
      const name = String(payload.name || "").trim();
      if (!memberId || !name) throw new Error("Member ID and Full Name are required.");
      if (store.patrons.some((p) => p.memberId.toLowerCase() === memberId.toLowerCase())) {
        throw new Error(`A patron with Member ID '${memberId}' is already registered.`);
      }
      if (store.patrons.length >= MAX_CAPACITY) {
        throw new Error(`Member directory capacity (${MAX_CAPACITY}) is full.`);
      }
      store.patrons.push({ memberId, name, borrowedItemIds: [] });
      pushBrowserActivity(store, "success", "Patron Registered", `[${memberId}] ${name}`);
      saveRawBrowserStore(store);
      return { success: true, message: `Registered patron ${name}.` };
    }

    if (url === "/api/loans/issue") {
      const itemId = String(payload.itemId || "").trim();
      const memberId = String(payload.memberId || "").trim();
      const item = store.items.find((i) => i.id.toLowerCase() === itemId.toLowerCase());
      const patron = store.patrons.find((p) => p.memberId.toLowerCase() === memberId.toLowerCase());
      if (!item) throw new Error(`Item [${itemId}] was not found.`);
      if (!patron) throw new Error(`Patron [${memberId}] was not found.`);
      if (item.isLost) throw new Error(`Item [${item.id}] is marked as lost and cannot be issued.`);
      if (item.isIssued) {
        throw new Error(`Item [${item.id}] is already issued to ${item.borrowerName || "another patron"}.`);
      }
      if ((patron.borrowedItemIds || []).length >= MAX_BORROW_LIMIT) {
        throw new Error(`${patron.name} has reached the max borrowing limit (${MAX_BORROW_LIMIT} items).`);
      }

      item.isIssued = true;
      item.status = "Issued";
      item.borrowerId = patron.memberId;
      item.borrowerName = patron.name;
      patron.borrowedItemIds = [...(patron.borrowedItemIds || []), item.id];

      const msg = `Issued "${item.title}" to ${patron.name} (max ${item.maxLoanDays} days).`;
      pushBrowserActivity(store, "success", "Item Issued", msg);
      saveRawBrowserStore(store);
      return { success: true, message: msg, maxLoanDays: item.maxLoanDays };
    }

    if (url === "/api/loans/return") {
      const itemId = String(payload.itemId || "").trim();
      const memberId = String(payload.memberId || "").trim();
      const daysKept = Number(payload.daysKept);
      if (!Number.isInteger(daysKept) || daysKept < 0) {
        throw new Error("Days kept must be 0 or greater.");
      }

      const item = store.items.find((i) => i.id.toLowerCase() === itemId.toLowerCase());
      if (!item) throw new Error(`Item [${itemId}] was not found.`);
      if (item.isLost) throw new Error(`Item [${item.id}] is marked as lost and cannot be returned.`);

      const patron = memberId
        ? store.patrons.find((p) => p.memberId.toLowerCase() === memberId.toLowerCase())
        : store.patrons.find((p) => (p.borrowedItemIds || []).some((id) => id.toLowerCase() === item.id.toLowerCase()));
      if (!patron) throw new Error("Borrower patron not found.");

      const idx = (patron.borrowedItemIds || []).findIndex((id) => id.toLowerCase() === item.id.toLowerCase());
      if (idx === -1) throw new Error(`${patron.name} does not have [${item.id}] checked out.`);

      patron.borrowedItemIds.splice(idx, 1);
      item.isIssued = false;
      item.status = "Available";
      item.borrowerId = null;
      item.borrowerName = null;

      const { overdueDays, fine } = computeProjectedFine(item, daysKept);
      const msg =
        overdueDays > 0
          ? `Returned "${item.title}" from ${patron.name} (${overdueDays} days overdue, fine ₹${formatMoney(fine)}).`
          : `Returned "${item.title}" from ${patron.name} on time (no fine).`;
      pushBrowserActivity(store, overdueDays > 0 ? "warn" : "success", "Item Returned", msg);
      saveRawBrowserStore(store);
      return {
        success: true,
        message: msg,
        allowedDays: item.maxLoanDays,
        daysKept,
        overdueDays,
        fine,
      };
    }

    if (url === "/api/loans/lost") {
      const itemId = String(payload.itemId || "").trim();
      const memberId = String(payload.memberId || "").trim();
      const replacementFee = Number(payload.replacementFee);
      if (!Number.isFinite(replacementFee) || replacementFee < 0) {
        throw new Error("Replacement fee must be 0 or greater.");
      }

      const item = store.items.find((i) => i.id.toLowerCase() === itemId.toLowerCase());
      if (!item) throw new Error(`Item [${itemId}] was not found.`);
      if (item.isLost) throw new Error(`Item [${item.id}] is already flagged as lost.`);

      const patron = memberId
        ? store.patrons.find((p) => p.memberId.toLowerCase() === memberId.toLowerCase())
        : store.patrons.find((p) => (p.borrowedItemIds || []).some((id) => id.toLowerCase() === item.id.toLowerCase()));
      if (!patron) throw new Error("Borrower patron not found.");

      const idx = (patron.borrowedItemIds || []).findIndex((id) => id.toLowerCase() === item.id.toLowerCase());
      if (idx === -1) throw new Error(`${patron.name} does not have [${item.id}] checked out.`);

      patron.borrowedItemIds.splice(idx, 1);
      item.isLost = true;
      item.status = "Lost";
      item.borrowerId = null;
      item.borrowerName = null;

      const msg = `Reported "${item.title}" LOST by ${patron.name} (replacement fee ₹${formatMoney(replacementFee)}).`;
      pushBrowserActivity(store, "error", "Lost Item Reported", msg);
      saveRawBrowserStore(store);
      return { success: true, message: msg, replacementFee };
    }

    if (url === "/api/storage/save") {
      saveRawBrowserStore(store);
      pushBrowserActivity(store, "info", "Browser Storage Saved", "Saved catalog & patrons to browser localStorage.");
      saveRawBrowserStore(store);
      return { success: true, message: "Saved state to browser localStorage." };
    }

    if (url === "/api/storage/reload") {
      const fresh = loadRawBrowserStore();
      pushBrowserActivity(fresh, "info", "Browser Storage Reloaded", "Reloaded state from browser localStorage.");
      saveRawBrowserStore(fresh);
      return buildBrowserStateSnapshot(fresh);
    }

    throw new Error(`Unsupported route: ${url}`);
  }

  async function apiRequest(url, options = {}) {
    if (state.mode === "browser") {
      return handleBrowserApi(url, options);
    }
    const response = await fetch(url, {
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      ...options,
    });
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      state.mode = "browser";
      return handleBrowserApi(url, options);
    }
    const data = await response.json();
    if (!response.ok || data.success === false) {
      throw new Error(data.error || `Request failed (${response.status})`);
    }
    return data;
  }

  async function refreshState() {
    try {
      const response = await fetch("/api/state", { cache: "no-store" });
      const contentType = response.headers.get("content-type") || "";
      if (response.ok && contentType.includes("application/json")) {
        const data = await response.json();
        if (data && data.summary) {
          state.mode = "server";
          applyState(data);
          return;
        }
      }
    } catch (_) {
      // Java localhost server is not present; fall back to browser storage mode
    }
    state.mode = "browser";
    applyState(buildBrowserStateSnapshot(loadRawBrowserStore()));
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

    if (state.mode === "browser") {
      els.persistenceText.textContent = "Cloud Mode (Browser Storage)";
      document.getElementById("btnSaveDisk").textContent = "Save State";
      return;
    }

    document.getElementById("btnSaveDisk").textContent = "Save Disk";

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
        showToast(
          state.mode === "browser"
            ? "Reloaded catalog and patrons from browser storage."
            : "Reloaded catalog and patrons from disk.",
          "success"
        );
      } catch (err) {
        showToast(err.message, "error");
      }
    });
  }

  bindEvents();
  refreshState().catch((err) => {
    showToast(`Initialization failed: ${err.message}`, "error");
  });
})();
