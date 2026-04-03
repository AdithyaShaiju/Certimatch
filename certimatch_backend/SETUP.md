# CertiMatch Backend — Setup Guide
## Stack: Django 4.2 · Django REST Framework · MySQL · scikit-learn

---

## 1. Prerequisites
- Python 3.10+
- MySQL 8.0+
- pip

---

## 2. Create MySQL Database
```sql
CREATE DATABASE certimatch_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

---

## 3. Install Dependencies
```bash
pip install -r requirements.txt
```

---

## 4. Configure Database Credentials
Edit `certimatch_backend/settings.py`:
```python
DATABASES = {
    'default': {
        'NAME': 'certimatch_db',
        'USER': 'root',          # ← your MySQL username
        'PASSWORD': 'XXXX',      # ← your MySQL password
    }
}
```

---

## 5. Add the ML Model
Copy `job_model_1_.pkl` into:
```
certimatch_backend/
  ml_models/
    job_model_1_.pkl    ← place it here
```
Create the folder if needed: `mkdir ml_models`

---

## 6. Run Migrations
```bash
python manage.py makemigrations
python manage.py migrate
```

---

## 7. Create Superuser (Admin)
```bash
python manage.py createsuperuser
```

---

## 8. Seed Sample Jobs
```bash
python seed_jobs.py
```

---

## 9. Start the Server
```bash
python manage.py runserver
```
API is live at: **http://localhost:8000/api/**

---

## API Endpoints

| Method | URL | Auth | Description |
|--------|-----|------|-------------|
| POST | `/api/auth/register/` | ❌ | Sign up |
| POST | `/api/auth/login/` | ❌ | Login → returns token |
| POST | `/api/auth/logout/` | ✅ | Logout |
| GET  | `/api/auth/profile/` | ✅ | Get user profile |
| GET  | `/api/certs/` | ✅ | List certificates |
| POST | `/api/certs/` | ✅ | Upload certificate |
| DELETE | `/api/certs/<id>/` | ✅ | Delete certificate |
| GET  | `/api/certs/skills/` | ✅ | All extracted skills |
| GET  | `/api/jobs/` | ✅ | List all jobs with match% |
| GET  | `/api/jobs/matches/` | ✅ | **ML-powered** top 10 matches |
| GET  | `/api/jobs/skillgap/?role=Data+Scientist` | ✅ | Skill gap + course links |
| POST | `/api/jobs/salary/` | ✅ | Predict salary |
| POST | `/api/jobs/<id>/apply/` | ✅ | Apply for a job |
| GET  | `/api/jobs/applications/` | ✅ | My applications |

---

## Authentication
All protected endpoints need:
```
Authorization: Token <your_token_here>
```

---

## Connecting to your Frontend
Replace `localStorage` auth in your JS files with real API calls:

```javascript
// Login
const res = await fetch('http://localhost:8000/api/auth/login/', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, password })
});
const { token } = await res.json();
localStorage.setItem('token', token);

// Authenticated request
const jobs = await fetch('http://localhost:8000/api/jobs/matches/', {
  headers: { 'Authorization': `Token ${localStorage.getItem('token')}` }
});
```
