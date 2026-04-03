const { API, authHeaders, expireSession, requireAuth } = window.CertiMatchSession;

const jobsState = {
  filter: 'all',
  sort: 'match',
  search: '',
  searchTimer: null,
};

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatRupees(value) {
  const amount = Number(value || 0);
  return `Rs ${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(amount)}`;
}

function formatJobCard(job) {
  const eligible = job.missing_skills.length === 0;
  const applyDisabled = job.is_applied || !eligible;
  const applyLabel = job.is_applied ? 'Applied' : eligible ? 'Apply Now' : 'Skill Gap Detected';
  const applyClass = !eligible && !job.is_applied ? ' skill-gap-btn' : '';
  const matchedMarkup = job.matched_skills.length
    ? job.matched_skills.map((skill) => `<span class="tag tag-green">${escapeHtml(skill)}</span>`).join('')
    : '<p class="job-empty-note">No exact matched skills yet.</p>';
  const missingMarkup = job.missing_skills.length
    ? job.missing_skills.map((skill) => `<span class="tag tag-red">${escapeHtml(skill)}</span>`).join('')
    : '<p class="job-empty-note" style="color:#10b981;">You already cover every required skill.</p>';
  const badgeClass = eligible ? 'badge-green' : job.match_score >= 50 ? 'badge-orange' : 'badge-red';
  const initial = escapeHtml((job.company || 'C').trim().charAt(0).toUpperCase() || 'C');

  return `
    <article class="job-card${eligible ? ' eligible-card' : ''}">
      <div class="job-header">
        <div class="company-initial">${initial}</div>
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
        <button class="save-btn${job.is_saved ? ' saved' : ''}" data-action="toggle-save" data-job-id="${job.id}">
          ${job.is_saved ? 'Saved Job' : 'Save Job'}
        </button>
        <button class="apply-btn${applyClass}" data-action="apply" data-job-id="${job.id}" ${applyDisabled ? 'disabled' : ''}>
          ${applyLabel}
        </button>
      </div>
    </article>
  `;
}

function renderJobs(jobs, emptyMessage) {
  const container = document.getElementById('jobList');
  if (!jobs.length) {
    container.innerHTML = `<p class="no-results">${escapeHtml(emptyMessage)}</p>`;
    return;
  }

  container.innerHTML = jobs.map(formatJobCard).join('');
}

function updateSummary(data) {
  const summary = document.getElementById('jobsSummary');
  const savedPill = document.getElementById('savedJobsPill');
  const total = Number(data.total_count || 0);
  const count = Number(data.count || 0);
  const searchSuffix = jobsState.search ? ` for "${jobsState.search}"` : '';
  summary.textContent = total
    ? `Showing ${count} of ${total} recommendations${searchSuffix}.`
    : data.message || `No recommendations found${searchSuffix}.`;
  savedPill.textContent = `Saved jobs: ${data.saved_count || 0}`;
}

async function loadJobs() {
  if (!requireAuth()) {
    return;
  }

  const container = document.getElementById('jobList');
  container.innerHTML = '<p class="no-results">Loading jobs...</p>';

  const params = new URLSearchParams({
    filter: jobsState.filter,
    sort: jobsState.sort,
    limit: '60',
  });
  if (jobsState.search) {
    params.set('search', jobsState.search);
  }

  try {
    const response = await fetch(`${API}/jobs/recommendations/?${params.toString()}`, {
      headers: authHeaders(),
    });

    if (response.status === 401) {
      expireSession();
      return;
    }

    const data = await response.json();
    if (!response.ok) {
      updateSummary({ count: 0, total_count: 0, saved_count: 0, message: data.error || 'Unable to load jobs.' });
      renderJobs([], data.error || 'Unable to load jobs right now.');
      return;
    }

    updateSummary(data);
    const emptyMessage =
      jobsState.filter === 'saved'
        ? 'No saved jobs yet. Save a few roles to keep them here.'
        : data.message || 'No jobs found for the current filters.';
    renderJobs(data.results || [], emptyMessage);
  } catch (error) {
    updateSummary({ count: 0, total_count: 0, saved_count: 0, message: 'Cannot connect to the server.' });
    renderJobs([], 'Cannot connect to the server.');
  }
}

async function toggleSavedJob(jobId, button) {
  const isSaved = button.classList.contains('saved');

  try {
    const response = await fetch(`${API}/jobs/${jobId}/save/`, {
      method: isSaved ? 'DELETE' : 'POST',
      headers: authHeaders(),
    });

    if (response.status === 401) {
      expireSession();
      return;
    }

    const data = await response.json();
    if (!response.ok) {
      alert(data.error || 'Unable to update saved jobs.');
      return;
    }

    await loadJobs();
  } catch (error) {
    alert('Cannot connect to the server.');
  }
}

async function applyForJob(jobId) {
  try {
    const response = await fetch(`${API}/jobs/${jobId}/apply/`, {
      method: 'POST',
      headers: authHeaders(),
    });

    if (response.status === 401) {
      expireSession();
      return;
    }

    const data = await response.json();
    if (!response.ok) {
      alert(data.error || 'Unable to submit the application.');
      return;
    }

    alert(data.message || 'Application submitted.');
    await loadJobs();
  } catch (error) {
    alert('Cannot connect to the server.');
  }
}

function bindFilters() {
  document.querySelectorAll('.filter-btn').forEach((button) => {
    button.addEventListener('click', () => {
      document.querySelectorAll('.filter-btn').forEach((item) => item.classList.remove('active-filter'));
      button.classList.add('active-filter');
      jobsState.filter = button.dataset.filter || 'all';
      loadJobs();
    });
  });
}

function bindSearchAndSort() {
  const searchInput = document.getElementById('jobSearch');
  const sortSelect = document.getElementById('sortSelect');

  searchInput?.addEventListener('input', () => {
    clearTimeout(jobsState.searchTimer);
    jobsState.searchTimer = window.setTimeout(() => {
      jobsState.search = searchInput.value.trim();
      loadJobs();
    }, 250);
  });

  sortSelect?.addEventListener('change', () => {
    jobsState.sort = sortSelect.value;
    loadJobs();
  });
}

function bindJobActions() {
  const container = document.getElementById('jobList');
  container?.addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) {
      return;
    }

    const jobId = button.dataset.jobId;
    if (!jobId) {
      return;
    }

    if (button.dataset.action === 'toggle-save') {
      await toggleSavedJob(jobId, button);
      return;
    }

    if (button.dataset.action === 'apply' && !button.disabled) {
      await applyForJob(jobId);
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  bindFilters();
  bindSearchAndSort();
  bindJobActions();
  loadJobs();
});
