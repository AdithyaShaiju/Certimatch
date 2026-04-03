"""
Skill extractor — maps certificate title keywords to known skill sets.
Replace with NLP / PDF parsing as needed.
"""

CERT_SKILL_MAP = {
    'aws':              ['Cloud Computing', 'AWS', 'EC2', 'S3', 'IAM'],
    'azure':            ['Cloud Computing', 'Azure', 'AKS', 'Azure Functions'],
    'python':           ['Python', 'OOP', 'Data Structures'],
    'machine learning': ['Machine Learning', 'Scikit-learn', 'Python', 'Statistics'],
    'data science':     ['Python', 'SQL', 'Data Analysis', 'Pandas', 'Visualization'],
    'deep learning':    ['Deep Learning', 'TensorFlow', 'PyTorch', 'Neural Networks'],
    'sql':              ['SQL', 'MySQL', 'Database Design'],
    'django':           ['Django', 'REST APIs', 'Python', 'MySQL'],
    'react':            ['React', 'JavaScript', 'HTML', 'CSS'],
    'java':             ['Java', 'Spring Boot', 'OOP'],
    'docker':           ['Docker', 'Containerization', 'DevOps'],
    'blockchain':       ['Blockchain', 'Solidity', 'Smart Contracts', 'Ethereum'],
    'nlp':              ['NLP', 'Python', 'NLTK', 'Transformers'],
}


def extract_skills_from_title(title: str) -> str:
    """Return a comma-separated skill string inferred from cert title."""
    title_lower = title.lower()
    found = set()
    for keyword, skills in CERT_SKILL_MAP.items():
        if keyword in title_lower:
            found.update(skills)
    return ', '.join(sorted(found)) if found else 'General Skills'
