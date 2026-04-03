const { API, authHeaders, expireSession, requireAuth } = window.CertiMatchSession;

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatDate(value) {
  if (!value) {
    return 'Unknown time';
  }
  return new Date(value).toLocaleString();
}

function formatRupees(value) {
  return `Rs ${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Number(value || 0))}`;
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

function showDashboardMessage(message, type = 'info') {
  const container = document.getElementById('dashboardMessage');
  if (!container) {
    return;
  }
  if (!message) {
    container.innerHTML = '';
    return;
  }
  container.innerHTML = `<div class="inline-message ${type}">${escapeHtml(message)}</div>`;
}

function renderStats(profile, jobs) {
  const statsGrid = document.getElementById('statsGrid');
  const eligibleCount = jobs.filter((job) => job.missing_skills.length === 0).length;
  const stats = [
    { icon: 'Skills', num: profile.skills.length, label: 'Skills Detected' },
    { icon: 'Certs', num: profile.certificates_count, label: 'Certificates Uploaded' },
    { icon: 'Matches', num: jobs.length, label: 'Top Matches Shown' },
    { icon: 'Saved', num: profile.saved_jobs_count, label: 'Saved Jobs' },
    { icon: 'Applied', num: profile.applications_count, label: 'Applications' },
    { icon: 'Ready', num: eligibleCount, label: 'Eligible Roles' },
  ];

  statsGrid.innerHTML = stats
    .map(
      (stat) => `
        <div class="stat-card">
          <div style="font-size:1rem;font-weight:700;color:#2563eb;">${escapeHtml(stat.icon)}</div>
          <div class="stat-num">${escapeHtml(stat.num)}</div>
          <div class="stat-label">${escapeHtml(stat.label)}</div>
        </div>
      `
    )
    .join('');
}

function renderSkills(skills) {
  const container = document.getElementById('skillsContainer');
  if (!skills.length) {
    container.innerHTML = '<p style="color:#64748b;">No skills yet. <a href="/upload/">Upload a certificate</a> to get started.</p>';
    return;
  }

  container.innerHTML = skills.map((skill) => `<span class="skill-tag">${escapeHtml(skill)}</span>`).join('');
}

function renderCertificates(certificates) {
  const container = document.getElementById('certificatesContainer');
  if (!certificates.length) {
    container.innerHTML = '<p style="color:#64748b;">No certificates uploaded yet. <a href="/upload/">Upload one now</a>.</p>';
    return;
  }

  container.innerHTML = certificates
    .map((cert) => {
      const skills = cert.skills || [];
      const skillMarkup = skills.length
        ? skills.map((skill) => `<span class="tag tag-green">${escapeHtml(skill.skill_name || skill)}</span>`).join('')
        : '<p class="job-empty-note" style="color:#f59e0b;">No extracted skills yet.</p>';

      return `
        <article class="job-card">
          <div class="job-header">
            <div class="company-initial">${escapeHtml((cert.original_filename || 'C').charAt(0).toUpperCase())}</div>
            <div>
              <h3>${escapeHtml(cert.original_filename || `Certificate #${cert.id}`)}</h3>
              <p class="job-role">Manage this uploaded certificate</p>
            </div>
          </div>

          <div class="certificate-meta">
            <span class="status-pill status-${escapeHtml(cert.status || 'pending')}">${escapeHtml(cert.status || 'pending')}</span>
            <span>Uploaded: ${escapeHtml(formatDate(cert.uploaded_at))}</span>
          </div>

          <div class="skill-tags">${skillMarkup}</div>

          <div class="card-actions">
            <a class="action-link" href="${escapeHtml(cert.file_url || '#')}" target="_blank" rel="noopener">Preview</a>
            <button class="action-btn secondary" data-cert-action="reprocess" data-cert-id="${cert.id}">Reprocess</button>
            <button class="action-btn danger" data-cert-action="delete" data-cert-id="${cert.id}">Delete</button>
          </div>
        </article>
      `;
    })
    .join('');
}

function renderJobs(jobs, message) {
  const container = document.getElementById('jobsContainer');
  if (!jobs.length) {
    container.innerHTML = `<p style="color:#64748b;">${escapeHtml(message || 'No job matches yet. Upload a certificate first.')}</p>`;
    return;
  }

  container.innerHTML = jobs
    .map((job) => {
      const eligible = job.missing_skills.length === 0;
      const applyDisabled = job.is_applied || !eligible;
      const applyLabel = job.is_applied ? 'Applied' : eligible ? 'Apply Now' : 'Skill Gap Detected';
      const applyClass = !eligible && !job.is_applied ? ' skill-gap-btn' : '';
      const matchedMarkup = job.matched_skills.length
        ? job.matched_skills.map((skill) => `<span class="tag tag-green">${escapeHtml(skill)}</span>`).join('')
        : '<p class="job-empty-note">No exact matched skills yet.</p>';
      const missingMarkup = job.missing_skills.length
        ? job.missing_skills.map((skill) => `<span class="tag tag-red">${escapeHtml(skill)}</span>`).join('')
        : '<p class="job-empty-note" style="color:#10b981;">All required skills already covered.</p>';
      const badgeClass = eligible ? 'badge-green' : job.match_score >= 50 ? 'badge-orange' : 'badge-red';

      return `
        <article class="job-card${eligible ? ' eligible-card' : ''}">
          <div class="job-header">
            <div class="company-initial">${escapeHtml((job.company || 'C').charAt(0).toUpperCase())}</div>
            <div>
              <h3>${escapeHtml(job.company)}</h3>
              <p class="job-role">${escapeHtml(job.job_title)}</p>
            </div>
            <span class="match-badge ${badgeClass}">${job.match_score}% match</span>
          </div>

          <div class="salary-highlight">
            <span class="salary-icon">Salary</span>
            <div>
              <div class="salary-value">Rs ${escapeHtml(job.salary_lpa)} LPA</div>
              <div class="salary-rupees">${formatRupees(job.salary_rupees)}</div>
            </div>
          </div>

          <p class="match-reason">${escapeHtml(job.why_match)}</p>

          <div class="job-skill-block">
            <div class="skill-section-label">Matched Skills</div>
            <div class="skill-tags">${matchedMarkup}</div>
          </div>

          <div class="job-skill-block">
            <div class="skill-section-label">Missing Skills</div>
            <div class="skill-tags">${missingMarkup}</div>
          </div>

          <div class="job-actions">
            <button class="save-btn${job.is_saved ? ' saved' : ''}" data-job-action="toggle-save" data-job-id="${job.id}">
              ${job.is_saved ? 'Saved Job' : 'Save Job'}
            </button>
            <button class="apply-btn${applyClass}" data-job-action="apply" data-job-id="${job.id}" ${applyDisabled ? 'disabled' : ''}>
              ${applyLabel}
            </button>
          </div>
        </article>
      `;
    })
    .join('');
}

async function loadDashboard() {
  if (!requireAuth()) {
    return;
  }

  showDashboardMessage('');

  try {
    const [profileResult, certificatesResult, jobsResult] = await Promise.all([
      fetchJson('/auth/me/'),
      fetchJson('/certificates/'),
      fetchJson('/jobs/recommendations/?limit=6'),
    ]);

    if (!profileResult || !certificatesResult || !jobsResult) {
      return;
    }

    if (!profileResult.response.ok) {
      showDashboardMessage(profileResult.data.error || 'Unable to load your dashboard.', 'error');
      return;
    }

    const profile = profileResult.data;
    const certificates = certificatesResult.response.ok ? certificatesResult.data : [];
    const jobs = jobsResult.response.ok ? jobsResult.data.results || [] : [];
    const jobsMessage = jobsResult.data.message || '';

    document.getElementById('welcomeMsg').textContent = `Welcome, ${profile.full_name || profile.email}`;
    localStorage.setItem('userSkills', JSON.stringify(profile.skills || []));
    renderStats(profile, jobs);
    renderSkills(profile.skills || []);
    renderCertificates(certificates);
    renderJobs(jobs, jobsMessage);
  } catch (error) {
    showDashboardMessage('Cannot connect to the server. Make sure Django is running.', 'error');
    renderCertificates([]);
    renderJobs([], 'Cannot load recommendations right now.');
  }
}

async function deleteCertificate(certId) {
  const confirmed = window.confirm('Delete this certificate from your account?');
  if (!confirmed) {
    return;
  }

  const result = await fetchJson(`/certificates/${certId}/`, { method: 'DELETE' });
  if (!result) {
    return;
  }

  if (!result.response.ok) {
    showDashboardMessage(result.data.error || 'Unable to delete the certificate.', 'error');
    return;
  }

  showDashboardMessage(result.data.message || 'Certificate deleted.', 'success');
  await loadDashboard();
}

async function reprocessCertificate(certId) {
  showDashboardMessage('Reprocessing certificate...', 'info');
  const result = await fetchJson(`/certificates/${certId}/reprocess/`, { method: 'POST' });
  if (!result) {
    return;
  }

  if (!result.response.ok) {
    showDashboardMessage(result.data.error || 'Unable to reprocess the certificate.', 'error');
    return;
  }

  showDashboardMessage(result.data.message || 'Certificate reprocessed.', 'success');
  await loadDashboard();
}

async function toggleSavedJob(jobId) {
  const button = document.querySelector(`[data-job-action="toggle-save"][data-job-id="${jobId}"]`);
  const isSaved = button?.classList.contains('saved');
  const result = await fetchJson(`/jobs/${jobId}/save/`, {
    method: isSaved ? 'DELETE' : 'POST',
  });
  if (!result) {
    return;
  }

  if (!result.response.ok) {
    showDashboardMessage(result.data.error || 'Unable to update saved jobs.', 'error');
    return;
  }

  showDashboardMessage(result.data.message || 'Saved jobs updated.', 'success');
  await loadDashboard();
}

async function applyForJob(jobId) {
  const result = await fetchJson(`/jobs/${jobId}/apply/`, { method: 'POST' });
  if (!result) {
    return;
  }

  if (!result.response.ok) {
    showDashboardMessage(result.data.error || 'Unable to apply for this job.', 'error');
    return;
  }

  showDashboardMessage(result.data.message || 'Application submitted.', 'success');
  await loadDashboard();
}

function bindCertificateActions() {
  const container = document.getElementById('certificatesContainer');
  container?.addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-cert-action]');
    if (!button) {
      return;
    }

    const certId = button.dataset.certId;
    if (!certId) {
      return;
    }

    if (button.dataset.certAction === 'delete') {
      await deleteCertificate(certId);
      return;
    }

    if (button.dataset.certAction === 'reprocess') {
      await reprocessCertificate(certId);
    }
  });
}

function bindJobActions() {
  const container = document.getElementById('jobsContainer');
  container?.addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-job-action]');
    if (!button) {
      return;
    }

    const jobId = button.dataset.jobId;
    if (!jobId) {
      return;
    }

    if (button.dataset.jobAction === 'toggle-save') {
      await toggleSavedJob(jobId);
      return;
    }

    if (button.dataset.jobAction === 'apply' && !button.disabled) {
      await applyForJob(jobId);
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  bindCertificateActions();
  bindJobActions();
  loadDashboard();
});
