const { API, authHeaders, expireSession, requireAuth } = window.CertiMatchSession;

let selectedCertificates = [];
const uploadArea = document.getElementById('uploadArea');
const certInput = document.getElementById('certInput');

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function extensionLabel(file) {
  return file.name.includes('.') ? file.name.split('.').pop().toUpperCase() : 'FILE';
}

/* ─── Preview Modal ──────────────────────────────────────── */
let _previewObjectUrl = null;

function openPreviewModal(file) {
  const modal   = document.getElementById('certPreviewModal');
  const iframe  = document.getElementById('certPreviewIframe');
  const img     = document.getElementById('certPreviewImg');
  const title   = document.getElementById('certPreviewTitle');
  const noSupport = document.getElementById('certPreviewUnsupported');

  if (!modal) return;

  // Clean up any previous object URL
  if (_previewObjectUrl) {
    URL.revokeObjectURL(_previewObjectUrl);
    _previewObjectUrl = null;
  }

  // Reset all viewers
  iframe.style.display  = 'none';
  iframe.src            = '';
  img.style.display     = 'none';
  img.src               = '';
  noSupport.style.display = 'none';

  title.textContent = file.name;

  const ext = file.name.split('.').pop().toLowerCase();
  _previewObjectUrl = URL.createObjectURL(file);

  if (ext === 'pdf') {
    iframe.src           = _previewObjectUrl;
    iframe.style.display = 'block';
  } else if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg'].includes(ext)) {
    img.src           = _previewObjectUrl;
    img.style.display = 'block';
  } else {
    noSupport.style.display = 'block';
    URL.revokeObjectURL(_previewObjectUrl);
    _previewObjectUrl = null;
  }

  modal.style.display = 'flex';
  document.body.style.overflow = 'hidden';
}

function closePreviewModal() {
  const modal  = document.getElementById('certPreviewModal');
  const iframe = document.getElementById('certPreviewIframe');
  const img    = document.getElementById('certPreviewImg');
  if (!modal) return;

  modal.style.display = 'none';
  document.body.style.overflow = '';

  iframe.src = '';
  img.src    = '';

  if (_previewObjectUrl) {
    URL.revokeObjectURL(_previewObjectUrl);
    _previewObjectUrl = null;
  }
}

function showUploadMessage(message, type = 'info') {
  const container = document.getElementById('uploadMessage');
  if (!container) {
    return;
  }
  if (!message) {
    container.innerHTML = '';
    return;
  }
  container.innerHTML = `<div class="inline-message ${type}">${escapeHtml(message)}</div>`;
}

function addFiles(files) {
  const seen = new Set(selectedCertificates.map((file) => `${file.name}-${file.size}-${file.lastModified}`));
  Array.from(files).forEach((file) => {
    const key = `${file.name}-${file.size}-${file.lastModified}`;
    if (!seen.has(key)) {
      selectedCertificates.push(file);
      seen.add(key);
    }
  });
}

function renderSelectedFiles() {
  const fileName = document.getElementById('fileName');
  const selectedFiles = document.getElementById('selectedFiles');

  if (!selectedCertificates.length) {
    if (fileName) {
      fileName.textContent = '';
    }
    if (selectedFiles) {
      selectedFiles.innerHTML = '';
      selectedFiles.style.display = 'none';
    }
    return;
  }

  if (fileName) {
    fileName.textContent =
      selectedCertificates.length === 1
        ? `Selected: ${selectedCertificates[0].name}`
        : `Selected ${selectedCertificates.length} files`;
  }

  if (!selectedFiles) {
    return;
  }

  selectedFiles.innerHTML = '';
  selectedCertificates.forEach((file, index) => {
    const row = document.createElement('div');
    row.style.display = 'grid';
    row.style.gridTemplateColumns = '1fr auto';
    row.style.alignItems = 'center';
    row.style.gap = '12px';
    row.style.padding = '12px 14px';
    row.style.marginBottom = '8px';
    row.style.background = '#f8fafc';
    row.style.border = '1px solid #e2e8f0';
    row.style.borderRadius = '8px';

    const meta = document.createElement('div');

    const name = document.createElement('span');
    name.textContent = file.name;
    name.style.display = 'block';
    name.style.fontWeight = '600';
    name.style.wordBreak = 'break-word';

    const details = document.createElement('span');
    details.textContent = `${extensionLabel(file)} | ${formatSize(file.size)}`;
    details.style.display = 'block';
    details.style.fontSize = '0.78rem';
    details.style.color = '#64748b';
    details.style.marginTop = '4px';

    const actions = document.createElement('div');
    actions.style.display = 'flex';
    actions.style.gap = '8px';
    actions.style.flexShrink = '0';

    const previewBtn = document.createElement('button');
    previewBtn.type = 'button';
    previewBtn.textContent = '👁 Preview';
    previewBtn.className = 'preview-file-btn';
    previewBtn.onclick = () => openPreviewModal(file);

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.textContent = 'Remove';
    removeBtn.style.border = 'none';
    removeBtn.style.background = '#fee2e2';
    removeBtn.style.color = '#b91c1c';
    removeBtn.style.padding = '6px 10px';
    removeBtn.style.borderRadius = '6px';
    removeBtn.style.cursor = 'pointer';
    removeBtn.onclick = () => {
      selectedCertificates.splice(index, 1);
      renderSelectedFiles();
    };

    meta.appendChild(name);
    meta.appendChild(details);
    actions.appendChild(previewBtn);
    actions.appendChild(removeBtn);
    row.appendChild(meta);
    row.appendChild(actions);
    selectedFiles.appendChild(row);
  });

  selectedFiles.style.display = 'block';
}

function renderSkillsResult(certificates) {
  const skillsBox = document.getElementById('skillsBox');
  const skillsList = document.getElementById('skillsList');
  if (!skillsBox || !skillsList) {
    return;
  }

  skillsList.innerHTML = '';
  skillsBox.style.display = 'block';

  if (!certificates.length) {
    skillsList.innerHTML = '<p style="color:#f59e0b;">No skills detected. Try a clearer certificate.</p>';
    return;
  }

  if (certificates.length === 1) {
    const certificate = certificates[0];
    if (!certificate.skills?.length) {
      skillsList.innerHTML = '<p style="color:#f59e0b;">No skills detected. Try a clearer certificate.</p>';
      return;
    }

    certificate.skills.forEach((skill) => {
      const span = document.createElement('span');
      span.className = 'skill-tag';
      span.textContent = skill;
      skillsList.appendChild(span);
    });
    return;
  }

  certificates.forEach((item) => {
    const group = document.createElement('div');
    group.style.marginBottom = '16px';
    group.style.padding = '14px';
    group.style.background = '#ffffff';
    group.style.border = '1px solid #e2e8f0';
    group.style.borderRadius = '10px';

    const title = document.createElement('p');
    title.style.fontWeight = '600';
    title.style.marginBottom = '6px';
    title.textContent = item.filename;
    group.appendChild(title);

    const status = document.createElement('p');
    status.style.fontSize = '0.8rem';
    status.style.marginBottom = '10px';
    status.style.color = item.skills?.length ? '#10b981' : '#f59e0b';
    status.textContent = item.skills?.length ? `Skills found: ${item.skills.length}` : 'No skills detected';
    group.appendChild(status);

    if (item.skills?.length) {
      item.skills.forEach((skill) => {
        const span = document.createElement('span');
        span.className = 'skill-tag';
        span.textContent = skill;
        group.appendChild(span);
      });
    } else {
      const empty = document.createElement('p');
      empty.style.color = '#f59e0b';
      empty.textContent = 'No skills detected.';
      group.appendChild(empty);
    }

    skillsList.appendChild(group);
  });
}

async function fetchJson(path, options = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: authHeaders(options.headers || {}),
  });

  if (response.status === 401) {
    expireSession();
    return null;
  }

  const data = await response.json().catch(() => ({}));
  return { response, data };
}

async function refreshStoredUserSkills() {
  const result = await fetchJson('/auth/me/');
  if (!result || !result.response.ok) {
    return;
  }
  localStorage.setItem('userSkills', JSON.stringify(result.data.skills || []));
}

/* ─── Verification badge renderer ────────────────────────────────── */
function renderVerificationBadge(result) {
  if (!result) return '';
  const icons = { authentic: '✅', suspicious: '⚠️', unreadable: '❓' };
  const labels = { authentic: 'Authentic', suspicious: 'Suspicious / Unverified', unreadable: 'Unreadable' };
  const icon   = icons[result.status]  || '❓';
  const label  = labels[result.status] || result.status;

  const reasonsHtml = (result.reasons || []).map(
    (r) => `<li>${escapeHtml(r)}</li>`
  ).join('');

  const platformHtml = result.platform
    ? `<a class="verify-platform-chip" href="${escapeHtml(result.platform_url || '#')}" target="_blank" rel="noopener">
         🔗 ${escapeHtml(result.platform)}
       </a>`
    : '';

  return `
    <div class="verify-badge verify-badge-${escapeHtml(result.status)}">
      <span class="verify-badge-icon">${icon}</span>
      <span class="verify-badge-label">${label}</span>
      ${platformHtml}
      <details class="verify-reasons">
        <summary>Details</summary>
        <ul>${reasonsHtml}</ul>
      </details>
    </div>
  `;
}

async function verifyCertificate(certId, certName, badgeContainer, btn) {
  btn.disabled = true;
  btn.textContent = 'Verifying…';
  showUploadMessage(`Verifying "${certName || 'certificate'}"…`, 'info');

  const result = await fetchJson(`/certificates/${certId}/verify/`, { method: 'POST' });
  btn.disabled = false;
  btn.textContent = '🔍 Verify';

  if (!result) return;
  if (!result.response.ok) {
    showUploadMessage(result.data.error || 'Verification failed.', 'error');
    return;
  }

  badgeContainer.innerHTML = renderVerificationBadge(result.data);
  showUploadMessage(
    result.data.status === 'authentic'
      ? `✅ "${certName}" verified as authentic.`
      : `⚠️ "${certName}" could not be fully verified.`,
    result.data.status === 'authentic' ? 'success' : 'info'
  );
}

async function loadUploadedCertificates() {
  if (!requireAuth()) {
    return;
  }

  const list = document.getElementById('uploadedCertificatesList');
  if (!list) {
    return;
  }

  list.innerHTML = '<p style="color:#64748b;">Loading uploaded certificates...</p>';

  try {
    const result = await fetchJson('/certificates/');
    if (!result) {
      return;
    }

    if (!result.response.ok) {
      list.innerHTML = `<p style="color:#ef4444;">${escapeHtml(result.data.detail || result.data.error || 'Unable to load certificates.')}</p>`;
      return;
    }

    const certificates = result.data || [];
    if (!certificates.length) {
      list.innerHTML = '<p style="color:#64748b;">No certificates uploaded yet.</p>';
      return;
    }

    list.innerHTML = certificates
      .map((cert) => {
        const skills = cert.skills || [];
        const skillMarkup = skills.length
          ? skills.map((skill) => `<span class="tag tag-green">${escapeHtml(skill.skill_name || skill)}</span>`).join('')
          : '<p class="job-empty-note" style="color:#f59e0b;">No extracted skills for this certificate yet.</p>';

        const badgeHtml = cert.verification_result
          ? renderVerificationBadge(cert.verification_result)
          : '';

        return `
          <article class="job-card" style="margin-bottom:12px;">
            <div class="job-header">
              <div class="company-initial">${escapeHtml((cert.original_filename || 'C').charAt(0).toUpperCase())}</div>
              <div>
                <h3>${escapeHtml(cert.original_filename || `Certificate #${cert.id}`)}</h3>
                <p class="job-role">Use preview, reprocess, or delete to manage this file.</p>
              </div>
            </div>

            <div class="certificate-meta">
              <span class="status-pill status-${escapeHtml(cert.status || 'pending')}">${escapeHtml(cert.status || 'pending')}</span>
              <span>Uploaded: ${escapeHtml(new Date(cert.uploaded_at).toLocaleString())}</span>
            </div>

            <div class="skill-tags">${skillMarkup}</div>

            <div class="verify-badge-container" id="verify-badge-${cert.id}">${badgeHtml}</div>

            <div class="card-actions">
              <a class="action-link" href="${escapeHtml(cert.file_url || '#')}" target="_blank" rel="noopener">Preview</a>
              <button class="action-btn verify-btn" data-cert-action="verify" data-cert-id="${cert.id}" data-cert-name="${escapeHtml(cert.original_filename || '')}">
                🔍 Verify
              </button>
              <button class="action-btn secondary" data-cert-action="reprocess" data-cert-id="${cert.id}" data-cert-name="${escapeHtml(cert.original_filename || '')}">
                Reprocess
              </button>
              <button class="action-btn danger" data-cert-action="delete" data-cert-id="${cert.id}" data-cert-name="${escapeHtml(cert.original_filename || '')}">
                Delete
              </button>
            </div>
          </article>
        `;
      })
      .join('');
  } catch (error) {
    list.innerHTML = '<p style="color:#ef4444;">Cannot load uploaded certificates.</p>';
  }
}

async function extractSkills() {
  if (!requireAuth()) {
    return;
  }

  if (!selectedCertificates.length) {
    alert('Please upload at least one certificate first.');
    return;
  }

  const button = document.getElementById('extractSkillsBtn');
  if (button) {
    button.disabled = true;
    button.textContent = 'Extracting...';
  }

  const formData = new FormData();
  selectedCertificates.forEach((file) => formData.append('file', file));

  try {
    const response = await fetch(`${API}/certificates/upload/`, {
      method: 'POST',
      headers: authHeaders(),
      body: formData,
    });

    if (response.status === 401) {
      expireSession();
      return;
    }

    const data = await response.json();
    if (!response.ok) {
      alert(data.error || 'Upload failed.');
      return;
    }

    await refreshStoredUserSkills();
    renderSkillsResult(data.uploaded_certificates || []);
    selectedCertificates = [];
    if (certInput) {
      certInput.value = '';
    }
    renderSelectedFiles();
    showUploadMessage(data.message || 'Certificate uploaded successfully.', 'success');
    await loadUploadedCertificates();
  } catch (error) {
    alert('Cannot connect to server. Make sure Django is running.');
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = 'Extract Skills';
    }
  }
}

async function deleteCertificate(certId, certName) {
  const confirmed = window.confirm(`Delete ${certName || 'this certificate'} from your account?`);
  if (!confirmed) {
    return;
  }

  const result = await fetchJson(`/certificates/${certId}/`, { method: 'DELETE' });
  if (!result) {
    return;
  }

  if (!result.response.ok) {
    showUploadMessage(result.data.error || 'Unable to delete the certificate.', 'error');
    return;
  }

  showUploadMessage(result.data.message || 'Certificate deleted.', 'success');
  await refreshStoredUserSkills();
  await loadUploadedCertificates();
}

async function reprocessCertificate(certId, certName) {
  showUploadMessage(`Reprocessing ${certName || 'certificate'}...`, 'info');
  const result = await fetchJson(`/certificates/${certId}/reprocess/`, { method: 'POST' });
  if (!result) {
    return;
  }

  if (!result.response.ok) {
    showUploadMessage(result.data.error || 'Unable to reprocess the certificate.', 'error');
    return;
  }

  renderSkillsResult([
    {
      filename: result.data.certificate?.original_filename || certName || 'Certificate',
      skills: result.data.skills || [],
    },
  ]);
  await refreshStoredUserSkills();
  showUploadMessage(result.data.message || 'Certificate reprocessed.', 'success');
  await loadUploadedCertificates();
}

function goToDashboard() {
  window.location.href = '/dashboard/';
}

function bindUploadInput() {
  certInput?.addEventListener('change', function () {
    if (!this.files.length) {
      renderSelectedFiles();
      return;
    }

    addFiles(this.files);
    this.value = '';
    renderSelectedFiles();
  });

  if (!uploadArea) {
    return;
  }

  ['dragenter', 'dragover'].forEach((eventName) => {
    uploadArea.addEventListener(eventName, (event) => {
      event.preventDefault();
      event.stopPropagation();
      uploadArea.style.borderColor = '#2563eb';
      uploadArea.style.background = '#eff6ff';
    });
  });

  ['dragleave', 'drop'].forEach((eventName) => {
    uploadArea.addEventListener(eventName, (event) => {
      event.preventDefault();
      event.stopPropagation();
      uploadArea.style.borderColor = '';
      uploadArea.style.background = '';
    });
  });

  uploadArea.addEventListener('drop', (event) => {
    const files = event.dataTransfer?.files;
    if (!files?.length) {
      return;
    }
    addFiles(files);
    renderSelectedFiles();
  });
}

function bindCertificateActions() {
  const list = document.getElementById('uploadedCertificatesList');
  list?.addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-cert-action]');
    if (!button) {
      return;
    }

    const certId   = button.dataset.certId;
    const certName = button.dataset.certName || 'this certificate';
    if (!certId) {
      return;
    }

    if (button.dataset.certAction === 'verify') {
      const badgeContainer = document.getElementById(`verify-badge-${certId}`);
      await verifyCertificate(certId, certName, badgeContainer, button);
      return;
    }

    if (button.dataset.certAction === 'delete') {
      await deleteCertificate(certId, certName);
      return;
    }

    if (button.dataset.certAction === 'reprocess') {
      await reprocessCertificate(certId, certName);
    }
  });
}

function bindPreviewModal() {
  const closeBtn  = document.getElementById('certPreviewClose');
  const backdrop  = document.getElementById('certPreviewBackdrop');

  closeBtn?.addEventListener('click', closePreviewModal);
  backdrop?.addEventListener('click', closePreviewModal);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closePreviewModal();
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  bindUploadInput();
  bindCertificateActions();
  bindPreviewModal();
  loadUploadedCertificates();
});
