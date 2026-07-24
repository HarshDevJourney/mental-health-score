// =====================================================================
// CONFIG — point this at wherever your FastAPI (main.py) is running
// =====================================================================
const API_BASE = "http://127.0.0.1:8000";

// =====================================================================
// SEGMENTED CONTROLS (gender / academic level / purpose / stress)
// =====================================================================
document.querySelectorAll(".segmented").forEach((group) => {
  group.addEventListener("click", (e) => {
    const btn = e.target.closest(".segmented__opt");
    if (!btn) return;
    group.querySelectorAll(".segmented__opt").forEach((b) => b.classList.remove("is-active"));
    btn.classList.add("is-active");
  });
});

function segmentedValue(name) {
  const group = document.querySelector(`.segmented[data-name="${name}"]`);
  return group.querySelector(".is-active")?.dataset.value ?? null;
}

// =====================================================================
// LIVE SLIDER LABEL
// =====================================================================
const unlocksInput = document.getElementById("unlocks");
const unlocksVal = document.getElementById("unlocksVal");
unlocksInput.addEventListener("input", () => {
  unlocksVal.textContent = unlocksInput.value;
});

// =====================================================================
// GAUGE / DIAL RENDERING
// Sweep: 270°, measured clockwise from "up". -135° (low) → +135° (high)
// =====================================================================
const SWEEP_START = -135;
const SWEEP_END = 135;
const RADIUS = 92;
const CENTER = 110;

function pointOnCircle(angleDeg, r) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: CENTER + r * Math.sin(rad),
    y: CENTER - r * Math.cos(rad),
  };
}

function arcPath(startDeg, endDeg) {
  const start = pointOnCircle(startDeg, RADIUS);
  const end = pointOnCircle(endDeg, RADIUS);
  const largeArc = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
  return `M ${start.x} ${start.y} A ${RADIUS} ${RADIUS} 0 ${largeArc} 1 ${end.x} ${end.y}`;
}

function zoneFor(score) {
  if (score <= 3) {
    return {
      key: "strained",
      label: "Strained",
      color: "#B4483A",
      copy: "Your inputs point to real strain — sleep, stress, and screen habits are pulling in the same direction. Small, consistent changes to sleep and offline time tend to move this number the most.",
    };
  }
  if (score <= 5) {
    return {
      key: "steady",
      label: "Steady",
      color: "#C9873A",
      copy: "You're holding steady but there's some friction. A closer look at stress load and daily unlocks could free up headroom.",
    };
  }
  if (score <= 7) {
    return {
      key: "balanced",
      label: "Balanced",
      color: "#3F8F63",
      copy: "A solid, balanced signal. Your study, rest, and screen time are broadly in sync — worth protecting as-is.",
    };
  }
  return {
    key: "thriving",
    label: "Thriving",
    color: "#1B4D3E",
    copy: "A strong signal. Whatever routine you've built around sleep, activity, and screen time is clearly working in your favor.",
  };
}

function renderDial({ arcEl, needleEl, valueEl }, score /* 0-10 */) {
  const clamped = Math.max(0, Math.min(10, score));
  const fraction = clamped / 10;
  const angle = SWEEP_START + fraction * (SWEEP_END - SWEEP_START);
  const zone = zoneFor(clamped);

  arcEl.setAttribute("d", arcPath(SWEEP_START, angle));
  arcEl.style.stroke = zone.color;
  needleEl.setAttribute("transform", `rotate(${angle} ${CENTER} ${CENTER})`);
  valueEl.textContent = clamped.toFixed(1);

  return zone;
}

// =====================================================================
// STAT CHIPS — quick read on the three lifestyle inputs vs. benchmarks
// =====================================================================
function buildStats(payload) {
  const stats = [];

  // Sleep benchmark: 7-9h recommended
  if (payload.sleep_hours_per_night < 6) {
    stats.push({ label: "Sleep", value: `${payload.sleep_hours_per_night}h`, tone: "bad" });
  } else if (payload.sleep_hours_per_night < 7) {
    stats.push({ label: "Sleep", value: `${payload.sleep_hours_per_night}h`, tone: "warn" });
  } else {
    stats.push({ label: "Sleep", value: `${payload.sleep_hours_per_night}h`, tone: "good" });
  }

  // Screen time benchmark
  if (payload.avg_daily_usage_hours > 6) {
    stats.push({ label: "Screen time", value: `${payload.avg_daily_usage_hours}h`, tone: "bad" });
  } else if (payload.avg_daily_usage_hours > 3) {
    stats.push({ label: "Screen time", value: `${payload.avg_daily_usage_hours}h`, tone: "warn" });
  } else {
    stats.push({ label: "Screen time", value: `${payload.avg_daily_usage_hours}h`, tone: "good" });
  }

  // Physical activity benchmark
  if (payload.physical_activity_hours < 0.3) {
    stats.push({ label: "Activity", value: `${payload.physical_activity_hours}h`, tone: "bad" });
  } else if (payload.physical_activity_hours < 1) {
    stats.push({ label: "Activity", value: `${payload.physical_activity_hours}h`, tone: "warn" });
  } else {
    stats.push({ label: "Activity", value: `${payload.physical_activity_hours}h`, tone: "good" });
  }

  return stats;
}

function renderStats(stats) {
  const container = document.getElementById("resultStats");
  container.innerHTML = "";
  stats.forEach((s) => {
    const el = document.createElement("div");
    el.className = `stat stat--${s.tone}`;
    el.innerHTML = `<span class="stat__label">${s.label}</span><span class="stat__value">${s.value}</span>`;
    container.appendChild(el);
  });
}

// =====================================================================
// FORM SUBMIT → API CALL
// =====================================================================
const form = document.getElementById("signalForm");
const submitBtn = document.getElementById("submitBtn");
const formError = document.getElementById("formError");
const resultEl = document.getElementById("result");

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  formError.hidden = true;

  const payload = {
    age: Number(document.getElementById("age").value),
    gender: segmentedValue("gender"),
    country: document.getElementById("country").value.trim() || "Other",
    academic_level: segmentedValue("academic_level"),
    most_used_platform: document.getElementById("platform").value,
    purpose_of_use: segmentedValue("purpose_of_use"),
    avg_daily_usage_hours: Number(document.getElementById("usage").value),
    daily_unlocks: Number(document.getElementById("unlocks").value),
    study_hours: Number(document.getElementById("study").value),
    physical_activity_hours: Number(document.getElementById("activity").value),
    sleep_hours_per_night: Number(document.getElementById("sleep").value),
    stress_level: segmentedValue("stress_level"),
  };

  submitBtn.classList.add("is-loading");
  submitBtn.disabled = true;

  try {
    const response = await fetch(`${API_BASE}/predict`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const detail = await response.json().catch(() => null);
      throw new Error(detail?.detail ? JSON.stringify(detail.detail) : `Request failed (${response.status})`);
    }

    const data = await response.json();
    const score = data.predicted_mental_health_score;

    const zone = renderDial(
      {
        arcEl: document.getElementById("resultArc"),
        needleEl: document.getElementById("resultNeedle"),
        valueEl: document.getElementById("resultValue"),
      },
      score
    );
    renderDial(
      {
        arcEl: document.getElementById("dialArc"),
        needleEl: document.getElementById("dialNeedle"),
        valueEl: document.getElementById("dialValue"),
      },
      score
    );

    document.getElementById("resultZone").textContent = zone.label;
    document.getElementById("resultZone").style.color = zone.color;
    document.getElementById("resultCopy").textContent = zone.copy;
    renderStats(buildStats(payload));

    resultEl.hidden = false;
    resultEl.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (err) {
    formError.textContent =
      err.message === "Failed to fetch"
        ? `Couldn't reach the API at ${API_BASE}. Make sure "uvicorn main:app --reload" is running.`
        : `Something went wrong: ${err.message}`;
    formError.hidden = false;
  } finally {
    submitBtn.classList.remove("is-loading");
    submitBtn.disabled = false;
  }
});

document.getElementById("resultClose").addEventListener("click", () => {
  resultEl.hidden = true;
});
document.getElementById("resultAgain").addEventListener("click", () => {
  resultEl.hidden = true;
  form.scrollIntoView({ behavior: "smooth", block: "start" });
});