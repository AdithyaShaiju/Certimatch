"""API endpoints for CertiMatch."""

import logging
import os
import re

from django.contrib.auth import authenticate, login as auth_login, logout as auth_logout
from django.contrib.auth.models import User
from django.db.models import Q
from django.utils import timezone
from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from .ml_service import extract_skills_from_text, get_skill_gap, predict_salary
from .models import Certificate, ExtractedSkill, JobApplication, JobListing, SavedJob
from .serializers import CertificateSerializer, LoginSerializer, SignupSerializer

logger = logging.getLogger(__name__)

ALLOWED_CERTIFICATE_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/jpg']
DEFAULT_RECOMMENDATION_LIMIT = 40
MAX_RECOMMENDATION_LIMIT = 100


def _get_user_full_name(user):
    try:
        return getattr(user.profile, 'full_name', '')
    except Exception:
        return ''


def _normalize_skill_name(skill_name):
    return str(skill_name or '').strip().lower()


def _get_user_skills(user):
    return list(
        ExtractedSkill.objects.filter(certificate__user=user)
        .values_list('skill_name', flat=True)
        .distinct()
    )


def _get_user_skill_set(user_skills):
    return {_normalize_skill_name(skill) for skill in user_skills if _normalize_skill_name(skill)}


def _get_saved_job_ids(user):
    return set(SavedJob.objects.filter(user=user).values_list('job_id', flat=True))


def _get_applied_job_ids(user):
    return set(JobApplication.objects.filter(user=user).values_list('job_id', flat=True))


def _job_match_details(job, user_skills_lower):
    required = [skill.strip() for skill in job.skills_list() if skill.strip()]
    matched = [skill for skill in required if _normalize_skill_name(skill) in user_skills_lower]
    missing = [skill for skill in required if _normalize_skill_name(skill) not in user_skills_lower]
    score = round(len(matched) / len(required) * 100, 1) if required else 0

    if not required:
        why_match = 'This role does not list required skills yet.'
    elif not matched:
        why_match = f"This role is a stretch match right now. You still need {len(missing)} required skills."
    elif not missing:
        why_match = f"You already match all {len(required)} required skills for this role."
    else:
        matched_preview = ', '.join(matched[:3])
        why_match = f"You already match {len(matched)} of {len(required)} skills, including {matched_preview}."

    return {
        'skills_list': required,
        'matched_skills': matched,
        'missing_skills': missing,
        'match_score': score,
        'why_match': why_match,
    }


def _build_job_payload(job, user_skills_lower, saved_job_ids, applied_job_ids):
    match = _job_match_details(job, user_skills_lower)
    return {
        'id': job.id,
        'job_title': job.job_title,
        'company': job.company,
        'skills_required': job.skills_required,
        'skills_list': match['skills_list'],
        'salary_lpa': job.salary_lpa,
        'salary_rupees': job.salary_rupees,
        'match_score': match['match_score'],
        'matched_skills': match['matched_skills'],
        'missing_skills': match['missing_skills'],
        'why_match': match['why_match'],
        'is_saved': job.id in saved_job_ids,
        'is_applied': job.id in applied_job_ids,
    }


def _get_recommendation_limit(request):
    raw_limit = request.query_params.get('limit')
    if not raw_limit:
        return DEFAULT_RECOMMENDATION_LIMIT
    try:
        return max(1, min(int(raw_limit), MAX_RECOMMENDATION_LIMIT))
    except (TypeError, ValueError):
        return DEFAULT_RECOMMENDATION_LIMIT


def _sort_job_payloads(payloads, sort_by):
    if sort_by == 'salary_desc':
        return sorted(payloads, key=lambda item: (-item['salary_lpa'], -item['match_score'], item['company'].lower()))
    if sort_by == 'salary_asc':
        return sorted(payloads, key=lambda item: (item['salary_lpa'], -item['match_score'], item['company'].lower()))
    if sort_by == 'company_asc':
        return sorted(payloads, key=lambda item: (item['company'].lower(), -item['match_score'], -item['salary_lpa']))
    return sorted(
        payloads,
        key=lambda item: (-item['match_score'], len(item['missing_skills']), -item['salary_lpa'], item['company'].lower()),
    )


def _extract_certificate_skills(cert, uploaded_file):
    extracted_text = ''
    skills = []
    ext = os.path.splitext(uploaded_file.name)[1].lower()

    if ext == '.pdf':
        try:
            import fitz

            doc = fitz.open(cert.file.path)
            for page in doc:
                extracted_text += page.get_text()
        except ImportError:
            try:
                import pdfplumber

                with pdfplumber.open(cert.file.path) as pdf:
                    for page in pdf.pages:
                        extracted_text += page.extract_text() or ''
            except ImportError:
                pass
            except Exception as exc:
                logger.warning("PDF extraction fallback failed for %s: %s", uploaded_file.name, exc)
        except Exception as exc:
            logger.warning("PDF extraction failed for %s: %s", uploaded_file.name, exc)
    elif ext in ['.jpg', '.jpeg', '.png']:
        try:
            from PIL import Image
            import pytesseract

            extracted_text = pytesseract.image_to_string(Image.open(cert.file.path))
        except ImportError:
            pass
        except Exception as exc:
            logger.warning("Image extraction failed for %s: %s", uploaded_file.name, exc)

    if extracted_text.strip():
        skills = extract_skills_from_text(extracted_text)
        logger.info("NLP extracted %s skills from text: %s", len(skills), skills)

    if not skills:
        filename = uploaded_file.name.lower()
        filename_map = [
            ('python', 'Python'),
            ('php', 'PHP'),
            ('mysql', 'MySQL'),
            ('html', 'HTML'),
            ('css', 'CSS'),
            ('javascript', 'JavaScript'),
            ('cpp', 'C++'),
            ('c++', 'C++'),
            ('advanced_cpp', 'C++'),
            ('c_programming', 'C'),
            ('c_prog', 'C'),
            ('java', 'Java'),
            ('react', 'React'),
            ('django', 'Django'),
            ('sql', 'SQL'),
            ('data', 'Data Analysis'),
            ('ml', 'Machine Learning'),
            ('machine', 'Machine Learning'),
            ('cloud', 'AWS'),
            ('aws', 'AWS'),
            ('web', 'Web Development'),
            ('blockchain', 'Blockchain'),
            ('node', 'Node.js'),
            ('angular', 'Angular'),
            ('flutter', 'Flutter'),
            ('kotlin', 'Kotlin'),
            ('swift', 'Swift'),
            ('wd101', 'Web Development'),
            ('wd201', 'Django'),
            ('wd301', 'React'),
        ]
        for keyword, skill in filename_map:
            if keyword in filename and skill not in skills:
                skills.append(skill)

        logger.info("Fallback filename extraction: %s from %s", skills, uploaded_file.name)

        if not skills:
            skills = ['Python', 'SQL', 'Data Analysis']

    existing_in_cert = set()
    for skill_name in skills:
        if skill_name not in existing_in_cert:
            ExtractedSkill.objects.create(certificate=cert, skill_name=skill_name)
            existing_in_cert.add(skill_name)

    cert.status = 'processed'
    cert.save(update_fields=['status'])
    return skills


# ─── Certificate Verification ─────────────────────────────────────────────

# Platforms to detect (order matters — more specific patterns first)
_PLATFORMS = [
    ('AWS',                   ['amazon web services', 'aws certified', 'aws.amazon.com', 'aws training'],
                               'https://aws.amazon.com/certification/'),
    ('Microsoft',             ['microsoft certified', 'microsoft learn', 'microsoft.com/learn'],
                               'https://learn.microsoft.com/'),
    ('Google',                ['google career certificates', 'grow with google', 'google.com/certificates',
                               'google cloud certified', 'google data analytics'],
                               'https://grow.google/certificates/'),
    ('Coursera',              ['coursera.org', 'coursera', 'verify.coursera.org'],
                               'https://coursera.org'),
    ('LinkedIn Learning',     ['linkedin learning', 'linkedin.com/learning'],
                               'https://linkedin.com/learning'),
    ('Udemy',                 ['udemy.com', 'udemy', 'ude.my', 'certificate of completion from udemy'],
                               'https://udemy.com'),
    ('NPTEL / SWAYAM',        ['nptel', 'swayam', 'iit', 'national programme on technology'],
                               'https://nptel.ac.in'),
    ('HackerRank',            ['hackerrank', 'hackerrank.com'],
                               'https://hackerrank.com'),
    ('Infosys Springboard',   ['infosys springboard', 'infosys lex', 'lex.infosysapps.com'],
                               'https://infyspringboard.onwingspan.com'),
]

# Authenticity signal patterns
_KW_CERTIFICATE = re.compile(
    r'\b(certificate|certification|certified|awarded|credential|diploma|'  
    r'completion|achievement|successfully completed|this is to certify)\b',
    re.IGNORECASE,
)
_KW_ISSUER = re.compile(
    r'\b(issued by|presented by|authorized by|signed by|on behalf of|'  
    r'institute|university|academy|school|association|corporation|inc\.?|ltd\.?)\b',
    re.IGNORECASE,
)
_PATTERN_DATE = re.compile(
    r'\b(\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|'          # 01/01/2024
    r'(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{4}|'  # Jan 2024
    r'\d{4}[-]\d{2}[-]\d{2})\b',                   # 2024-01-01
    re.IGNORECASE,
)
_PATTERN_CERT_ID = re.compile(
    r'\b([A-Z0-9]{6,}[-/]?[A-Z0-9]{4,}|cert(?:ificate)?\s*(?:no\.?|id:?)\s*[A-Z0-9-]+)\b',
    re.IGNORECASE,
)
_PATTERN_NAME = re.compile(
    r'(?:name|awarded to|presented to|this certifies that|recipient)[:\s]+([A-Z][a-z]+ [A-Z][a-z]+)',
    re.IGNORECASE,
)


def _extract_text_for_verification(cert):
    """Re-extract raw text from the stored certificate file."""
    if not cert.file:
        return ''
    try:
        ext = os.path.splitext(cert.file.name)[1].lower()
    except Exception:
        return ''

    text = ''
    if ext == '.pdf':
        try:
            import fitz
            doc = fitz.open(cert.file.path)
            for page in doc:
                text += page.get_text()
        except ImportError:
            try:
                import pdfplumber
                with pdfplumber.open(cert.file.path) as pdf:
                    for page in pdf.pages:
                        text += page.extract_text() or ''
            except Exception:
                pass
        except Exception:
            pass
    elif ext in ('.jpg', '.jpeg', '.png'):
        try:
            from PIL import Image
            import pytesseract
            text = pytesseract.image_to_string(Image.open(cert.file.path))
        except Exception:
            pass
    return text


def _verify_certificate(cert):
    """
    Returns a dict with:
      status        : 'authentic' | 'suspicious' | 'unreadable'
      score         : int  (number of authenticity signals found)
      reasons       : list[str]
      platform      : str | None
      platform_url  : str | None
      verified_at   : ISO timestamp
    """
    text = _extract_text_for_verification(cert)
    filename = (cert.original_filename or '').lower()
    combined = (text + ' ' + filename).lower()

    # ── Authenticity scoring ──────────────────────────────────────────
    reasons = []
    score = 0

    if not text.strip():
        return {
            'status': 'unreadable',
            'score': 0,
            'reasons': ['No readable text found in the file — '  
                        'try uploading a clearer scan or a text-based PDF.'],
            'platform': None,
            'platform_url': None,
            'verified_at': timezone.now().isoformat(),
        }

    if _KW_CERTIFICATE.search(text):
        score += 2
        reasons.append('Certificate keyword found (e.g. "certificate", "awarded", "credential")')

    if _KW_ISSUER.search(text):
        score += 1
        reasons.append('Issuing organisation detected')

    if _PATTERN_DATE.search(text):
        score += 1
        reasons.append('Issue/completion date found')

    if _PATTERN_CERT_ID.search(text):
        score += 1
        reasons.append('Unique certificate ID or serial number detected')

    if _PATTERN_NAME.search(text):
        score += 1
        reasons.append('Recipient name found')

    if score == 0:
        reasons.append('No certificate-specific keywords found in the document text')

    vstatus = 'authentic' if score >= 3 else 'suspicious'

    # ── Platform detection ────────────────────────────────────────────
    detected_platform = None
    detected_url = None
    for platform_name, keywords, platform_url in _PLATFORMS:
        if any(kw in combined for kw in keywords):
            detected_platform = platform_name
            detected_url = platform_url
            if detected_platform not in [r for r in reasons]:
                reasons.append(f'Platform detected: {platform_name}')
            score += 1   # bonus signal for known platform
            if vstatus == 'suspicious' and score >= 3:
                vstatus = 'authentic'
            break

    return {
        'status': vstatus,
        'score': score,
        'reasons': reasons,
        'platform': detected_platform,
        'platform_url': detected_url,
        'verified_at': timezone.now().isoformat(),
    }


@api_view(['POST'])
@permission_classes([AllowAny])
def signup(request):
    serializer = SignupSerializer(data=request.data)
    if serializer.is_valid():
        user = serializer.save()
        token, _ = Token.objects.get_or_create(user=user)
        return Response(
            {
                'message': 'Account created successfully.',
                'token': token.key,
                'email': user.email,
                'full_name': _get_user_full_name(user),
                'is_admin': user.is_staff,
            },
            status=status.HTTP_201_CREATED,
        )
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


@api_view(['POST'])
@permission_classes([AllowAny])
def login(request):
    serializer = LoginSerializer(data=request.data)
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    identifier = serializer.validated_data['email'].strip()
    password = serializer.validated_data['password']
    user_obj = User.objects.filter(Q(email__iexact=identifier) | Q(username__iexact=identifier)).first()
    username = user_obj.username if user_obj else identifier
    user = authenticate(username=username, password=password)

    if user is None:
        return Response({'error': 'Invalid email or password.'}, status=status.HTTP_401_UNAUTHORIZED)

    # Create a Django session too so staff users can be redirected into /admin/.
    auth_login(request, user)
    token, _ = Token.objects.get_or_create(user=user)
    return Response(
        {
            'message': 'Login successful.',
            'token': token.key,
            'email': user.email,
            'full_name': _get_user_full_name(user),
            'is_admin': user.is_staff,
            'is_superuser': user.is_superuser,
            'redirect_url': '/admin/' if user.is_staff else '/dashboard/',
        }
    )


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def logout(request):
    user = request.user
    Token.objects.filter(user=user).delete()
    auth_logout(request)
    return Response({'message': 'Logged out successfully.'})


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def me(request):
    user_skills = _get_user_skills(request.user)
    return Response(
        {
            'email': request.user.email,
            'full_name': _get_user_full_name(request.user),
            'certificates_count': request.user.certificates.count(),
            'skills': user_skills,
            'applications_count': request.user.applications.count(),
            'saved_jobs_count': request.user.saved_jobs.count(),
            'is_admin': request.user.is_staff,
        }
    )


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def upload_certificate(request):
    files = request.FILES.getlist('file') or request.FILES.getlist('files')
    if not files:
        single_file = request.FILES.get('file')
        if single_file:
            files = [single_file]

    if not files:
        return Response({'error': 'No file provided.'}, status=status.HTTP_400_BAD_REQUEST)

    invalid_files = [uploaded_file.name for uploaded_file in files if uploaded_file.content_type not in ALLOWED_CERTIFICATE_TYPES]
    if invalid_files:
        return Response(
            {
                'error': 'Only PDF, JPG, PNG allowed.',
                'invalid_files': invalid_files,
            },
            status=status.HTTP_400_BAD_REQUEST,
        )

    uploaded_certificates = []
    all_skills = []
    seen_skills = set()

    for uploaded_file in files:
        cert = Certificate.objects.create(
            user=request.user,
            file=uploaded_file,
            original_filename=uploaded_file.name,
            status='pending',
        )

        try:
            skills = _extract_certificate_skills(cert, uploaded_file)
        except Exception as exc:
            logger.error("Skill extraction failed for %s: %s", uploaded_file.name, exc)
            cert.status = 'failed'
            cert.save(update_fields=['status'])
            return Response({'error': str(exc), 'file': uploaded_file.name}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        uploaded_certificates.append(
            {
                'certificate_id': cert.id,
                'filename': uploaded_file.name,
                'skills': skills,
            }
        )

        for skill in skills:
            if skill not in seen_skills:
                seen_skills.add(skill)
                all_skills.append(skill)

    return Response(
        {
            'message': 'Certificates uploaded and skills extracted.'
            if len(uploaded_certificates) > 1
            else 'Certificate uploaded and skills extracted.',
            'certificate_id': uploaded_certificates[0]['certificate_id'] if len(uploaded_certificates) == 1 else None,
            'certificate_ids': [item['certificate_id'] for item in uploaded_certificates],
            'uploaded_certificates': uploaded_certificates,
            'skills': all_skills,
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def list_certificates(request):
    certs = Certificate.objects.filter(user=request.user).order_by('-uploaded_at')
    serializer = CertificateSerializer(certs, many=True, context={'request': request})
    return Response(serializer.data)


@api_view(['GET', 'DELETE'])
@permission_classes([IsAuthenticated])
def certificate_detail(request, pk):
    try:
        cert = Certificate.objects.get(pk=pk, user=request.user)
    except Certificate.DoesNotExist:
        return Response({'error': 'Not found.'}, status=status.HTTP_404_NOT_FOUND)

    if request.method == 'DELETE':
        removed_skills = cert.skills.count()
        filename = cert.original_filename or f"Certificate #{cert.id}"
        if cert.file:
            cert.file.delete(save=False)
        cert.delete()
        return Response(
            {
                'message': f"Deleted {filename}.",
                'removed_skills': removed_skills,
            }
        )

    serializer = CertificateSerializer(cert, context={'request': request})
    return Response(serializer.data)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def reprocess_certificate(request, pk):
    try:
        cert = Certificate.objects.get(pk=pk, user=request.user)
    except Certificate.DoesNotExist:
        return Response({'error': 'Not found.'}, status=status.HTTP_404_NOT_FOUND)

    cert.skills.all().delete()
    cert.status = 'pending'
    cert.save(update_fields=['status'])

    try:
        skills = _extract_certificate_skills(cert, cert.file)
    except Exception as exc:
        logger.error("Certificate reprocessing failed for %s: %s", cert.original_filename, exc)
        cert.status = 'failed'
        cert.save(update_fields=['status'])
        return Response({'error': str(exc)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    serializer = CertificateSerializer(cert, context={'request': request})
    return Response(
        {
            'message': 'Certificate reprocessed successfully.',
            'skills': skills,
            'certificate': serializer.data,
        }
    )


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def verify_certificate(request, pk):
    """Run authenticity + platform detection on an uploaded certificate."""
    try:
        cert = Certificate.objects.get(pk=pk, user=request.user)
    except Certificate.DoesNotExist:
        return Response({'error': 'Not found.'}, status=status.HTTP_404_NOT_FOUND)

    try:
        result = _verify_certificate(cert)
    except Exception as exc:
        logger.error("Verification failed for cert %s: %s", pk, exc)
        return Response({'error': str(exc)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    # Persist to DB so the badge survives page reloads
    cert.verification_status = result['status']
    cert.verification_result = result
    cert.verified_at = timezone.now()
    cert.save(update_fields=['verification_status', 'verification_result', 'verified_at'])

    return Response(result)



@api_view(['GET'])
@permission_classes([IsAuthenticated])
def list_jobs(request):
    qs = JobListing.objects.all()
    if request.query_params.get('search'):
        search = request.query_params['search'].strip()
        qs = qs.filter(
            Q(job_title__icontains=search) | Q(company__icontains=search) | Q(skills_required__icontains=search)
        )
    if request.query_params.get('company'):
        qs = qs.filter(company__icontains=request.query_params['company'].strip())
    if request.query_params.get('min_salary'):
        qs = qs.filter(salary_lpa__gte=float(request.query_params['min_salary']))
    if request.query_params.get('max_salary'):
        qs = qs.filter(salary_lpa__lte=float(request.query_params['max_salary']))

    sort_by = request.query_params.get('sort', 'match')
    user_skills = _get_user_skills(request.user)
    user_skills_lower = _get_user_skill_set(user_skills)
    saved_job_ids = _get_saved_job_ids(request.user)
    applied_job_ids = _get_applied_job_ids(request.user)

    jobs = [_build_job_payload(job, user_skills_lower, saved_job_ids, applied_job_ids) for job in qs[:100]]
    jobs = _sort_job_payloads(jobs, sort_by)

    return Response({'count': len(jobs[:50]), 'results': jobs[:50]})


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def recommended_jobs(request):
    filter_name = request.query_params.get('filter', 'all').lower()
    sort_by = request.query_params.get('sort', 'match')
    limit = _get_recommendation_limit(request)
    search = request.query_params.get('search', '').strip()

    user_skills = _get_user_skills(request.user)
    user_skills_lower = _get_user_skill_set(user_skills)
    saved_job_ids = _get_saved_job_ids(request.user)
    applied_job_ids = _get_applied_job_ids(request.user)

    if not user_skills and filter_name != 'saved':
        return Response(
            {
                'message': 'No skills found. Please upload a certificate first.',
                'user_skills': [],
                'count': 0,
                'total_count': 0,
                'saved_count': len(saved_job_ids),
                'results': [],
            }
        )

    qs = JobListing.objects.all()
    if filter_name == 'saved':
        qs = qs.filter(id__in=saved_job_ids)
    if search:
        qs = qs.filter(Q(job_title__icontains=search) | Q(company__icontains=search) | Q(skills_required__icontains=search))

    results = [_build_job_payload(job, user_skills_lower, saved_job_ids, applied_job_ids) for job in qs.iterator()]

    if filter_name == 'eligible':
        results = [job for job in results if not job['missing_skills']]
    elif filter_name == 'partial':
        results = [job for job in results if job['matched_skills'] and job['missing_skills']]

    results = _sort_job_payloads(results, sort_by)
    total_count = len(results)
    results = results[:limit]

    return Response(
        {
            'user_skills': user_skills,
            'count': len(results),
            'total_count': total_count,
            'saved_count': len(saved_job_ids),
            'results': results,
        }
    )


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def saved_jobs(request):
    saved = SavedJob.objects.filter(user=request.user).select_related('job').order_by('-created_at')
    user_skills = _get_user_skills(request.user)
    user_skills_lower = _get_user_skill_set(user_skills)
    saved_job_ids = _get_saved_job_ids(request.user)
    applied_job_ids = _get_applied_job_ids(request.user)

    results = [
        {
            'saved_job_id': saved_job.id,
            'created_at': saved_job.created_at,
            'job': _build_job_payload(saved_job.job, user_skills_lower, saved_job_ids, applied_job_ids),
        }
        for saved_job in saved
    ]

    return Response({'count': len(results), 'results': results})


@api_view(['POST', 'DELETE'])
@permission_classes([IsAuthenticated])
def toggle_saved_job(request, pk):
    try:
        job = JobListing.objects.get(pk=pk)
    except JobListing.DoesNotExist:
        return Response({'error': 'Job not found.'}, status=status.HTTP_404_NOT_FOUND)

    if request.method == 'POST':
        saved_job, created = SavedJob.objects.get_or_create(user=request.user, job=job)
        return Response(
            {
                'message': 'Job saved successfully.' if created else 'Job is already saved.',
                'saved': True,
                'saved_job_id': saved_job.id,
            },
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )

    deleted_count, _ = SavedJob.objects.filter(user=request.user, job=job).delete()
    return Response(
        {
            'message': 'Job removed from saved jobs.' if deleted_count else 'Job was not saved.',
            'saved': False,
        }
    )


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def apply_job(request, pk):
    try:
        job = JobListing.objects.get(pk=pk)
    except JobListing.DoesNotExist:
        return Response({'error': 'Job not found.'}, status=status.HTTP_404_NOT_FOUND)

    application, created = JobApplication.objects.get_or_create(user=request.user, job=job)
    if not created:
        return Response({'message': 'Already applied.', 'application_id': application.id})

    return Response(
        {
            'message': f"Applied to {job.job_title} at {job.company}!",
            'application_id': application.id,
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def my_applications(request):
    applications = JobApplication.objects.filter(user=request.user).select_related('job').order_by('-applied_at')
    user_skills = _get_user_skills(request.user)
    user_skills_lower = _get_user_skill_set(user_skills)
    saved_job_ids = _get_saved_job_ids(request.user)
    applied_job_ids = _get_applied_job_ids(request.user)

    data = [
        {
            'application_id': application.id,
            'status': application.status,
            'applied_at': application.applied_at,
            'job': _build_job_payload(application.job, user_skills_lower, saved_job_ids, applied_job_ids),
        }
        for application in applications
    ]
    return Response({'count': len(data), 'results': data})


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def predict_salary_view(request):
    role = request.data.get('role', '')
    skills_raw = request.data.get('skills', [])
    experience = int(request.data.get('experience', 0))
    location = request.data.get('location', '')

    if not role:
        return Response({'error': 'role is required.'}, status=status.HTTP_400_BAD_REQUEST)

    skills = [skill.strip() for skill in skills_raw.split(',')] if isinstance(skills_raw, str) else list(skills_raw)
    return Response(predict_salary(role, skills, experience, location))


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def analyze_skill_gap(request):
    target_role = request.data.get('target_role', '')
    if not target_role:
        return Response({'error': 'target_role is required.'}, status=status.HTTP_400_BAD_REQUEST)

    user_skills = _get_user_skills(request.user)
    result = get_skill_gap(user_skills, target_role)
    result['user_skills'] = user_skills
    return Response(result)
