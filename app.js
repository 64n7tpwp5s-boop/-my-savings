(() => {
  "use strict";

  const $ = (s) => document.querySelector(s);
  const STORAGE_KEY = "my-savings-local-v1";
  const END_MONTH = "2030-03";

  const fmt = (n) => {
    const value = Math.round(Number(n || 0));
    return value < 0
      ? `-¥${Math.abs(value).toLocaleString("ja-JP")}`
      : `¥${value.toLocaleString("ja-JP")}`;
  };

  const monthNow = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  };

  const monthLabel = (m) => {
    const [y, mo] = m.split("-");
    return `${y}年${Number(mo)}月`;
  };

  const monthIndex = (m) => {
    const [y, mo] = m.split("-").map(Number);
    return y * 12 + mo - 1;
  };

  const monthFromIndex = (i) =>
    `${Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, "0")}`;

  let state = {
    starting_balance: 0,
    start_month: monthNow(),
    records: []
  };

  let selectedMonthly = 40000;
  let editingMonth = null;
  let toastTimer;

  function showToast(message) {
    const el = $("#toast");
    el.textContent = message;
    el.classList.add("show");

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2400);
  }

  function setMessage(selector, message, error = false) {
    const el = $(selector);
    el.textContent = message;
    el.classList.toggle("error", error);
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      $("#storage-status").textContent = "この端末に保存済み";
      return true;
    } catch (e) {
      showToast("保存できませんでした。端末の空き容量を確認してください。");
      return false;
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);

      if (raw) {
        const parsed = JSON.parse(raw);

        if (parsed && Array.isArray(parsed.records)) {
          state = {
            starting_balance: Math.max(
              0,
              Number(parsed.starting_balance) || 0
            ),

            start_month:
              /^\d{4}-(0[1-9]|1[0-2])$/.test(parsed.start_month)
                ? parsed.start_month
                : monthNow(),

            records: parsed.records
              .filter(
                r =>
                  r &&
                  /^\d{4}-(0[1-9]|1[0-2])$/.test(r.month) &&
                  Number.isSafeInteger(Number(r.amount))
              )
              .map(r => ({
                month: r.month,
                amount: Number(r.amount)
              }))
          };
        }
      }
    } catch (e) {
      showToast("保存データを読み込めませんでした。");
    }
  }

  const recordsInRange = () =>
    state.records
      .filter(r => r.month >= state.start_month)
      .sort((a, b) => b.month.localeCompare(a.month));

  const sumActual = () =>
    recordsInRange().reduce((sum, r) => sum + r.amount, 0);

  const currentBalance = () =>
    state.starting_balance + sumActual();

  function forecast() {
    const start = Math.max(
      monthIndex(monthNow()),
      monthIndex(state.start_month)
    );

    const end = monthIndex(END_MONTH);
    let plannedMonths = 0;

    for (let i = start; i <= end; i++) {
      const month = monthFromIndex(i);

      if (!state.records.some(r => r.month === month)) {
        plannedMonths++;
      }
    }

    const planned = plannedMonths * selectedMonthly;

    return {
      total: currentBalance() + planned,
      planned,
      plannedMonths
    };
  }

  function render() {
    const actual = recordsInRange();
    const total = sumActual();
    const balance = currentBalance();
    const f = forecast();

    $("#current-balance").textContent = fmt(balance);
    $("#total-saved").textContent = fmt(total);

    $("#monthly-average").textContent = fmt(
      actual.length ? Math.round(total / actual.length) : 0
    );

    $("#record-count").textContent = `${actual.length}か月の記録`;
    $("#forecast-total").textContent = fmt(f.total);
    $("#forecast-current").textContent = fmt(balance);
    $("#forecast-planned").textContent = fmt(f.planned);

    $("#forecast-detail").textContent =
      `今月〜2030年3月の未記録 ${f.plannedMonths}か月分を月${selectedMonthly / 10000}万円で計算。実績登録済み月は予定積立から除外。`;

    $("#history-count").textContent = `${actual.length}件`;

    $("#starting-balance").value = state.starting_balance;
    $("#start-month").value = state.start_month;

    renderHistory();
    renderChart();
  }

  function renderHistory() {
    const list = $("#history-list");
    const items = recordsInRange();

    if (!items.length) {
      list.innerHTML =
        '<div class="empty-state">まだ記録がありません。<br>最初の貯金実績を入力しましょう。</div>';
      return;
    }

    list.innerHTML = items.map(r => `
      <article class="history-item">
        <div class="history-month">
          <span class="history-icon">${r.amount < 0 ? "↘" : "↗"}</span>
          <div>
            <strong>${monthLabel(r.month)}</strong>
            <small>貯金実績</small>
          </div>
        </div>

        <div class="history-right">
          <strong>${fmt(r.amount)}</strong>
          <div class="history-actions">
            <button type="button" data-edit="${r.month}">編集</button>
            <button type="button" data-delete="${r.month}">削除</button>
          </div>
        </div>
      </article>
    `).join("");
  }

  function renderChart() {
    const svg = $("#savings-chart");
    const empty = $("#chart-empty");

    const data = recordsInRange().sort(
      (a, b) => a.month.localeCompare(b.month)
    );

    if (!data.length) {
      svg.innerHTML = "";
      empty.classList.remove("hidden");
      return;
    }

    empty.classList.add("hidden");

    let cumulative = state.starting_balance;

    const points = data.map(r => {
      cumulative += r.amount;
      return {
        month: r.month,
        value: cumulative
      };
    });

    const values = points.map(p => p.value);
    const maxValue = Math.max(...values, 0);
    const minValue = Math.min(...values, 0);

    const range = Math.max(maxValue - minValue, 1);

    const left = 54;
    const right = 620;
    const top = 18;
    const bottom = 174;

    const x = i =>
      points.length === 1
        ? (left + right) / 2
        : left + i * (right - left) / (points.length - 1);

    const y = v =>
      bottom - ((v - minValue) / range) * (bottom - top);

    const coords = points
      .map((p, i) => `${x(i)},${y(p.value)}`)
      .join(" ");

    const zeroY = y(0);

    const area = `${left},${zeroY} ${coords} ${right},${zeroY}`;

    const labels = [
      ...new Set([
        0,
        Math.floor((points.length - 1) / 2),
        points.length - 1
      ])
    ].map(i => points[i]);

    svg.innerHTML = `
      <defs>
        <linearGradient id="areaFill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stop-color="#76a98c" stop-opacity=".28"/>
          <stop offset="100%" stop-color="#76a98c" stop-opacity=".02"/>
        </linearGradient>
      </defs>

      <line
        x1="${left}"
        y1="${zeroY}"
        x2="${right}"
        y2="${zeroY}"
        stroke="#e5ece7"
      />

      <polygon
        points="${area}"
        fill="url(#areaFill)"
      />

      <polyline
        points="${coords}"
        fill="none"
        stroke="#347455"
        stroke-width="3"
        stroke-linecap="round"
        stroke-linejoin="round"
      />

      ${points.map((p, i) => `
        <circle
          cx="${x(i)}"
          cy="${y(p.value)}"
          r="4"
          fill="#347455"
          stroke="#fff"
          stroke-width="2"
        >
          <title>${monthLabel(p.month)} ${fmt(p.value)}</title>
        </circle>
      `).join("")}

      ${labels.map(p => {
        const i = points.indexOf(p);
        return `
          <text
            x="${x(i)}"
            y="201"
            text-anchor="middle"
            fill="#829087"
            font-size="12"
          >${p.month.replace("-", "/")}</text>
        `;
      }).join("")}

      <text
        x="3"
        y="22"
        fill="#829087"
        font-size="11"
      >${fmt(maxValue)}</text>

      <text
        x="3"
        y="174"
        fill="#829087"
        font-size="11"
      >${fmt(minValue)}</text>
    `;
  }

  function resetRecordForm() {
    editingMonth = null;
    $("#record-form").reset();
    $("#record-month").value = monthNow();

    $("#save-record").textContent = "記録を保存";
    $("#cancel-edit").classList.add("hidden");
  }

  $("#record-form").addEventListener("submit", e => {
    e.preventDefault();

    const month = $("#record-month").value;
    const amountText = $("#record-amount").value;
    const amount = Number(amountText);

    if (!month || !Number.isSafeInteger(amount)) {
      setMessage(
        "#record-message",
        "年月と金額を入力してください。",
        true
      );
      return;
    }

    if (month < state.start_month) {
      setMessage(
        "#record-message",
        "開始年月より前の記録です。設定の開始年月を確認してください。",
        true
      );
      return;
    }

    const existing = state.records.findIndex(
      r => r.month === month
    );

    if (existing >= 0) {
      state.records[existing].amount = amount;
    } else {
      state.records.push({
        month,
        amount
      });
    }

    if (!saveState()) return;

    resetRecordForm();
    render();

    setMessage(
      "#record-message",
      `${monthLabel(month)}の記録を保存しました。`
    );
  });

  $("#cancel-edit").addEventListener("click", () => {
    resetRecordForm();
    setMessage("#record-message", "");
  });

  $("#history-list").addEventListener("click", e => {
    const edit = e.target.closest("[data-edit]");
    const del = e.target.closest("[data-delete]");

    if (edit) {
      const record = state.records.find(
        r => r.month === edit.dataset.edit
      );

      if (!record) return;

      editingMonth = record.month;

      $("#record-month").value = record.month;
      $("#record-amount").value = record.amount;

      $("#save-record").textContent = "変更を保存";
      $("#cancel-edit").classList.remove("hidden");

      $("#record-month").scrollIntoView({
        behavior: "smooth",
        block: "center"
      });
    }

    if (del) {
      const month = del.dataset.delete;

      if (!confirm(`${monthLabel(month)}の記録を削除しますか？`)) {
        return;
      }

      state.records = state.records.filter(
        r => r.month !== month
      );

      saveState();
      render();
      showToast("記録を削除しました。");
    }
  });

  document.querySelectorAll(".forecast-option").forEach(button => {
    button.addEventListener("click", () => {
      selectedMonthly = Number(button.dataset.monthly);

      document.querySelectorAll(".forecast-option").forEach(item => {
        const active = item === button;

        item.classList.toggle("active", active);
        item.setAttribute("aria-pressed", String(active));
      });

      render();
    });
  });

  $("#settings-open").addEventListener("click", () =>
    $("#settings-dialog").showModal()
  );

  $("#settings-close").addEventListener("click", () =>
    $("#settings-dialog").close()
  );

  $("#settings-form").addEventListener("submit", e => {
    e.preventDefault();

    const balance = Number($("#starting-balance").value);
    const start = $("#start-month").value;

    if (!Number.isSafeInteger(balance) || balance < 0 || !start) {
      setMessage(
        "#settings-message",
        "正しい金額と開始年月を入力してください。",
        true
      );
      return;
    }

    if (state.records.some(r => r.month < start)) {
      setMessage(
        "#settings-message",
        "登録済み記録より後の開始年月には変更できません。先に該当記録を削除してください。",
        true
      );
      return;
    }

    state.starting_balance = balance;
    state.start_month = start;

    saveState();
    render();

    $("#settings-dialog").close();
    showToast("設定を保存しました。");
  });

  function downloadJSON(filename, data) {
    const blob = new Blob(
      [JSON.stringify(data, null, 2)],
      { type: "application/json" }
    );

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");

    a.href = url;
    a.download = filename;

    document.body.appendChild(a);
    a.click();
    a.remove();

    URL.revokeObjectURL(url);
  }

  $("#export-data").addEventListener("click", () => {
    downloadJSON(
      `my-savings-backup-${monthNow()}.json`,
      {
        app: "MY SAVINGS",
        version: 1,
        exported_at: new Date().toISOString(),
        ...state
      }
    );

    setMessage(
      "#backup-message",
      "バックアップを書き出しました。"
    );
  });

  $("#import-trigger").addEventListener("click", () =>
    $("#import-file").click()
  );

  $("#import-file").addEventListener("change", async e => {
    const file = e.target.files[0];

    if (!file) return;

    try {
      const data = JSON.parse(await file.text());

      if (
        !data ||
        !Array.isArray(data.records) ||
        !/^\d{4}-(0[1-9]|1[0-2])$/.test(data.start_month) ||
        !Number.isSafeInteger(Number(data.starting_balance)) ||
        Number(data.starting_balance) < 0
      ) {
        throw new Error("バックアップ形式が正しくありません。");
      }

      const records = data.records.map(r => {
        if (
          !r ||
          !/^\d{4}-(0[1-9]|1[0-2])$/.test(r.month) ||
          !Number.isSafeInteger(Number(r.amount))
        ) {
          throw new Error("記録データに不正な値があります。");
        }

        return {
          month: r.month,
          amount: Number(r.amount)
        };
      });

      if (
        !confirm(
          "現在の記録をバックアップの内容に置き換えて復元しますか？"
        )
      ) {
        return;
      }

      state = {
        starting_balance: Number(data.starting_balance),
        start_month: data.start_month,
        records
      };

      if (saveState()) {
        render();

        setMessage(
          "#backup-message",
          "バックアップを復元しました。"
        );

        showToast("復元しました。");
      }
    } catch (error) {
      setMessage(
        "#backup-message",
        error.message || "ファイルを読み込めませんでした。",
        true
      );
    } finally {
      e.target.value = "";
    }
  });

  $("#clear-data").addEventListener("click", () => {
    if (
      !confirm(
        "すべての貯金記録と設定を削除します。この操作は取り消せません。先にバックアップを保存しましたか？"
      )
    ) {
      return;
    }

    localStorage.removeItem(STORAGE_KEY);

    state = {
      starting_balance: 0,
      start_month: monthNow(),
      records: []
    };

    saveState();
    render();
    resetRecordForm();

    setMessage(
      "#backup-message",
      "すべてのデータを削除しました。"
    );
  });

  $("#record-month").value = monthNow();

  loadState();
  render();

  if (
    "serviceWorker" in navigator &&
    location.protocol.startsWith("http")
  ) {
    window.addEventListener("load", () =>
      navigator.serviceWorker
        .register("./sw.js")
        .catch(() => {})
    );
  }
})();