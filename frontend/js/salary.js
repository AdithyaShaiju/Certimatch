const { API, authHeaders, expireSession, requireAuth } = window.CertiMatchSession;

document.addEventListener('DOMContentLoaded', () => {
  if (!requireAuth()) {
    return;
  }

  const savedSkills = JSON.parse(localStorage.getItem('userSkills') || '[]');
  const skillsInput = document.getElementById('skills');
  if (savedSkills.length && skillsInput) {
    skillsInput.value = savedSkills.join(', ');
  }

  document.getElementById('salaryForm')?.addEventListener('submit', async (event) => {
    event.preventDefault();

    const role = document.getElementById('role').value.trim();
    const skills = document.getElementById('skills').value.trim();
    const experience = document.getElementById('experience').value;
    const location = document.getElementById('location').value.trim();
    const resultEl = document.getElementById('salaryResult');

    resultEl.style.display = 'block';
    resultEl.innerHTML = '<p style="text-align:center;color:#64748b;">Predicting salary...</p>';

    try {
      const response = await fetch(`${API}/salary/predict/`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          role,
          skills,
          experience: parseInt(experience, 10),
          location,
        }),
      });

      if (response.status === 401) {
        expireSession();
        return;
      }

      const data = await response.json();
      if (!response.ok) {
        resultEl.innerHTML = `<p style="color:red;">${data.error || 'Prediction failed.'}</p>`;
        return;
      }

      resultEl.innerHTML = `
        <div class="salary-output">
          <h3>Estimated Salary Range</h3>
          <div class="salary-range">
            <div class="range-item low"><span class="label">Minimum</span><span class="amount">Rs ${data.min_lpa} LPA</span></div>
            <div class="range-item mid highlighted"><span class="label">Expected</span><span class="amount">Rs ${data.predicted_lpa} LPA</span></div>
            <div class="range-item high"><span class="label">Maximum</span><span class="amount">Rs ${data.max_lpa} LPA</span></div>
          </div>
          <div class="salary-meta">
            <p>Location: <strong>${location}</strong></p>
            <p>Experience: <strong>${experience} year(s)</strong></p>
            <p style="font-size:0.8rem;color:#94a3b8;margin-top:8px;">${data.note || ''}</p>
          </div>
        </div>
      `;
    } catch (error) {
      resultEl.innerHTML = '<p style="color:red;">Cannot connect to server.</p>';
    }
  });
});
