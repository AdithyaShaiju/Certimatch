from django.contrib.auth.models import User
from rest_framework import serializers

from .models import Certificate, ExtractedSkill, JobApplication, JobListing, SavedJob, UserProfile


def _normalize_user_skills(user_skills):
    return {str(skill).strip().lower() for skill in user_skills if str(skill).strip()}


def _get_required_skills(job):
    return [skill.strip() for skill in job.skills_list() if skill.strip()]


class SignupSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=6)
    confirm_password = serializers.CharField(write_only=True)
    full_name = serializers.CharField(write_only=True, required=False, default='')

    class Meta:
        model = User
        fields = ['full_name', 'email', 'password', 'confirm_password']

    def validate(self, data):
        if data['password'] != data['confirm_password']:
            raise serializers.ValidationError({'confirm_password': 'Passwords do not match.'})
        if User.objects.filter(email=data['email']).exists():
            raise serializers.ValidationError({'email': 'Email is already registered.'})
        return data

    def create(self, validated_data):
        full_name = validated_data.pop('full_name', '')
        validated_data.pop('confirm_password')
        user = User.objects.create_user(
            username=validated_data['email'],
            email=validated_data['email'],
            password=validated_data['password'],
        )
        UserProfile.objects.create(user=user, full_name=full_name)
        return user


class LoginSerializer(serializers.Serializer):
    email = serializers.CharField()
    password = serializers.CharField()


class ExtractedSkillSerializer(serializers.ModelSerializer):
    class Meta:
        model = ExtractedSkill
        fields = ['id', 'skill_name', 'confidence']


class CertificateSerializer(serializers.ModelSerializer):
    skills = ExtractedSkillSerializer(many=True, read_only=True)
    file_url = serializers.SerializerMethodField()

    class Meta:
        model = Certificate
        fields = [
            'id', 'original_filename', 'status', 'uploaded_at', 'skills', 'file_url',
            'verification_status', 'verification_result', 'verified_at',
        ]

    def get_file_url(self, obj):
        request = self.context.get('request')
        if not obj.file:
            return ''
        url = obj.file.url
        return request.build_absolute_uri(url) if request else url


class JobListingSerializer(serializers.ModelSerializer):
    skills_list = serializers.SerializerMethodField()
    match_score = serializers.SerializerMethodField()
    matched_skills = serializers.SerializerMethodField()
    missing_skills = serializers.SerializerMethodField()
    why_match = serializers.SerializerMethodField()
    is_saved = serializers.SerializerMethodField()
    is_applied = serializers.SerializerMethodField()

    class Meta:
        model = JobListing
        fields = [
            'id',
            'job_title',
            'company',
            'skills_required',
            'skills_list',
            'salary_lpa',
            'salary_rupees',
            'match_score',
            'matched_skills',
            'missing_skills',
            'why_match',
            'is_saved',
            'is_applied',
        ]

    def _required_skills(self, obj):
        return _get_required_skills(obj)

    def _user_skills_lower(self):
        if 'user_skills_lower' in self.context:
            return self.context['user_skills_lower']
        return _normalize_user_skills(self.context.get('user_skills', []))

    def get_skills_list(self, obj):
        return self._required_skills(obj)

    def get_match_score(self, obj):
        required = self._required_skills(obj)
        if not required:
            return 0
        user_skills_lower = self._user_skills_lower()
        matched = [skill for skill in required if skill.lower() in user_skills_lower]
        return round(len(matched) / len(required) * 100, 1)

    def get_matched_skills(self, obj):
        user_skills_lower = self._user_skills_lower()
        return [skill for skill in self._required_skills(obj) if skill.lower() in user_skills_lower]

    def get_missing_skills(self, obj):
        user_skills_lower = self._user_skills_lower()
        return [skill for skill in self._required_skills(obj) if skill.lower() not in user_skills_lower]

    def get_why_match(self, obj):
        required = self._required_skills(obj)
        matched = self.get_matched_skills(obj)
        missing = self.get_missing_skills(obj)
        if not required:
            return 'This role does not list required skills yet.'
        if not matched:
            return f"This role is a stretch match right now. You still need {len(missing)} required skills."
        if not missing:
            return f"You already match all {len(required)} required skills for this role."
        matched_preview = ', '.join(matched[:3])
        return f"You already match {len(matched)} of {len(required)} skills, including {matched_preview}."

    def get_is_saved(self, obj):
        saved_ids = self.context.get('saved_job_ids', set())
        return obj.id in saved_ids

    def get_is_applied(self, obj):
        applied_ids = self.context.get('applied_job_ids', set())
        return obj.id in applied_ids


class JobApplicationSerializer(serializers.ModelSerializer):
    job = JobListingSerializer(read_only=True)
    job_id = serializers.PrimaryKeyRelatedField(queryset=JobListing.objects.all(), source='job', write_only=True)

    class Meta:
        model = JobApplication
        fields = ['id', 'job', 'job_id', 'status', 'applied_at']


class SavedJobSerializer(serializers.ModelSerializer):
    job = JobListingSerializer(read_only=True)
    job_id = serializers.PrimaryKeyRelatedField(queryset=JobListing.objects.all(), source='job', write_only=True)

    class Meta:
        model = SavedJob
        fields = ['id', 'job', 'job_id', 'created_at']
