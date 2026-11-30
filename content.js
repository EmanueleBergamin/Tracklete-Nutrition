console.log("Tracklete AI Nutrition Logger loaded.");

const STORAGE_KEY_API = "tracklete_gemini_api_key";
const STORAGE_KEY_LOGS = "tracklete_nutrition_logs_v1";
const STORAGE_KEY_TARGETS = "tracklete_nutrition_targets_v1";
const STORAGE_KEY_COLLAPSED = "tracklete_nutrition_collapsed_v1";

function getTodayKey() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function getAllLogs() {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY_LOGS) || "{}");
    } catch {
        return {};
    }
}

function saveDayItems(dateKey, items) {
    const all = getAllLogs();
    all[dateKey] = items;
    localStorage.setItem(STORAGE_KEY_LOGS, JSON.stringify(all));
}

function getTargets() {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY_TARGETS)) || {
            kcal: 3000,
            protein: 180,
            carbs: 380,
            fat: 75
        };
    } catch {
        return { kcal: 3000, protein: 180, carbs: 380, fat: 75 };
    }
}

function saveTargets(targets) {
    localStorage.setItem(STORAGE_KEY_TARGETS, JSON.stringify(targets));
}

async function analyzeFoodWithAI(text, apiKey) {
    const models = [
        "gemini-3.5-flash-lite",
        "gemini-3.6-flash",
        "gemini-3.1-flash-lite",
        "gemini-3.8-flash"
    ];

    const prompt = `You are an expert sports nutritionist for endurance athletes (rowers). 
Parse the following food description into individual food items and estimate realistic calories (kcal) and macronutrients (protein, carbs, fat in grams) for each item.
If quantities are vague (e.g., "a bowl of oats"), use standard athlete portion sizes.

Food description:
"${text}"`;

    const payload = {
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
            temperature: 0.1,
            responseMimeType: "application/json",
            responseSchema: {
                type: "OBJECT",
                properties: {
                    items: {
                        type: "ARRAY",
                        items: {
                            type: "OBJECT",
                            properties: {
                                name: { type: "STRING", description: "Short clear item name with quantity, e.g., '3 scrambled eggs'" },
                                kcal: { type: "NUMBER" },
                                protein: { type: "NUMBER" },
                                carbs: { type: "NUMBER" },
                                fat: { type: "NUMBER" }
                            },
                            required: ["name", "kcal", "protein", "carbs", "fat"]
                        }
                    }
                },
                required: ["items"]
            }
        }
    };

    let lastError = null;

    for (const model of models) {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

        const response = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            const errData = await response.json().catch(() => ({}));
            lastError = new Error(errData?.error?.message || `API Error (${response.status})`);
            if (response.status === 503 || response.status === 429) continue;
            throw lastError;
        }

        const data = await response.json();
        const rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!rawJson) {
            lastError = new Error("Empty response from AI.");
            continue;
        }

        const parsed = JSON.parse(rawJson);
        return parsed.items || [];
    }

    throw lastError || new Error("All free models are currently busy. Please try again in a moment.");
}

function setNativeValue(element, value) {
    const prototype = element.tagName === 'TEXTAREA'
        ? window.HTMLTextAreaElement.prototype
        : window.HTMLInputElement.prototype;
    const nativeSetter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;

    if (nativeSetter) {
        nativeSetter.call(element, value);
    } else {
        element.value = value;
    }

    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
    element.dispatchEvent(new Event('blur', { bubbles: true }));
}

function insertIntoTrackleteComment(summaryText) {
    const isVisible = (el) => {
        if (!el || el.closest('#tracklete-nutrition-card')) return false;
        const style = window.getComputedStyle(el);
        return style.display !== 'none' && style.visibility !== 'hidden' && el.getClientRects().length > 0;
    };

    const textareas = Array.from(document.querySelectorAll('textarea')).filter(isVisible);
    const textInputs = Array.from(document.querySelectorAll('input[type="text"], input:not([type])')).filter(isVisible);
    const editables = Array.from(document.querySelectorAll('[contenteditable="true"]')).filter(isVisible);

    const scoreField = (el) => {
        const labelText = el.id ? (document.querySelector(`label[for="${el.id}"]`)?.textContent || '') : '';
        const parentText = el.parentElement?.textContent || '';
        const meta = `${el.name || ''} ${el.id || ''} ${el.placeholder || ''} ${el.getAttribute('formcontrolname') || ''} ${el.getAttribute('aria-label') || ''} ${labelText} ${parentText}`.toLowerCase();
        if (meta.includes('comment') || meta.includes('note') || meta.includes('remark') || meta.includes('opmerking')) return 10;
        if (el.tagName === 'TEXTAREA') return 5;
        return 1;
    };

    const allFields = [...textareas, ...textInputs].sort((a, b) => scoreField(b) - scoreField(a));
    const targetInput = allFields[0];

    if (targetInput) {
        const existing = (targetInput.value || "").trim();
        const updatedValue = existing.includes("Nutrition:")
            ? existing.replace(/Nutrition:.*$/m, summaryText)
            : (existing ? `${existing}\n${summaryText}` : summaryText);

        targetInput.focus();
        setNativeValue(targetInput, updatedValue);
        targetInput.style.transition = "box-shadow 0.3s";
        targetInput.style.boxShadow = "0 0 0 2px #2563eb";
        setTimeout(() => { targetInput.style.boxShadow = ""; }, 1500);
        return { success: true, method: "inserted" };
    }

    if (editables.length > 0) {
        const editor = editables[0];
        const existing = (editor.innerText || "").trim();
        editor.focus();
        editor.innerText = existing.includes("Nutrition:")
            ? existing.replace(/Nutrition:.*$/m, summaryText)
            : (existing ? `${existing}\n${summaryText}` : summaryText);
        editor.dispatchEvent(new Event('input', { bubbles: true }));
        return { success: true, method: "inserted" };
    }

    navigator.clipboard.writeText(summaryText);
    return { success: true, method: "copied" };
}

function buildCommentString(items) {
    const totals = items.reduce((acc, item) => ({
        kcal: acc.kcal + Math.round(item.kcal),
        protein: acc.protein + Math.round(item.protein),
        carbs: acc.carbs + Math.round(item.carbs),
        fat: acc.fat + Math.round(item.fat)
    }), { kcal: 0, protein: 0, carbs: 0, fat: 0 });

    return `Nutrition: ${totals.kcal} kcal | P: ${totals.protein}g | C: ${totals.carbs}g | F: ${totals.fat}g`;
}

function injectNutritionUI() {
    if (document.getElementById('tracklete-nutrition-card')) return;
    if (!document.body) return;

    const todayKey = getTodayKey();
    let isCollapsed = localStorage.getItem(STORAGE_KEY_COLLAPSED) !== "false"; // Default to compact pill on load

    const card = document.createElement('div');
    card.id = 'tracklete-nutrition-card';
    card.style.cssText = `
        position: fixed;
        bottom: 20px;
        right: 20px;
        z-index: 99999;
        width: ${isCollapsed ? 'auto' : '430px'};
        max-width: calc(100vw - 40px);
        background: #ffffff;
        border: 1px solid #cbd5e1;
        border-radius: 10px;
        padding: 10px 14px;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        color: #1e293b;
        box-shadow: 0 10px 25px rgba(0, 0, 0, 0.14);
    `;

    card.innerHTML = `
        <!-- Compact Floating Header -->
        <div id="tn-header" style="display: flex; justify-content: space-between; align-items: center; gap: 10px;">
            <div id="tn-header-title" style="display: flex; align-items: center; gap: 8px; cursor: pointer;">
                <span style="font-size: 16px;">🥗</span>
                <div>
                    <div style="font-size: 13px; font-weight: 700; color: #0f172a; line-height: 1.2;">Nutrition (${todayKey.slice(5)})</div>
                    <div id="tn-mini-badge" style="font-size: 11px; color: #475569; font-weight: 600;"></div>
                </div>
            </div>
            <div style="display: flex; align-items: center; gap: 6px;">
                <button id="tn-quick-copy" title="Copy calories & macros" style="background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 5px; padding: 4px 8px; font-size: 11px; cursor: pointer; color: #334155; font-weight: 600;">
                    📋 Copy
                </button>
                <button id="tn-toggle-settings" title="API Key & Targets" style="display: ${isCollapsed ? 'none' : 'inline-block'}; background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 5px; padding: 4px 7px; font-size: 11px; cursor: pointer; color: #334155;">
                    ⚙️
                </button>
                <button id="tn-toggle-collapse" style="background: #0f766e; border: none; border-radius: 5px; padding: 5px 9px; font-size: 11px; font-weight: 600; cursor: pointer; color: #ffffff;">
                    ${isCollapsed ? 'Open' : '✕'}
                </button>
            </div>
        </div>

        <!-- Expandable Drawer Body -->
        <div id="tn-body" style="display: ${isCollapsed ? 'none' : 'block'}; border-top: 1px solid #e2e8f0; margin-top: 10px; padding-top: 10px; max-height: 75vh; overflow-y: auto;">
            <!-- Settings Panel -->
            <div id="tn-settings-panel" style="display: none; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px; margin-bottom: 10px; font-size: 12px;">
                <div style="margin-bottom: 8px;">
                    <label style="display: block; font-weight: 600; margin-bottom: 3px;">Gemini API Key:</label>
                    <div style="display: flex; gap: 6px;">
                        <input type="password" id="tn-api-key-input" placeholder="AIzaSy..." style="flex: 1; padding: 5px 8px; border: 1px solid #cbd5e1; border-radius: 4px; font-size: 12px;" />
                        <a href="https://aistudio.google.com/apikey" target="_blank" style="font-size: 11px; color: #0284c7; align-self: center; text-decoration: none;">Free key ↗</a>
                    </div>
                </div>
                <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-bottom: 8px;">
                    <div>
                        <label style="display: block; font-size: 10px; color: #64748b;">Kcal</label>
                        <input type="number" id="tn-target-kcal" style="width: 100%; padding: 4px; border: 1px solid #cbd5e1; border-radius: 4px; font-size: 12px;" />
                    </div>
                    <div>
                        <label style="display: block; font-size: 10px; color: #64748b;">Protein</label>
                        <input type="number" id="tn-target-p" style="width: 100%; padding: 4px; border: 1px solid #cbd5e1; border-radius: 4px; font-size: 12px;" />
                    </div>
                    <div>
                        <label style="display: block; font-size: 10px; color: #64748b;">Carbs</label>
                        <input type="number" id="tn-target-c" style="width: 100%; padding: 4px; border: 1px solid #cbd5e1; border-radius: 4px; font-size: 12px;" />
                    </div>
                    <div>
                        <label style="display: block; font-size: 10px; color: #64748b;">Fat</label>
                        <input type="number" id="tn-target-f" style="width: 100%; padding: 4px; border: 1px solid #cbd5e1; border-radius: 4px; font-size: 12px;" />
                    </div>
                </div>
                <button id="tn-save-settings" style="background: #0284c7; color: #fff; border: none; border-radius: 4px; padding: 5px 12px; font-size: 11px; font-weight: 600; cursor: pointer;">
                    Save Settings
                </button>
            </div>

            <!-- Natural Language Meal Input -->
            <div style="margin-bottom: 8px;">
                <textarea id="tn-food-input" rows="2" placeholder="Describe meal (e.g. 90g oats, 30g whey, 1 banana)..." style="width: 100%; box-sizing: border-box; padding: 7px 9px; border: 1px solid #cbd5e1; border-radius: 5px; font-size: 12px; resize: vertical; margin-bottom: 6px;"></textarea>
                <button id="tn-analyze-btn" style="width: 100%; background: #16a34a; color: #fff; border: none; border-radius: 5px; padding: 7px 12px; font-size: 12px; font-weight: 600; cursor: pointer;">
                    + Analyze & Add Meal
                </button>
            </div>
            <div id="tn-status-msg" style="font-size: 11px; margin-bottom: 8px; display: none; word-break: break-word;"></div>

            <!-- Totals Progress Box -->
            <div id="tn-summary-box" style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px 10px; margin-bottom: 10px;"></div>

            <!-- Logged Items List -->
            <div id="tn-items-list" style="margin-bottom: 10px; max-height: 180px; overflow-y: auto;"></div>

            <!-- Bottom Actions -->
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px; padding-top: 6px; border-top: 1px solid #f1f5f9;">
                <button id="tn-clear-day" style="background: transparent; color: #dc2626; border: 1px solid #fecaca; border-radius: 5px; padding: 5px 9px; font-size: 11px; cursor: pointer;">
                    Clear
                </button>
                <div style="display: flex; gap: 6px;">
                    <button id="tn-copy-comment" style="background: #f1f5f9; color: #334155; border: 1px solid #cbd5e1; border-radius: 5px; padding: 5px 10px; font-size: 11px; font-weight: 600; cursor: pointer;">
                        📋 Copy
                    </button>
                    <button id="tn-insert-comment" style="background: #2563eb; color: #ffffff; border: none; border-radius: 5px; padding: 5px 11px; font-size: 11px; font-weight: 600; cursor: pointer;">
                        ⤵ Insert Comment
                    </button>
                </div>
            </div>
        </div>
    `;

    document.body.appendChild(card);

    // Wire up elements
    const bodyPanel = document.getElementById('tn-body');
    const collapseBtn = document.getElementById('tn-toggle-collapse');
    const settingsBtn = document.getElementById('tn-toggle-settings');
    const miniBadge = document.getElementById('tn-mini-badge');
    const settingsPanel = document.getElementById('tn-settings-panel');
    const apiKeyInput = document.getElementById('tn-api-key-input');
    const targetKcalInput = document.getElementById('tn-target-kcal');
    const targetPInput = document.getElementById('tn-target-p');
    const targetCInput = document.getElementById('tn-target-c');
    const targetFInput = document.getElementById('tn-target-f');
    const foodInput = document.getElementById('tn-food-input');
    const analyzeBtn = document.getElementById('tn-analyze-btn');
    const statusMsg = document.getElementById('tn-status-msg');
    const summaryBox = document.getElementById('tn-summary-box');
    const itemsList = document.getElementById('tn-items-list');

    function toggleCollapse(forceOpen = null) {
        isCollapsed = forceOpen !== null ? !forceOpen : !isCollapsed;
        localStorage.setItem(STORAGE_KEY_COLLAPSED, String(isCollapsed));
        bodyPanel.style.display = isCollapsed ? 'none' : 'block';
        settingsBtn.style.display = isCollapsed ? 'none' : 'inline-block';
        card.style.width = isCollapsed ? 'auto' : '430px';
        collapseBtn.textContent = isCollapsed ? 'Open' : '✕';
        collapseBtn.style.background = isCollapsed ? '#0f766e' : '#64748b';
    }

    collapseBtn.addEventListener('click', () => toggleCollapse());
    document.getElementById('tn-header-title').addEventListener('click', () => toggleCollapse());

    const savedKey = localStorage.getItem(STORAGE_KEY_API) || "";
    apiKeyInput.value = savedKey;
    if (!savedKey) {
        toggleCollapse(true);
        settingsPanel.style.display = "block";
    }

    const currentTargets = getTargets();
    targetKcalInput.value = currentTargets.kcal;
    targetPInput.value = currentTargets.protein;
    targetCInput.value = currentTargets.carbs;
    targetFInput.value = currentTargets.fat;

    function showStatus(msg, isError = false) {
        statusMsg.textContent = msg;
        statusMsg.style.display = "block";
        statusMsg.style.color = isError ? "#dc2626" : "#0284c7";
    }

    function render() {
        const items = getAllLogs()[todayKey] || [];
        const targets = getTargets();

        const totals = items.reduce((acc, item) => ({
            kcal: acc.kcal + Math.round(item.kcal),
            protein: acc.protein + Math.round(item.protein),
            carbs: acc.carbs + Math.round(item.carbs),
            fat: acc.fat + Math.round(item.fat)
        }), { kcal: 0, protein: 0, carbs: 0, fat: 0 });

        miniBadge.textContent = `${totals.kcal} kcal · ${totals.protein}P / ${totals.carbs}C / ${totals.fat}F`;

        const kcalPct = targets.kcal > 0 ? Math.min(100, Math.round((totals.kcal / targets.kcal) * 100)) : 0;

        summaryBox.innerHTML = `
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 5px; font-size: 12px;">
                <div>
                    <strong style="font-size: 14px; color: #0f172a;">${totals.kcal}</strong> / ${targets.kcal} kcal (${kcalPct}%)
                </div>
                <div style="display: flex; gap: 8px; font-size: 11px;">
                    <span><strong style="color: #2563eb;">P:</strong> ${totals.protein}/${targets.protein}g</span>
                    <span><strong style="color: #16a34a;">C:</strong> ${totals.carbs}/${targets.carbs}g</span>
                    <span><strong style="color: #d97706;">F:</strong> ${totals.fat}/${targets.fat}g</span>
                </div>
            </div>
            <div style="width: 100%; height: 6px; background: #e2e8f0; border-radius: 3px; overflow: hidden;">
                <div style="width: ${kcalPct}%; height: 100%; background: ${totals.kcal > targets.kcal * 1.1 ? '#ef4444' : '#16a34a'}; transition: width 0.3s;"></div>
            </div>
        `;

        if (items.length === 0) {
            itemsList.innerHTML = `<div style="font-size: 11px; color: #94a3b8; font-style: italic; text-align: center; padding: 6px 0;">No meals logged yet today.</div>`;
        } else {
            itemsList.innerHTML = `
                <table style="width: 100%; border-collapse: collapse; font-size: 11px;">
                    <thead>
                        <tr style="border-bottom: 1px solid #e2e8f0; text-align: left; color: #64748b;">
                            <th style="padding: 4px 2px;">Item</th>
                            <th style="padding: 4px 2px;">Kcal</th>
                            <th style="padding: 4px 2px;">P</th>
                            <th style="padding: 4px 2px;">C</th>
                            <th style="padding: 4px 2px;">F</th>
                            <th style="padding: 4px 2px; width: 20px;"></th>
                        </tr>
                    </thead>
                    <tbody>
                        ${items.map((item, idx) => `
                            <tr style="border-bottom: 1px solid #f1f5f9;">
                                <td style="padding: 5px 2px; font-weight: 500;">${item.name}</td>
                                <td style="padding: 5px 2px;">${Math.round(item.kcal)}</td>
                                <td style="padding: 5px 2px; color: #2563eb;">${Math.round(item.protein)}g</td>
                                <td style="padding: 5px 2px; color: #16a34a;">${Math.round(item.carbs)}g</td>
                                <td style="padding: 5px 2px; color: #d97706;">${Math.round(item.fat)}g</td>
                                <td style="padding: 5px 2px; text-align: right;">
                                    <button data-idx="${idx}" class="tn-del-item" style="background: none; border: none; color: #94a3b8; cursor: pointer; font-weight: bold;" title="Remove">✕</button>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            `;

            itemsList.querySelectorAll('.tn-del-item').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    const idx = parseInt(e.target.getAttribute('data-idx'));
                    const current = getAllLogs()[todayKey] || [];
                    current.splice(idx, 1);
                    saveDayItems(todayKey, current);
                    render();
                });
            });
        }
    }

    settingsBtn.addEventListener('click', () => {
        settingsPanel.style.display = settingsPanel.style.display === "none" ? "block" : "none";
    });

    document.getElementById('tn-save-settings').addEventListener('click', () => {
        localStorage.setItem(STORAGE_KEY_API, apiKeyInput.value.trim());
        saveTargets({
            kcal: parseInt(targetKcalInput.value) || 3000,
            protein: parseInt(targetPInput.value) || 180,
            carbs: parseInt(targetCInput.value) || 380,
            fat: parseInt(targetFInput.value) || 75
        });
        settingsPanel.style.display = "none";
        showStatus("Settings saved!");
        render();
    });

    analyzeBtn.addEventListener('click', async () => {
        const text = foodInput.value.trim();
        const apiKey = localStorage.getItem(STORAGE_KEY_API);

        if (!apiKey) {
            settingsPanel.style.display = "block";
            showStatus("Enter your Gemini API key in Settings first.", true);
            return;
        }
        if (!text) return;

        analyzeBtn.disabled = true;
        analyzeBtn.textContent = "Analyzing...";
        showStatus("Calculating calories and macros...");

        try {
            const newItems = await analyzeFoodWithAI(text, apiKey);
            const existing = getAllLogs()[todayKey] || [];
            saveDayItems(todayKey, [...existing, ...newItems]);
            foodInput.value = "";
            statusMsg.style.display = "none";
            render();
        } catch (err) {
            showStatus(`Error: ${err.message}`, true);
        } finally {
            analyzeBtn.disabled = false;
            analyzeBtn.textContent = "+ Analyze & Add Meal";
        }
    });

    document.getElementById('tn-clear-day').addEventListener('click', () => {
        saveDayItems(todayKey, []);
        render();
    });

    function copySummary() {
        const items = getAllLogs()[todayKey] || [];
        if (items.length === 0) return;
        const summary = buildCommentString(items);
        navigator.clipboard.writeText(summary);
        const quickBtn = document.getElementById('tn-quick-copy');
        quickBtn.textContent = "✓ Copied";
        setTimeout(() => { quickBtn.textContent = "📋 Copy"; }, 1500);
        showStatus(`Copied: ${summary}`);
    }

    document.getElementById('tn-copy-comment').addEventListener('click', copySummary);
    document.getElementById('tn-quick-copy').addEventListener('click', copySummary);

    document.getElementById('tn-insert-comment').addEventListener('click', () => {
        const items = getAllLogs()[todayKey] || [];
        if (items.length === 0) {
            showStatus("Log at least one food item first.", true);
            return;
        }
        const summary = buildCommentString(items);
        const res = insertIntoTrackleteComment(summary);
        if (res.method === "inserted") {
            showStatus(`Inserted: ${summary}`);
        } else {
            showStatus(`Open the Bodystats comment box first — copied to clipboard!`);
        }
    });

    render();
}

function handleRouteCheck() {
    const isBodystats = window.location.href.toLowerCase().includes('bodystats');
    const existingCard = document.getElementById('tracklete-nutrition-card');

    if (isBodystats && !existingCard) {
        setTimeout(injectNutritionUI, 500);
    } else if (!isBodystats && existingCard) {
        existingCard.remove();
    }
}

window.addEventListener('hashchange', handleRouteCheck);
window.addEventListener('popstate', handleRouteCheck);
setInterval(handleRouteCheck, 1500);
handleRouteCheck();