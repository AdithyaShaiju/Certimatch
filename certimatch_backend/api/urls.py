from django.urls import path

from . import views

urlpatterns = [
    path('auth/signup/', views.signup, name='signup'),
    path('auth/login/', views.login, name='login'),
    path('auth/logout/', views.logout, name='logout'),
    path('auth/me/', views.me, name='me'),
    path('certificates/upload/', views.upload_certificate, name='upload_certificate'),
    path('certificates/', views.list_certificates, name='list_certificates'),
    path('certificates/<int:pk>/', views.certificate_detail, name='certificate_detail'),
    path('certificates/<int:pk>/reprocess/', views.reprocess_certificate, name='reprocess_certificate'),
    path('certificates/<int:pk>/verify/', views.verify_certificate, name='verify_certificate'),
    path('jobs/', views.list_jobs, name='list_jobs'),
    path('jobs/recommendations/', views.recommended_jobs, name='recommended_jobs'),
    path('jobs/saved/', views.saved_jobs, name='saved_jobs'),
    path('jobs/<int:pk>/save/', views.toggle_saved_job, name='toggle_saved_job'),
    path('jobs/<int:pk>/apply/', views.apply_job, name='apply_job'),
    path('jobs/applications/', views.my_applications, name='my_applications'),
    path('salary/predict/', views.predict_salary_view, name='predict_salary'),
    path('skillgap/analyze/', views.analyze_skill_gap, name='analyze_skill_gap'),
]
