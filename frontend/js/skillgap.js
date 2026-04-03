const { API, authHeaders, expireSession, requireAuth } = window.CertiMatchSession;

async function analyzeSkill() {
  if (!requireAuth()) {
    return;
  }

  const targetRole = document.getElementById('targetRole').value.trim();
  const resultEl = document.getElementById('skillResult');
  if (!targetRole) {
    resultEl.innerHTML = '<p class="error-msg">Please enter a target role.</p>';
    return;
  }

  resultEl.innerHTML = '<p style="text-align:center;color:#64748b;">Analyzing...</p>';

  try {
    const response = await fetch(`${API}/skillgap/analyze/`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ target_role: targetRole }),
    });

    if (response.status === 401) {
      expireSession();
      return;
    }

    const data = await response.json();
    if (!response.ok) {
      resultEl.innerHTML = `<p class="error-msg">${data.error || 'Analysis failed.'}</p>`;
      return;
    }

    const scoreColor =
      data.readiness_percent >= 80 ? '#10b981' : data.readiness_percent >= 50 ? '#f59e0b' : '#ef4444';
    const hasBackendError = Boolean(data.error);
    const hasMatchedSkills = Boolean(data.matched?.length);
    const hasMissingSkills = Boolean(data.missing?.length);
    const showAllClear = !hasBackendError && !hasMissingSkills && Number(data.total_required || 0) > 0;

    resultEl.innerHTML = `
      <div class="gap-output">
        <div class="score-ring" style="--score-color:${scoreColor}">
          <div class="score-inner"><span class="score-num">${data.readiness_percent}%</span><span class="score-label">Ready</span></div>
        </div>
        <h3>Analysis for: <em>${data.target_role}</em></h3>
        ${
          hasMatchedSkills
            ? `<div class="skill-section-block"><h4 style="color:#10b981">Skills You Have (${data.matched_count})</h4><div class="tag-row">${data.matched
                .map((skill) => `<span class="tag tag-have">${skill}</span>`)
                .join('')}</div></div>`
            : ''
        }
        ${
          hasMissingSkills
            ? `
              <div class="skill-section-block" style="margin-top:16px;"><h4 style="color:#ef4444">Skills to Learn (${data.missing_count})</h4>
              <div class="tag-row">${data.missing.map((skill) => `<span class="tag tag-miss">${skill}</span>`).join('')}</div></div>
              <div class="resources-section" style="margin-top:20px;"><h4>Learning Resources</h4>
              ${data.suggestions.map((suggestion) => `<div class="resource-card"><div><strong>${suggestion.skill}</strong></div><span style="font-size:0.82rem;color:#64748b;">${suggestion.course}</span></div>`).join('')}
              </div>
            `
            : showAllClear
              ? '<p class="all-clear">You are fully qualified for this role.</p>'
              : ''
        }
        ${data.error ? `<p class="error-msg" style="margin-top:12px;">${data.error}</p>` : ''}
      </div>
    `;
  } catch (error) {
    resultEl.innerHTML = '<p class="error-msg">Cannot connect to server.</p>';
  }
}

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('targetRole')?.addEventListener('keypress', (event) => {
    if (event.key === 'Enter') {
      analyzeSkill();
    }
  });
});
