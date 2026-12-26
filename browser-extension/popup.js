let latestSpec = null;

const statusEl = document.getElementById('status');
const warnEl = document.getElementById('loginWarn');
const downloadBtn = document.getElementById('download');
const sendBtn = document.getElementById('send');
const licenseNoticeEl = document.getElementById('licenseNotice');
const ackLicenseEl = document.getElementById('ackLicense');

const LICENSE_ACK_KEY = 'cmai_license_notice_ack_v1';
if (localStorage.getItem(LICENSE_ACK_KEY) === '1' && licenseNoticeEl) {
  licenseNoticeEl.style.display = 'none';
}
if (ackLicenseEl) {
  ackLicenseEl.addEventListener('change', () => {
    if (ackLicenseEl.checked) {
      localStorage.setItem(LICENSE_ACK_KEY, '1');
    } else {
      localStorage.removeItem(LICENSE_ACK_KEY);
    }
  });
}

function setStatus(msg, isError = false) {
  statusEl.textContent = msg;
  statusEl.className = isError ? 'status err' : 'status';
}

document.getElementById('capture').addEventListener('click', async () => {
  if (localStorage.getItem(LICENSE_ACK_KEY) !== '1') {
    if (licenseNoticeEl) licenseNoticeEl.style.display = 'block';
    setStatus('Please acknowledge the original-implementation notice above before your first capture.', true);
    return;
  }
  if (licenseNoticeEl) licenseNoticeEl.style.display = 'none';

  try {
    const excludeSelector = document.getElementById('exclude').value || '';
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id) {
      setStatus('No active tab available.', true);
      return;
    }

    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['extractor.js'],
    });

    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (sel) => window.__cmaiExtractDesignSpec(sel),
      args: [excludeSelector],
    });

    latestSpec = results?.[0]?.result;
    if (!latestSpec) {
      setStatus('Capture returned empty result.', true);
      return;
    }

    warnEl.style.display = latestSpec.privacy?.behind_login ? 'block' : 'none';
    downloadBtn.disabled = false;
    sendBtn.disabled = false;

    const techCount = latestSpec.technology?.detected?.length || 0;
    const colorCount = latestSpec.tokens?.colors?.length || 0;
    const blocked = latestSpec.responsive?.inaccessible_stylesheets || 0;
    setStatus(
      `Captured v${latestSpec.schema_version}: ${colorCount} colors, ${techCount} tech hints.` +
        (blocked > 0 ? `\nNote: ${blocked} cross-origin stylesheet(s) inaccessible.` : '')
    );
  } catch (err) {
    setStatus(`Capture error: ${err.message}`, true);
  }
});

downloadBtn.addEventListener('click', () => {
  if (!latestSpec) return;
  const blob = new Blob([JSON.stringify(latestSpec, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'design-spec.json';
  a.click();
  URL.revokeObjectURL(url);
  setStatus('Downloaded design-spec.json');
});

sendBtn.addEventListener('click', async () => {
  if (!latestSpec) return;
  const endpoint = document.getElementById('backend').value.trim();
  try {
    setStatus('Sending Design Spec to local backend...');
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source_label: latestSpec.page?.title || 'Captured Page',
        spec: latestSpec,
      }),
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = await res.json();
    setStatus(`Saved Design Spec (${data.id}). Open Website Intelligence in Codebase Memory AI.`);
  } catch (err) {
    setStatus(`Could not reach backend: ${err.message}. Download JSON instead or start uvicorn.`, true);
  }
});
