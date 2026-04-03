# CertiMatch — Django Backend Setup Guide

## Project Structure

```
certimatch_backend/
├── manage.py
├── requirements.txt
├── certimatch_backend/
│   ├── __init__.py        ← PyMySQL hook
│   ├── settings.py        ← MySQL config HERE
│   ├── urls.py
│   └── wsgi.py
├── api/
│   ├── models.py          ← DB models
│   ├── views.py           ← All API endpoints
│   ├── urls.py            ← URL routing
│   ├── serializers.py     ← DRF serializers
│   ├── ml_service.py      ← TF-IDF job matching + salary prediction
│   ├── job_model_1_.pkl   ← ⚠️ Copy here (see Step 3)
│   └── management/
│       └── commands/
│           └── seed_jobs.py  ← Seeds 10k jobs into MySQL
└── frontend_updated/
    └── js/
        ├── auth.js        ← Updated to call real API
        ├── jobs.js
        ├── salary.js
        └── skillgap.js
```

---

## Step 1 — Install Python dependencies

```bash
pip install -r requirements.txt
```

> For OCR on image certificates, also install Tesseract:
> - Ubuntu: `sudo apt install tesseract-ocr`
> - Mac: `brew install tesseract`
> - Windows: https://github.com/UB-Mannheim/tesseract/wiki

---

## Step 2 — Create MySQL database

Open MySQL and run:

```sql
CREATE DATABASE certimatch_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Then edit `certimatch_backend/settings.py`:

```python
DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.mysql',
        'NAME': 'certimatch_db',
        'USER': 'root',           # ← your MySQL username
        'PASSWORD': 'yourpass',   # ← your MySQL password
        'HOST': 'localhost',
        'PORT': '3306',
    }
}
```

---

## Step 3 — Copy the ML model

```bash
cp /path/to/job_model_1_.pkl api/job_model_1_.pkl
```

---

## Step 4 — Run migrations

```bash
python manage.py makemigrations api
python manage.py migrate
```

---

## Step 5 — Seed jobs from the ML model into MySQL

```bash
python manage.py seed_jobs
```

This loads all 10,000 jobs from `job_model_1_.pkl` into the `JobListing` table.

---

## Step 6 — Create admin user (optional)

```bash
python manage.py createsuperuser
```

---

## Step 7 — Start the server

```bash
python manage.py runserver
```

Backend is now live at: **http://localhost:8000**

---

## Step 8 — Update your frontend HTML files

Replace the JS files in your frontend with the ones from `frontend_updated/js/`:

```bash
cp frontend_updated/js/auth.js     ../certimatch\ 2/frontend/js/auth.js
cp frontend_updated/js/jobs.js     ../certimatch\ 2/frontend/js/jobs.js
cp frontend_updated/js/salary.js   ../certimatch\ 2/frontend/js/salary.js
cp frontend_updated/js/skillgap.js ../certimatch\ 2/frontend/js/skillgap.js
```

Open `login.html` in a browser — your frontend now talks to Django!

---

## API Endpoints Summary

| Method | URL | Auth | Description |
|--------|-----|------|-------------|
| POST | `/api/auth/signup/` | ❌ | Register |
| POST | `/api/auth/login/` | ❌ | Login → get token |
| POST | `/api/auth/logout/` | ✅ | Logout |
| GET  | `/api/auth/me/` | ✅ | Current user + skills |
| POST | `/api/certificates/upload/` | ✅ | Upload cert, extract skills |
| GET  | `/api/certificates/` | ✅ | List user's certificates |
| GET  | `/api/jobs/` | ✅ | All jobs (with filters) |
| GET  | `/api/jobs/recommendations/` | ✅ | AI-matched jobs (TF-IDF) |
| POST | `/api/jobs/<id>/apply/` | ✅ | Apply to a job |
| GET  | `/api/jobs/applications/` | ✅ | User's applications |
| POST | `/api/salary/predict/` | ✅ | Predict salary (ML model) |
| POST | `/api/skillgap/analyze/` | ✅ | Skill gap analysis |

Auth = Token-based. Send header: `Authorization: Token <your_token>`

---

## Testing with curl

```bash
# Signup
curl -X POST http://localhost:8000/api/auth/signup/ \
  -H "Content-Type: application/json" \
  -d '{"full_name":"Test User","email":"test@test.com","password":"test1234","confirm_password":"test1234"}'

# Login
curl -X POST http://localhost:8000/api/auth/login/ \
  -H "Content-Type: application/json" \
  -d '{"email":"test@test.com","password":"test1234"}'

# Get recommendations (use token from login)
curl http://localhost:8000/api/jobs/recommendations/ \
  -H "Authorization: Token YOUR_TOKEN_HERE"
```

---

## Admin Panel

Visit http://localhost:8000/admin/ to manage users, certificates, and jobs.
