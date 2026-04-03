# CertiMatch 🎓

A Django-powered web app that lets students upload certificates, extract skills from them, match to jobs, analyse salary, and identify skill gaps.

## Features

- 📄 **Certificate Upload** — Upload PDF or image certificates (drag & drop supported)
- 👁 **Preview Before Upload** — Preview your certificate in a modal before submitting
- 🔍 **Certificate Verification** — Authenticity check + platform detection (Coursera, Udemy, AWS, Google, LinkedIn Learning, and more)
- 🧠 **Skill Extraction** — Automatically extracts skills from uploaded certificates using NLP + OCR
- 💼 **Job Matching** — Matches your skills to job listings with match score and gap analysis
- 💰 **Salary Prediction** — Predicts expected salary for any role based on your skills
- 📊 **Skill Gap Analysis** — Shows which skills you're missing for your target role with learning resources
- 🔐 **Authentication** — Secure login/signup with token-based auth

## Tech Stack

| Layer | Technology |
|---|---|
| Backend | Django 6, Django REST Framework |
| ML / NLP | scikit-learn, PyMuPDF / pdfplumber, pytesseract |
| Frontend | HTML5, Vanilla CSS, Vanilla JavaScript |
| Database | SQLite (dev) |
| Auth | DRF Token Authentication |

## Project Structure

```
CERTI/
├── certimatch_backend/     # Django project
│   ├── api/                # Main app — views, models, serializers, ML service
│   ├── certificates/       # Legacy certificate app
│   ├── accounts/           # Auth helpers
│   └── manage.py
└── frontend/               # Static HTML/CSS/JS frontend
    ├── upload.html
    ├── dashboard.html
    ├── jobs.html
    ├── salary.html
    ├── skillgap.html
    ├── css/style.css
    └── js/
```

## Getting Started

### 1. Clone the repo
```bash
git clone https://github.com/AdithyaShaiju/Certimatch.git
cd Certimatch
```

### 2. Create & activate virtual environment
```bash
python -m venv venv
# Windows
venv\Scripts\activate
# macOS/Linux
source venv/bin/activate
```

### 3. Install dependencies
```bash
pip install -r certimatch_backend/requirements.txt
```

### 4. Run migrations
```bash
cd certimatch_backend
python manage.py migrate
```

### 5. Start the server
```bash
python manage.py runserver
```

Open **http://127.0.0.1:8000** in your browser.

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/signup/` | Register |
| POST | `/api/auth/login/` | Login |
| POST | `/api/certificates/upload/` | Upload certificate |
| GET | `/api/certificates/` | List uploaded certificates |
| POST | `/api/certificates/<id>/verify/` | Verify certificate |
| POST | `/api/certificates/<id>/reprocess/` | Re-extract skills |
| GET | `/api/jobs/recommendations/` | Get matched jobs |
| POST | `/api/salary/predict/` | Predict salary |
| POST | `/api/skillgap/analyze/` | Analyse skill gap |

## Notes

- For image certificate OCR, install [Tesseract](https://github.com/tesseract-ocr/tesseract) and `pytesseract`
- The ML model pickle file is excluded from git — retrain or add via Git LFS if needed

## License

MIT
