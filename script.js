function $(id) {
    return document.getElementById(id);
}

function normalizeHex(value) {
    if (!value) return null;
    let v = String(value).trim();
    if (v[0] !== "#") v = "#" + v;
    if (/^#[0-9a-fA-F]{3}$/.test(v)) {
        v = "#" + v[1] + v[1] + v[2] + v[2] + v[3] + v[3];
    }
    if (!/^#[0-9a-fA-F]{6}$/.test(v)) return null;
    return v.toLowerCase();
}

function hexToRgb(hex) {
    const h = normalizeHex(hex);
    if (!h) return null;
    const r = parseInt(h.slice(1, 3), 16);
    const g = parseInt(h.slice(3, 5), 16);
    const b = parseInt(h.slice(5, 7), 16);
    return { r, g, b };
}

function srgbToLinear(c) {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function relativeLuminance(rgb) {
    const R = srgbToLinear(rgb.r);
    const G = srgbToLinear(rgb.g);
    const B = srgbToLinear(rgb.b);
    return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

function contrastRatio(fgHex, bgHex) {
    const fg = hexToRgb(fgHex);
    const bg = hexToRgb(bgHex);
    if (!fg || !bg) return null;
    const L1 = relativeLuminance(fg);
    const L2 = relativeLuminance(bg);
    const lighter = Math.max(L1, L2);
    const darker = Math.min(L1, L2);
    return (lighter + 0.05) / (darker + 0.05);
}

function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}

function downloadDataUrl(dataUrl, filename) {
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
}

const state = {
    lastCanvas: null,
    lastSvg: null,
    lastText: "",
    logoDataUrl: null,
    savedQrId: null,
    apiBaseUrl: (() => {
        // When opened from the filesystem, browsers report origin as "null".
        // In that case, fall back to the local dev server.
        if (window.location.protocol === "file:" || window.location.origin === "null") {
            return "http://localhost:3000";
        }
        return window.location.origin;
    })(),
};

function setError(message) {
    const box = $("errorBox");
    if (!message) {
        box.hidden = true;
        box.textContent = "";
        return;
    }
    box.hidden = false;
    box.textContent = message;
}

function setDownloadsEnabled(enabled) {
    $("btnPng").disabled = !enabled;
    $("btnSvg").disabled = !enabled;
    $("btnPdf").disabled = !enabled;
    $("btnSave").disabled = !enabled;
}

function syncColorInputs(colorId, textId) {
    const color = $(colorId);
    const text = $(textId);
    const normalized = normalizeHex(text.value);
    if (normalized) {
        color.value = normalized;
        text.value = normalized;
        setError(null);
        return true;
    }
    setError("Please enter a valid hex color like #111827");
    return false;
}

function updateContrastUI() {
    const ratioEl = $("contrastRatio");
    const verdictEl = $("contrastVerdict");

    if ($("bgTransparent").checked) {
        ratioEl.textContent = "—";
        verdictEl.textContent = "Transparent (N/A)";
        verdictEl.className = "badge";
        return;
    }

    const fg = $("fgColor").value;
    const bg = $("bgColor").value;
    const ratio = contrastRatio(fg, bg);

    if (ratio == null) {
        ratioEl.textContent = "—";
        verdictEl.textContent = "—";
        verdictEl.className = "badge";
        return;
    }

    const rounded = Math.round(ratio * 100) / 100;
    ratioEl.textContent = `${rounded}:1`;

    // WCAG AA for normal text: 4.5:1 (we use this as a helpful default target).
    if (ratio >= 7) {
        verdictEl.textContent = "Pass (AAA)";
        verdictEl.className = "badge ok";
    } else if (ratio >= 4.5) {
        verdictEl.textContent = "Pass (AA)";
        verdictEl.className = "badge ok";
    } else if (ratio >= 3) {
        verdictEl.textContent = "Borderline";
        verdictEl.className = "badge warn";
    } else {
        verdictEl.textContent = "Fail";
        verdictEl.className = "badge bad";
    }
}

function updateSizeLabel() {
    const size = Number($("size").value);
    $("sizeLabel").textContent = `(${size}px)`;
}

function updateLogoScaleLabel() {
    const pct = Number($("logoScale").value);
    $("logoScaleLabel").textContent = `(${pct}%)`;
}

function getOptions() {
    const text = $("qrText").value.trim();
    const size = Number($("size").value);
    const ecc = $("ecc").value;
    const margin = Number($("margin").value);
    const fg = $("fgColor").value;
    const bg = $("bgColor").value;
    const bgTransparent = $("bgTransparent").checked;
    const logoEnabled = $("logoEnabled").checked;
    const logoScalePct = Number($("logoScale").value);
    const logoPad = $("logoPad").checked;

    return {
        text,
        size,
        ecc,
        margin,
        fg,
        bg,
        bgTransparent,
        logoEnabled,
        logoScalePct,
        logoPad,
    };
}

function roundedRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
}

async function drawLogoOnCanvas(canvas, opts) {
    if (!opts.logoEnabled || !state.logoDataUrl) return;

    const img = await new Promise((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = () => reject(new Error("Logo image failed to load"));
        i.src = state.logoDataUrl;
    });

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const size = canvas.width; // canvas is square
    const logoSize = Math.round((size * opts.logoScalePct) / 100);
    const x = Math.round((size - logoSize) / 2);
    const y = Math.round((size - logoSize) / 2);

    // Optional safety pad behind logo (clears QR modules visually)
    if (opts.logoPad) {
        const pad = Math.round(logoSize * 0.16);
        const padX = x - pad;
        const padY = y - pad;
        const padW = logoSize + pad * 2;
        const padH = logoSize + pad * 2;
        const r = Math.round(Math.min(padW, padH) * 0.12);

        ctx.save();
        roundedRect(ctx, padX, padY, padW, padH, r);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
        ctx.restore();
    }

    // Draw the logo, preserving aspect ratio and fitting in the square.
    const scale = Math.min(logoSize / img.width, logoSize / img.height);
    const drawW = Math.round(img.width * scale);
    const drawH = Math.round(img.height * scale);
    const drawX = Math.round((size - drawW) / 2);
    const drawY = Math.round((size - drawH) / 2);

    ctx.drawImage(img, drawX, drawY, drawW, drawH);
}

function svgWithLogo(svgText, opts) {
    if (!opts.logoEnabled || !state.logoDataUrl) return svgText;

    // Inject an <image> element into the SVG at the center.
    // QRCode.toString outputs an <svg ...>...</svg>
    const viewBoxMatch = svgText.match(/viewBox="([^"]+)"/i);
    if (!viewBoxMatch) return svgText;

    const parts = viewBoxMatch[1].split(/\s+/).map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return svgText;

    const vbW = parts[2];
    const vbH = parts[3];
    const logoSize = (Math.min(vbW, vbH) * opts.logoScalePct) / 100;
    const x = (vbW - logoSize) / 2;
    const y = (vbH - logoSize) / 2;

    const padEnabled = opts.logoPad;
    const pad = logoSize * 0.16;
    const padX = x - pad;
    const padY = y - pad;
    const padW = logoSize + pad * 2;
    const padH = logoSize + pad * 2;
    const r = Math.min(padW, padH) * 0.12;

    const padRect = padEnabled
        ? `<rect x="${padX}" y="${padY}" width="${padW}" height="${padH}" rx="${r}" ry="${r}" fill="#ffffff"/>`
        : "";

    const imageEl = `<image href="${state.logoDataUrl}" x="${x}" y="${y}" width="${logoSize}" height="${logoSize}" preserveAspectRatio="xMidYMid meet" />`;

    // Insert just before closing </svg>
    return svgText.replace(/<\/svg>\s*$/i, `${padRect}${imageEl}</svg>`);
}

async function generateQR() {
    setError(null);

    if (!window.QRCode) {
        setError("QR library failed to load. Check your internet connection and refresh.");
        return;
    }

    const { text, size, ecc, margin, fg, bg, bgTransparent, logoEnabled, logoScalePct, logoPad } = getOptions();
    const qrBox = $("qrBox");

    qrBox.innerHTML = "";
    state.lastCanvas = null;
    state.lastSvg = null;
    state.lastText = text;
    setDownloadsEnabled(false);

    updateContrastUI();

    if (!text) {
        return;
    }

    // Render canvas preview (also used for PNG/PDF exports)
    const canvas = document.createElement("canvas");
    qrBox.appendChild(canvas);

    const lightColor = bgTransparent ? "#0000" : bg;
    const canvasOpts = {
        errorCorrectionLevel: ecc,
        width: size,
        margin,
        color: {
            dark: fg,
            light: lightColor,
        },
    };

    try {
        await new Promise((resolve, reject) => {
            window.QRCode.toCanvas(canvas, text, canvasOpts, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        await drawLogoOnCanvas(canvas, { logoEnabled, logoScalePct, logoPad });
        state.lastCanvas = canvas;
    } catch (e) {
        console.error(e);
        setError("Could not generate QR. Try shorter text or different settings.");
        return;
    }

    // Generate SVG for download
    try {
        const svg = await new Promise((resolve, reject) => {
            window.QRCode.toString(
                text,
                {
                    type: "svg",
                    errorCorrectionLevel: ecc,
                    margin,
                    color: { dark: fg, light: lightColor },
                },
                (err, svgText) => {
                    if (err) reject(err);
                    else resolve(svgText);
                }
            );
        });
        state.lastSvg = svgWithLogo(svg, { logoEnabled, logoScalePct, logoPad });
    } catch (e) {
        // Not fatal for preview; downloads will handle absence.
        console.warn("SVG generation failed", e);
        state.lastSvg = null;
    }

    // Hide placeholder and quote after generation
    setDownloadsEnabled(true);
    state.savedQrId = null; // Reset saved ID when regenerating
    $("shareLinkBox").style.display = "none";
}

function getSafeFileBase() {
    const raw = $("fileName").value.trim() || "qr-code";
    return raw.replace(/[\\/:*?"<>|]+/g, "-");
}

function onDownloadPng() {
    if (!state.lastCanvas) return;
    const base = getSafeFileBase();
    const dataUrl = state.lastCanvas.toDataURL("image/png");
    downloadDataUrl(dataUrl, `${base}.png`);
}

function onDownloadSvg() {
    if (!state.lastSvg) {
        setError("SVG is not available right now. Try generating again.");
        return;
    }
    const base = getSafeFileBase();
    const blob = new Blob([state.lastSvg], { type: "image/svg+xml;charset=utf-8" });
    downloadBlob(blob, `${base}.svg`);
}

function onDownloadPdf() {
    if (!state.lastCanvas) return;
    if (!window.jspdf || !window.jspdf.jsPDF) {
        setError("PDF library failed to load. Refresh the page and try again.");
        return;
    }

    const base = getSafeFileBase();
    const dataUrl = state.lastCanvas.toDataURL("image/png");
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: "mm", format: "a4" });

    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();

    // Fit QR nicely on the page with padding.
    const padding = 18;
    const maxW = pageW - padding * 2;
    const maxH = pageH - padding * 2;
    const size = Math.min(maxW, maxH);
    const x = (pageW - size) / 2;
    const y = (pageH - size) / 2;

    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, pageW, pageH, "F");
    doc.addImage(dataUrl, "PNG", x, y, size, size);
    doc.save(`${base}.pdf`);
}

async function onSaveQR() {
    if (!state.lastCanvas) return;

    setError(null);
    $("btnSave").disabled = true;
    $("btnSave").textContent = "Saving...";

    try {
        const opts = getOptions();
        const response = await fetch(`${state.apiBaseUrl}/api/save`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                text: opts.text,
                size: opts.size,
                ecc: opts.ecc,
                margin: opts.margin,
                fgColor: opts.fg,
                bgColor: opts.bg,
                transparentBg: $("bgTransparent").checked,
                logoUrl: state.logoDataUrl || null,
                logoScale: opts.logoScalePct,
                logoPad: opts.logoPad,
            }),
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Failed to save QR code");
        }

        state.savedQrId = data.id;
        const shareUrl = `${state.apiBaseUrl}${data.shareUrl}`;
        $("shareLink").value = shareUrl;
        $("shareLinkBox").style.display = "block";
        setError(null);
    } catch (error) {
        console.error("Error saving QR code:", error);
        setError(`Failed to save: ${error.message}. Make sure the backend server is running.`);
    } finally {
        $("btnSave").disabled = false;
        $("btnSave").textContent = "Save & Get Share Link";
    }
}

function onCopyLink() {
    const linkInput = $("shareLink");
    linkInput.select();
    linkInput.setSelectionRange(0, 99999); // For mobile
    try {
        document.execCommand("copy");
        const btn = $("btnCopyLink");
        const originalText = btn.textContent;
        btn.textContent = "Copied!";
        setTimeout(() => {
            btn.textContent = originalText;
        }, 2000);
    } catch (err) {
        // Fallback: copy to clipboard API
        navigator.clipboard.writeText(linkInput.value).then(() => {
            const btn = $("btnCopyLink");
            const originalText = btn.textContent;
            btn.textContent = "Copied!";
            setTimeout(() => {
                btn.textContent = originalText;
            }, 2000);
        });
    }
}

function bind() {
    updateSizeLabel();
    updateLogoScaleLabel();
    updateContrastUI();
    setDownloadsEnabled(false);

    $("btnGenerate").addEventListener("click", generateQR);
    $("btnPng").addEventListener("click", onDownloadPng);
    $("btnSvg").addEventListener("click", onDownloadSvg);
    $("btnPdf").addEventListener("click", onDownloadPdf);
    $("btnSave").addEventListener("click", onSaveQR);
    $("btnCopyLink").addEventListener("click", onCopyLink);

    $("size").addEventListener("input", () => {
        updateSizeLabel();
        // live preview when already generated
        if ($("qrText").value.trim()) generateQR();
    });
    $("ecc").addEventListener("change", () => {
        if ($("qrText").value.trim()) generateQR();
    });
    $("margin").addEventListener("change", () => {
        if ($("qrText").value.trim()) generateQR();
    });

    $("logoScale").addEventListener("input", () => {
        updateLogoScaleLabel();
        if ($("qrText").value.trim()) generateQR();
    });

    $("logoEnabled").addEventListener("change", () => {
        if ($("qrText").value.trim()) generateQR();
    });

    $("logoPad").addEventListener("change", () => {
        if ($("qrText").value.trim()) generateQR();
    });

    $("logoFile").addEventListener("change", async (e) => {
        const file = e.target && e.target.files && e.target.files[0];
        if (!file) return;

        if (!file.type || !file.type.startsWith("image/")) {
            setError("Please upload an image file (PNG, JPG, SVG, etc.)");
            return;
        }

        // Read as Data URL so it can be drawn on canvas and embedded in SVG.
        state.logoDataUrl = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(new Error("Failed to read image"));
            reader.readAsDataURL(file);
        });

        $("btnClearLogo").disabled = false;
        $("logoEnabled").checked = true;
        if ($("qrText").value.trim()) generateQR();
    });

    $("btnClearLogo").addEventListener("click", () => {
        state.logoDataUrl = null;
        $("logoFile").value = "";
        $("btnClearLogo").disabled = true;
        if ($("qrText").value.trim()) generateQR();
    });

    $("fgColor").addEventListener("input", () => {
        $("fgColorText").value = $("fgColor").value;
        updateContrastUI();
        if ($("qrText").value.trim()) generateQR();
    });
    $("bgColor").addEventListener("input", () => {
        $("bgColorText").value = $("bgColor").value;
        updateContrastUI();
        if ($("qrText").value.trim()) generateQR();
    });

    $("fgColorText").addEventListener("change", () => {
        if (syncColorInputs("fgColor", "fgColorText")) {
            updateContrastUI();
            if ($("qrText").value.trim()) generateQR();
        }
    });
    $("bgColorText").addEventListener("change", () => {
        if (syncColorInputs("bgColor", "bgColorText")) {
            updateContrastUI();
            if ($("qrText").value.trim()) generateQR();
        }
    });

    $("bgTransparent").addEventListener("change", () => {
        const transparent = $("bgTransparent").checked;
        $("bgColor").disabled = transparent;
        $("bgColorText").disabled = transparent;
        updateContrastUI();
        if ($("qrText").value.trim()) generateQR();
    });

    $("qrText").addEventListener("keydown", (e) => {
        if (e.key === "Enter") generateQR();
    });
}

document.addEventListener("DOMContentLoaded", bind);