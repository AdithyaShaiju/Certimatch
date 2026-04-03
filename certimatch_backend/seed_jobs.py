"""
Usage: python manage.py seed_jobs
Loads all 10,000 jobs from job_model_1_.pkl into the MySQL database.
"""
import pickle
from pathlib import Path

from django.core.management.base import BaseCommand
from api.models import JobListing


class Command(BaseCommand):
    help = 'Seed JobListing table from job_model_1_.pkl'

    def handle(self, *args, **options):
        model_path = Path(__file__).resolve().parent.parent.parent / 'api' / 'job_model_1_.pkl'

        if not model_path.exists():
            self.stderr.write(f'Model file not found at: {model_path}')
            self.stderr.write('Make sure you copied job_model_1_.pkl into the api/ folder.')
            return

        self.stdout.write(f'Loading model from {model_path} ...')
        with open(model_path, 'rb') as f:
            data = pickle.load(f)

        df = data.get('df')
        if df is None:
            self.stderr.write('No dataframe found in pkl file.')
            return

        self.stdout.write(f'Found {len(df)} rows. Inserting into database...')

        # Clear existing
        JobListing.objects.all().delete()

        batch = []
        for _, row in df.iterrows():
            batch.append(JobListing(
                job_title=row['job_title'],
                company=row['company'],
                skills_required=row['skills_required'],
                salary_lpa=float(row['salary_lpa']),
                salary_rupees=float(row['salary_rupees']),
            ))

        JobListing.objects.bulk_create(batch, batch_size=500)
        self.stdout.write(self.style.SUCCESS(f'✅ Successfully seeded {len(batch)} jobs into the database!'))
