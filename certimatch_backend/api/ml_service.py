import re, pickle, logging
from pathlib import Path
import numpy as np
from sklearn.metrics.pairwise import cosine_similarity

logger = logging.getLogger(__name__)

MODEL_PATH = Path(__file__).resolve().parent.parent / 'ml_models' / 'job_model(1) (1).pkl'
_model_data = None

def _load_model():
    global _model_data
    if _model_data is None:
        try:
            with open(MODEL_PATH, 'rb') as f:
                _model_data = pickle.load(f)
        except Exception as e:
            logger.error(f"Failed to load ML model: {e}")
            _model_data = {}
    return _model_data

SKILL_PATTERNS = [
    ('Python',          ['python']),
    ('Java',            [r'java(?!script)']),
    ('JavaScript',      ['javascript']),
    ('C++',             [r'c\+\+', r'\bcpp\b', 'advanced cpp', r'\bc\+\+']),
    ('C',               [r'\bc programming\b', r'language c\b', r'\bc language\b']),
    ('C#',              ['c#', 'c sharp']),
    ('PHP',             [r'\bphp\b']),
    ('Go',              [r'\bgo\b', 'golang']),
    ('Rust',            [r'\brust\b']),
    ('TypeScript',      ['typescript']),
    ('Machine Learning',['machine learning', r'\bml\b']),
    ('Deep Learning',   ['deep learning']),
    ('Data Science',    ['data science']),
    ('Data Analysis',   ['data analysis', 'data analytics']),
    ('NLP',             ['natural language processing', r'\bnlp\b']),
    ('TensorFlow',      ['tensorflow']),
    ('PyTorch',         ['pytorch']),
    ('Scikit-learn',    ['scikit.learn', 'sklearn']),
    ('Pandas',          ['pandas']),
    ('NumPy',           ['numpy']),
    ('Statistics',      ['statistics']),
    ('Django',          ['django']),
    ('Flask',           [r'\bflask\b']),
    ('React',           [r'\breact\b', 'reactjs']),
    ('Angular',         ['angular']),
    ('Node.js',         ['node.js', 'nodejs']),
    ('HTML',            [r'\bhtml\b']),
    ('CSS',             [r'\bcss\b']),
    ('Web Development', ['web development', 'web design']),
    ('REST API',        ['rest api', 'restful']),
    ('SQL',             [r'\bsql\b']),
    ('MySQL',           ['mysql']),
    ('PostgreSQL',      ['postgresql']),
    ('MongoDB',         ['mongodb']),
    ('AWS',             [r'\baws\b', 'amazon web services']),
    ('Azure',           [r'\bazure\b']),
    ('Docker',          ['docker']),
    ('Git',             [r'\bgit\b']),
    ('Linux',           ['linux']),
    ('Blockchain',      ['blockchain']),
    ('Solidity',        ['solidity']),
    ('Linear Algebra',  ['linear algebra']),
    ('Qiskit',          ['qiskit']),
]

def extract_skills_from_text(text: str) -> list:
    if not text or not text.strip():
        return []
    text_lower = text.lower()
    found = []
    for skill_name, patterns in SKILL_PATTERNS:
        for pattern in patterns:
            try:
                if re.search(pattern, text_lower):
                    found.append(skill_name)
                    break
            except re.error:
                if pattern.lower() in text_lower:
                    found.append(skill_name)
                    break
    return list(dict.fromkeys(found))


def predict_salary(role: str, skills: list, experience: int, location: str) -> dict:
    data = _load_model()
    df   = data.get('df')
    if df is None:
        return _fallback(role, experience)

    role_lower = role.lower().strip()
    subset = df[df['job_title'].str.lower().str.contains(role_lower, na=False)]
    if subset.empty:
        for w in role_lower.split():
            if len(w) > 3:
                subset = df[df['job_title'].str.lower().str.contains(w, na=False)]
                if not subset.empty: break
    if subset.empty:
        return _fallback(role, experience)

    CORRECTION = 0.12
    base    = float(subset['salary_lpa'].mean()) * CORRECTION
    min_sal = float(subset['salary_lpa'].min())  * CORRECTION
    max_sal = float(subset['salary_lpa'].max())  * CORRECTION

    exp_factor  = min(0.6 + (experience / 10) * 0.8, 1.4)
    loc = location.lower()
    loc_bonus   = 1.15 if any(x in loc for x in ['bangalore','bengaluru']) else \
                  1.10 if any(x in loc for x in ['hyderabad','mumbai']) else \
                  1.05 if any(x in loc for x in ['chennai','pune','delhi']) else 1.0
    skill_bonus = min(1.0 + (len(skills) * 0.02), 1.20)

    predicted = round(base * exp_factor * loc_bonus * skill_bonus, 2)
    min_pred  = round(min_sal * exp_factor * 0.8, 2)
    max_pred  = round(max_sal * exp_factor * loc_bonus * 1.1, 2)

    predicted = max(3.0,  min(predicted, 80.0))
    min_pred  = max(2.5,  min(min_pred,  60.0))
    max_pred  = max(5.0,  min(max_pred, 100.0))

    return {
        'predicted_lpa': predicted,
        'min_lpa':       min_pred,
        'max_lpa':       max_pred,
        'currency':      'INR',
        'note':          f"Based on {len(subset)} similar roles | {experience} yr exp | {location}",
    }


def _fallback(role, experience):
    rl = role.lower()
    if any(k in rl for k in ['machine learning','ml','ai','data scientist']): base = 10.0
    elif any(k in rl for k in ['blockchain','quantum']): base = 12.0
    elif 'data' in rl:   base = 8.0
    elif any(k in rl for k in ['software','engineer','developer']): base = 7.0
    else: base = 5.0
    base += experience * 0.8
    base  = min(base, 50.0)
    return {
        'predicted_lpa': round(base, 2),
        'min_lpa':       round(base * 0.7, 2),
        'max_lpa':       round(base * 1.4, 2),
        'currency':      'INR',
        'note':          'Estimated (role not found in dataset)',
    }


def _find_matching_role_subset(df, target_role: str):
    if df is None:
        return None

    role_query = target_role.lower().strip()
    subset = df[df['job_title'].str.lower().str.contains(role_query, na=False)]
    if not subset.empty:
        return subset

    return None


def _collect_required_skills_from_db(target_role: str):
    from .models import JobListing

    role_query = target_role.strip()
    jobs = JobListing.objects.filter(job_title__icontains=role_query)
    if not jobs.exists():
        for token in role_query.split():
            if len(token) <= 3:
                continue
            jobs = JobListing.objects.filter(job_title__icontains=token)
            if jobs.exists():
                break

    all_req = set()
    if jobs.exists():
        for job in jobs:
            for skill in str(job.skills_required).split(','):
                cleaned = skill.strip().lower()
                if cleaned:
                    all_req.add(cleaned)
    return all_req


def _collect_required_skills_from_df_tokens(df, target_role: str):
    subset = None
    role_query = target_role.lower().strip()
    for token in role_query.split():
        if len(token) <= 3:
            continue
        token_subset = df[df['job_title'].str.lower().str.contains(token, na=False)]
        if not token_subset.empty:
            subset = token_subset
            break

    all_req = set()
    if subset is not None and not subset.empty:
        for _, row in subset.iterrows():
            for skill in str(row['skills_required']).split(','):
                cleaned = skill.strip().lower()
                if cleaned:
                    all_req.add(cleaned)
    return all_req


def get_skill_gap(user_skills: list, target_role: str) -> dict:
    data = _load_model()
    df = data.get('df')

    all_req = set()
    subset = _find_matching_role_subset(df, target_role)
    if subset is not None and not subset.empty:
        for _, row in subset.iterrows():
            for skill in str(row['skills_required']).split(','):
                cleaned = skill.strip().lower()
                if cleaned:
                    all_req.add(cleaned)

    if not all_req:
        all_req = _collect_required_skills_from_db(target_role)

    if not all_req and df is not None:
        all_req = _collect_required_skills_from_df_tokens(df, target_role)

    if not all_req:
        return {
            'target_role': target_role,
            'missing': [],
            'matched': [],
            'readiness_percent': 0,
            'matched_count': 0,
            'missing_count': 0,
            'suggestions': [],
            'error': 'Role not found. Try: Data Scientist, ML Researcher, AI Engineer, Blockchain Developer',
        }

    user_lower = [u.lower() for u in user_skills]
    matched = sorted([s for s in all_req if s in user_lower])
    missing = sorted([s for s in all_req if s not in user_lower])

    COURSES = {
        'python':'Coursera: Python for Everybody',
        'machine learning':'Coursera: ML by Andrew Ng',
        'sql':'Udemy: Complete SQL Bootcamp',
        'tensorflow':'TensorFlow Developer Certificate',
        'pytorch':'PyTorch.org Tutorials',
        'docker':'Docker on Udemy',
        'aws':'AWS Skill Builder (free)',
        'linear algebra':'MIT OpenCourseWare',
        'qiskit':'IBM Quantum Learning (free)',
        'solidity':'CryptoZombies (free)',
    }
    suggestions = [{'skill':s,'course':COURSES.get(s,f'Search "{s}" on Coursera')} for s in missing]

    return {
        'target_role':target_role,'total_required':len(all_req),
        'matched_count':len(matched),'missing_count':len(missing),
        'matched':matched,'missing':missing,'suggestions':suggestions,
        'readiness_percent':round(len(matched)/max(len(all_req),1)*100),
    }
